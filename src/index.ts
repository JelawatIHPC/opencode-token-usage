import { Plugin } from "@opencode/plugin"
import { Database } from "bun:sqlite"
import { homedir } from "node:os"
import { join } from "node:path"
import { Usage } from "./rpc"

const DB_PATH = join(homedir(), ".local", "share", "opencode", "opencode.db")
/** 账本在服务端存储里的键 */
const TYPED_KEY = "typedChars"
/**
 * 账本格式版本。
 *
 * v2 起只记根会话的 user 行。子代理（`session_v2.parent_id` 非空）的 user
 * 消息是主代理派活时写的提示词，不是用户打的字 —— 实测占全部 user 字符的
 * 约四分之一。旧账本里混着这些指纹，指纹本身区分不出会话，只能重扫子代理
 * 行做一次对账剔除。
 */
const LEDGER_VERSION = 2
/** 全库 user 消息实测 3.5k 量级，留足余量 */
const MAX_TYPED_ENTRIES = 50_000
/** 增量扫描的重叠窗口：时钟回拨或延迟落库会让老行晚到 */
const OVERLAP_MS = 300_000

/**
 * 扫 `user` 行，分页读取。
 *
 * `time_created` 是落库时间，用来做增量水位线；`time.created` 是消息的逻辑
 * 创建时间，用来归入统计区间。两者实测落在同一天，但语义不同，不能混用。
 *
 * 只统计根会话：`session_v2.parent_id` 非空的是子代理会话，里面的 user 行是
 * 主代理写的任务描述，不是用户输入。会话表按主键 join，开销可忽略。
 *
 * 带 `rowid` 作为 keyset 分页游标：user 行实测 4542 条 / 44 MB JSON，一次
 * `all()` 要 3 秒，分页 + 让出才不会把服务端卡住。
 */
const USER_PAGE_SQL = `SELECT
            m.rowid AS rid,
            json_extract(m.data,'$.time.created') AS tc,
            IFNULL(length(json_extract(m.data,'$.text')),0) AS n,
            m.time_created AS inserted
          FROM session_message m
          JOIN session_v2 s ON s.id = m.session_id
          WHERE m.type='user'
            AND IFNULL(s.parent_id,'') = ''
            AND m.rowid > ? AND m.time_created >= ?
          ORDER BY m.rowid
          LIMIT ?`

/**
 * 全量子代理 user 行的指纹，只用于 v1 -> v2 的一次性对账，之后不再执行。
 */
const CHILD_TYPED_SQL = `SELECT
            json_extract(m.data,'$.time.created') AS tc,
            IFNULL(length(json_extract(m.data,'$.text')),0) AS n
          FROM session_message m
          JOIN session_v2 s ON s.id = m.session_id
          WHERE m.type='user' AND s.parent_id IS NOT NULL AND s.parent_id <> ''`

/** 分页大小。实测单页 15 ms 量级，让出粒度足够细。 */
const SCAN_PAGE = 1000
/** 每页之后让出一次事件循环 */
const YIELD_EVERY_PAGES = 1

type UserRow = { rid: number; tc: number; n: number; inserted: number }
type UserPageRow = UserRow

/** 让出事件循环，避免长扫描阻塞服务端的其它请求。 */
const yieldToLoop = (): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * 服务端入口：GUI 的数据接口。
 *
 * GUI 侧通过 `Server.RpcAsync` 调这里，返回体包在 `{ output }` 里，调用要带
 * 工作区目录。
 *
 * GUI 窗口进程没有 `bun:sqlite`，读库只能留在这里。
 *
 * 用户字符账本**落地保存**，与 TUI 的 `retired` 同一语义：会话被删了，里面
 * 打过的字依然算数。账本存消息指纹（`tc|chars`）而不是按天累加值 —— 累加值
 * 一旦裁剪掉旧条目，下一次全量扫描会把还活着的老行再算一遍，总量静默虚高；
 * 指纹天然幂等，重扫多少次都一样。
 *
 * 指纹只取 `time.created` + 正文字符数，这与 TUI 的 token 侧同一取舍：fork
 * 会把 fork 点之前的消息连 `time.created` 一起复制到新会话（新 id，内容完全
 * 一致），按周期聚合会把用户只打一次的字算两次。
 */
