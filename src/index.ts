import { Plugin } from "@opencode/plugin"
import { Database } from "bun:sqlite"
import { homedir } from "node:os"
import { join } from "node:path"
import { Usage } from "./rpc"

const DB_PATH = join(homedir(), ".local", "share", "opencode", "opencode.db")
/** 账本在服务端存储里的键 */
const TYPED_KEY = "typedChars"
/** 全库 user 消息实测 3.5k 量级，留足余量 */
const MAX_TYPED_ENTRIES = 50_000
/** 增量扫描的重叠窗口：时钟回拨或延迟落库会让老行晚到 */
const OVERLAP_MS = 300_000

/**
 * 扫 `user` 行。
 *
 * `time_created` 是落库时间，用来做增量水位线；`time.created` 是消息的逻辑
 * 创建时间，用来归入统计区间。两者实测落在同一天，但语义不同，不能混用。
 */
const USER_SQL = `SELECT
            json_extract(data,'$.time.created') AS tc,
            IFNULL(length(json_extract(data,'$.text')),0) AS n,
            time_created AS inserted
          FROM session_message
          WHERE type='user' AND time_created >= ?`

type UserRow = { tc: number; n: number; inserted: number }

/**
 * 服务端入口：GUI 的数据接口。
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
    /** 已消费到的最大 time_created，只增不减 */
    let watermark = 0

    // 账本在 setup 里同步装入，冷启动第一帧就能用上。
    try {
      const stored = (await ctx.storage.get(TYPED_KEY)) as string[] | undefined
      if (Array.isArray(stored)) {
        for (const fp of stored) if (typeof fp === "string") typedSeen.add(fp)
      }
    } catch (error) {
      console.error(`[token-usage] failed to load typed char ledger: ${error}`)
    }

    const persist = () => {
      const entries = [...typedSeen].slice(-MAX_TYPED_ENTRIES)
      void ctx.storage.set(TYPED_KEY, entries).catch((error: unknown) => {
        console.error(`[token-usage] failed to persist typed char ledger: ${error}`)
      })
    }

    /**
     * 把库里新出现的行补进账本，返回新计入的条数。
     *
     * 不传区间：账本是全局的，一个窗口查月度、另一个查年度，共用同一份，
     * 区间只在读取时过滤。这样也避免了「按区间切片账本」这种会丢数的设计。
     */
    const refresh = (db: Database): number => {
      const from = watermark > 0 ? Math.max(0, watermark - OVERLAP_MS) : 0
      const rows = db.query(USER_SQL).all(from) as UserRow[]
      let added = 0
      for (const row of rows) {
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
      if (typedSeen.size > MAX_TYPED_ENTRIES) {
        const drop = typedSeen.size - MAX_TYPED_ENTRIES
        let n = 0
        for (const fp of typedSeen) {
          if (n++ >= drop) break
          typedSeen.delete(fp)
        }
        console.warn(`[token-usage] typed char ledger capped, dropped ${drop} oldest fingerprints`)
      }
      return added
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
          if (refresh(db) > 0) persist()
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