export default Plugin.define({
  id: "opencode-token-usage",
  async setup(ctx) {
    /** 已计入的消息指纹，是唯一的真源 */
    const typedSeen = new Set<string>()
    /** 已消费到的最大 time_created，只增不减。与账本一起落地，重启后只扫新增行。 */
    let watermark = 0
    /** 旧账本混入了子代理的指纹，下一次读库时做一次对账剔除 */
    let needsPurge = false

    // 账本与水位线在 setup 里同步装入，冷启动第一帧就能用上。
    //
    // 水位线必须一起存：只存指纹不存水位线的话，每次冷启动 `from` 都是 0，
    // 等于全量重扫一遍 44 MB 的 user 行 —— 桌面端每次打开都要白读一遍磁盘。
    try {
      const stored = (await ctx.storage.get(TYPED_KEY)) as
        | { version?: unknown; entries?: unknown; watermark?: unknown }
        | string[]
        | undefined
      if (Array.isArray(stored)) {
        // 旧格式：只有指纹数组，没有水位线。水位线保持 0，会做一次全量补齐
        // 并写入新格式，之后就走增量。这版指纹混着子代理的行，同样需要剔除。
        for (const fp of stored) if (typeof fp === "string") typedSeen.add(fp)
        needsPurge = true
      } else if (stored && typeof stored === "object") {
        for (const fp of (stored.entries as unknown[]) ?? []) {
          if (typeof fp === "string") typedSeen.add(fp)
        }
        if (typeof stored.watermark === "number") watermark = stored.watermark
        needsPurge = stored.version !== LEDGER_VERSION
      }
    } catch (error) {
      console.error(`[token-usage] failed to load typed char ledger: ${error}`)
    }

    const persist = () => {
      const payload = {
        version: LEDGER_VERSION,
        entries: [...typedSeen].slice(-MAX_TYPED_ENTRIES),
        watermark,
      }
      void ctx.storage.set(TYPED_KEY, payload).catch((error: unknown) => {
        console.error(`[token-usage] failed to persist typed char ledger: ${error}`)
      })
    }

    /**
     * 一次性对账：把旧账本里来自子代理会话的指纹删掉。
     *
     * 指纹只含 `tc|chars`，分辨不出会话，只能读库把当前还在的子代理 user 行
     * 重新算成指纹去删。子代理会话已删除的那部分无从追溯，留在账本里 ——
     * 它们占的比例极小，且这部分字确实已经计过数。
     */
    const purgeChildFingerprints = async (db: Database): Promise<number> => {
      const rows = db.query(CHILD_TYPED_SQL).all() as Array<{ tc: unknown; n: unknown }>
      let removed = 0
      for (const row of rows) {
        const tc = row.tc
        const chars = row.n
        if (typeof tc !== "number" || typeof chars !== "number" || chars <= 0) continue
        if (typedSeen.delete(`${tc}|${chars}`)) removed++
      }
      if (removed > 0) {
        console.info(`[token-usage] purged ${removed} subagent fingerprints from typed char ledger`)
      }
      return removed
    }

    /**
     * 把库里新出现的行补进账本，返回新计入的条数。
     *
     * 不传区间：账本是全局的，一个窗口查月度、另一个查年度，共用同一份，
     * 区间只在读取时过滤。这样也避免了「按区间切片账本」这种会丢数的设计。
     *
     * 分页读取：user 行实测 44 MB JSON，一次性 `all()` 会占住服务端线程几秒。
     * 按 rowid keyset 分页、每页之间让出，能把这块时间切成碎片，不阻塞同进程
     * 的其它请求（界面、MCP、会话流转都在同一个服务里）。
     */
    const refresh = async (db: Database): Promise<boolean> => {
      let changed = false
      if (needsPurge) {
        await purgeChildFingerprints(db)
        needsPurge = false
        // 即使一条都没删也要落盘，把版本号改成 v2，之后不再进这里。
        changed = true
      }
      const from = watermark > 0 ? Math.max(0, watermark - OVERLAP_MS) : 0
      let added = 0
      let cursor = 0
      let pages = 0
      for (;;) {
        const rows = db.query(USER_PAGE_SQL).all(cursor, from, SCAN_PAGE) as UserPageRow[]
        if (rows.length === 0) break
        for (const row of rows) {
          cursor = row.rid
          const tc = row.tc
          if (typeof tc !== "number") continue
          const inserted = row.inserted
          if (typeof inserted === "number" && inserted > watermark) watermark = inserted
          const chars = typeof row.n === "number" ? row.n : 0
          if (chars <= 0) continue
          const key = `${tc}|${chars}`
          if (typedSeen.has(key)) continue
          typedSeen.add(key)
          added++
        }
        pages++
        if (rows.length < SCAN_PAGE) break
        if (pages % YIELD_EVERY_PAGES === 0) await yieldToLoop()
      }
      if (added > 0) changed = true
      if (typedSeen.size > MAX_TYPED_ENTRIES) {
        const drop = typedSeen.size - MAX_TYPED_ENTRIES
        let n = 0
        for (const fp of typedSeen) {
          if (n++ >= drop) break
          typedSeen.delete(fp)
        }
        console.warn(`[token-usage] typed char ledger capped, dropped ${drop} oldest fingerprints`)
      }
      return changed
    }

    /** 账本里落在区间内的合计。指纹是 `tc|chars`，解析即可，无需再查库。 */
    const sumInRange = (from: number, to: number): { chars: number; messages: number } => {
      let chars = 0
      let messages = 0
      for (const fp of typedSeen) {
        const bar = fp.indexOf("|")
        if (bar < 0) continue
        const tc = Number(fp.slice(0, bar))
        const n = Number(fp.slice(bar + 1))
        if (!Number.isFinite(tc) || !Number.isFinite(n) || n <= 0) continue
        if (tc < from || tc > to) continue
        chars += n
        messages++
      }
      return { chars, messages }
    }

    const registration = await ctx.rpc.register(Usage, {
      async userChars(input) {
        const { from, to } = input as { from: number; to: number }
        let db: Database | null = null
        try {
          db = new Database(DB_PATH, { readonly: true })
          if (await refresh(db)) persist()
        } catch (error) {
          // 读库失败时仍然回答账本里已有的部分：那些字确实打过了。
          // 这不是静默降级 —— 账本本身是持久化的，缺的只是本次新增。
          console.error(`[token-usage] typed char scan failed: ${error}`)
        } finally {
          try {
            db?.close()
          } catch {
            // ignore
          }
        }
        return sumInRange(from, to)
      },
    })

    return async () => {
      await registration.dispose()
    }
  },
})
