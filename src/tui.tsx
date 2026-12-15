/** @jsxImportSource @opentui/solid */
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import type { Store } from "solid-js/store"
import { Plugin } from "@opencode/plugin/tui"
import type { Context } from "@opencode/plugin/tui/context"
import { Database } from "bun:sqlite"
import { homedir } from "node:os"
import { join } from "node:path"
import {
  colorForModel,
  dayKey,
  emptySnapshot,
  formatCompact,
  formatMoney,
  metricLines,
  MODEL_TAG_L,
  modelIdOf,
  modelTagLines,
  mergeModelNames,
  decodeModelNames,
  encodeModelNames,
  normalizeRange,
  periodStart,
  providerOf,
  RANGE_ORDER,
  rangeTitle,
  resolveModelLabel,
  type ModelNameRecord,
  type RangeMode,
  type Settings,
  type UsageSnapshot,
} from "./core"

const DB_PATH = join(homedir(), ".local", "share", "opencode", "opencode.db")
const MAX_MODEL_ROWS = 7
const STORAGE_KEY = "settings"
/** 已删除会话的指纹，落地保存，跨重启和跨 TUI 实例可见 */
const RETIRED_KEY = "retired"
/** 模型 ID -> 显示名，落地保存。模型下架后目录里查不到，还要靠它出名字 */
const MODEL_NAMES_KEY = "modelNames"
/**
 * 聚合快照：按天汇总 + 水位线 + 重叠窗口内的指纹。
 *
 * 这是“启动不再扫全库”的全部依据。以前 `byDay` 和 `watermark` 都是纯内存
 * 状态，进程一退就没了，于是每次启动都必然做一次全量扫描 —— 实测 91k 条
 * assistant 行、735 MB JSON，冷缓存要 23.7 秒，磁盘占满、界面卡死。
 *
 * 用户字符的账也在里面（`byDay[].typedChars`）：它和 token 侧同一个聚合，
 * 随快照一起落地，不再需要单独一份指纹账本。
 */
const STATE_KEY = "state"
/** 快照格式版本。改了指纹算法或字段就必须 +1，否则老数据会被误读。 */
const STATE_VERSION = 2
/**
 * 字符账口径版本，独立于 `STATE_VERSION`。
 *
 * v2 起只统计根会话。单独一个版本号是为了让旧快照只对字符账做一次扣减，
 * 不必把 token 聚合一起重建 —— 重建会丢掉「已删会话仍计数」的历史。
 */
const TYPED_VERSION = 2
/**
 * 分块读取的页大小。实测 rowid keyset 分页与一次性全拉几乎等速
 * （1407 ms vs 1395 ms），单页中最慢 39 ms、中位 15 ms —— 这个粒度才谈得上
 * “让出”，否则一次 20 秒的同步查询根本没有插针的机会。
 */
const SCAN_PAGE = 1000
/** 每扫这么多页主动让出一次事件循环，让 UI 和别的 IO 有机会跑。 */
const YIELD_EVERY_PAGES = 1
const MAX_RETIRED_ENTRIES = 20_000
const MAX_KNOWN_SESSIONS = 5_000
const MAX_MODEL_NAMES = 2_000
/** 重叠窗口内的指纹上限。5 分钟实测只有几十到几百条，这是兜底。 */
const MAX_RECENT_FPS = 20_000

/**
 * 聚合层：一次全量扫描 -> 进程内缓存，之后的每次刷新只扫水位线以上的新行，
 * 切换周期则完全不碰数据库。
 *
 * 为什么需要缓存（实测，几千行 session_message、data 平均十几 KB）：
 *   data 里内嵌了整条消息的 content（正文 + 工具调用），整表可达上百 MB JSON。
 *   json_extract 要把这些 JSON 全部解析一遍，所以
 *     - 每次切到 Monthly/Yearly：两条聚合 SQL 约 800 ms（UI 线程上同步执行）
 *     - 改成单条扁平投影（去掉 GROUP BY 排序）：约 158 ms
 *     - 只扫水位线以上的新行：约 0.1 ms
 *     - 纯内存读一个周期：约 1 us
 *
 * V2 的 schema 与 V1 不同，投影 SQL 按新表重写：
 * - 表：`message` -> `session_message`。V1 的 message 表升级后已停止写入，
 *   新数据只进 session_message。历史数据 V2 已经迁移进新表（两表最早时间戳
 *   一致），只读新表不会丢历史。
 * - role：V1 靠 `json_extract(data,'$.role')`，V2 是一等列 `type`，
 *   取值 assistant/user/compaction/system/synthetic/idle。
 * - model：V1 是扁平字符串 `data.modelID`；V2 是对象
 *   `data.model = { id, providerID, variant }`。这里拼成 `providerID/id`。
 *
 *   这个 key **带 provider** 是有意的：指纹用它，而指纹是落地保存的去重身份。
 *   改成只存 model.id 会让已保存的 retired 指纹全部对不上，那些消息会被
 *   当成「新的」再计一遍。所以 key 不动，聚合时再切掉第一段还原 model.id
 *   （providerID 无斜杠，model.id 可能有，见 modelIdOf）。
 * - tokens / cost / time.created 三个路径未变。
 *
 * 去重：fork 会把 fork 点之前的消息复制一份到新会话（新 id，内容完全一致），
 * 按周期聚合会 double count。去重指纹（7 字段）= 消息逻辑创建时间（毫秒）
 * + model + 5 个 token 分量。
 * - type 不进指纹：WHERE 已限定 assistant。
 * - cost 不进指纹：REAL 浮点不适合做键，组内取 MAX（复制行 cost 一致）。
 * 两次独立调用撞上同一毫秒+同模型+分量全同的概率可忽略；重试/重发是不同
 * 时间发起，不会被误杀。
 *
 * 指纹去重让 fold 幂等，所以增量刷新可以安全回看 OVERLAP_MS 的重叠窗口：
 * 时钟回拨或延迟落库导致的老行漏扫，重扫时会被指纹挡掉，不会重复累加。
 */

/**
 * bun:sqlite 的 Statement.all() 返回的是**行对象**（键 = 列别名），不是数组：
 *   stmt.all("baz") // => [{ bar: "baz" }]
 * 所以下面全部按列名取值。写成元组解构会拿到一串 undefined，
 * 曾经因此让缓存静默建空、面板全是 0。
 */
type ScanRow = {
  tc: number
  session: string
  model: string
  i: number
  o: number
  r: number
  cr: number
  cw: number
  cost: number
  inserted: number
}

/** `USER_SQL` 的行：消息逻辑创建时间 + 正文字符数 + 落库时间 */
type UserRow = { tc: number; n: number; inserted: number }

/** 去重后的一个分组。token 分量必须逐项留着，reindex 要靠它们还原 4 个口径。 */
type Group = {
  /** 指纹，作为 Map 的键时冗余存一份，retire 时要按它搬移 */
  fp: string
  /** 首次认领这条消息的会话。仅用于诊断和 knownSessions，不参与去重判断。 */
  session: string
  day: string
  model: string
  i: number
  o: number
  r: number
  cr: number
  cw: number
  cost: number
}

/** 落地保存的形态。条目是「已经从数据库里消失的指纹」。 */
type RetiredState = {
  entries: Group[]
  /** 见过的会话 id。冷启动时用它报告「面板没开着的时候有会话被删了」。 */
  knownSessions: string[]
}

/** 落地保存的模型名缓存。数组而不是 Record：storage 里读起来直观，顺序也可控。 */
type ModelNameState = {
  names: Array<ModelNameRecord>
}

/**
 * 一天的聚合，可直接 JSON 化。
 *
 * 内存里用 Map（按 model 索引、provider 份额），但持久化时**必须摊平成数组**：
 * JSON.stringify 一个含 Map 的对象会得到 `{}`，这个坑很隐蔽 —— 序列化看起来
 * 成功了，重启后数据却是空的。
 */
type DaySnapshot = {
  /** YYYY-MM-DD */
  d: string
  input: number
  output: number
  cached: number
  cost: number
  typedChars: number
  /** [modelID, tokens, cost, [[provider, tokens], ...]] */
  models: Array<[string, number, number, Array<[string, number]>]>
}

/**
 * 落地保存的聚合快照。
 *
 * `recentFps` 只覆盖水位线往前的重叠窗口，不是全部历史指纹：fork 副本会原样
 * 复制 `time_created`（实测 6351/6351 组完全相等），所以副本永远落在旧时间点，
 * 增量扫描根本看不到它们，只有窗口内的行才需要去重依据。
 */
type StateSnapshot = {
  version: number
  /** 字符账口径版本；缺失视为 v1（混入了子代理会话） */
  typedVersion?: number
  watermark: number
  byDay: Array<DaySnapshot>
  recentFps: string[]
  /** 用户字符账本里落在重叠窗口内的指纹；同样是窗口，不是全部。 */
  recentTypedFps: string[]
}

/** 按天聚合的派生索引，切换周期时只读它 */
type ModelBucket = {
  tokens: number
  cost: number
  /** provider -> tokens。同一 model.id 可能被多个供应商提供，主力靠它选 */
  providers: Map<string, number>
}

type DayTotals = {
  input: number
  output: number
  cached: number
  cost: number
  /** 用户消息正文字符数。独立口径，不进 total。 */
  typedChars: number
  models: Map<string, ModelBucket>
}

/**
 * 聚合结果，**只增不减**，并从 storage 装回。
 *
 * 这也是「会话被删了，花过的钱依然算数」这条语义的新实现：以前靠 `retired`
 * 逐条登记失踪的指纹，现在聚合本身就是落地值，删除不会让它变小。顺带的好处
 * 是旧方案那个「会话恢复后指纹要退回、否则翻倍」的补丁不再需要 —— 恢复回来
 * 的行 `time_created` 落在水位线之前，增量扫描根本看不到它们。
 */
let byDay = new Map<string, DayTotals>()
/**
 * 重叠窗口内的消息指纹（哈希）。只覆盖水位线往前 `OVERLAP_MS` 的那一小段，
 * 不是全部历史：实测 fork 副本会原样复制 `time_created`（6351/6351 组完全
 * 相等），所以副本永远落在旧时间点、增量扫描看不到，只有窗口内的行需要去重。
 */
const recentFps = new Set<string>()
/**
 * 用户在重叠窗口内的字符指纹。同样的窗口策略：账本总量落在 `byDay.typedChars`
 * 这个聚合里，窗口只需要挡住重复计入。
 */
const recentTypedFps = new Set<string>()
/** 由 setup() 注入，把聚合快照写回 storage */
let persistState: (() => void) | undefined
/**
 * 扫描完成后的回调：让面板用新数据重绘。
 *
 * 扫描是异步的，触发它的地方（事件回调）拿不到结果，所以需要这个钩子。
 */
let onScanComplete: (() => void) | undefined
/** 上次扫描的失败原因。非空时面板显示错误，而不是假装没有用量。 */
let lastError: string | undefined
/** 首次建立账本期间为 true：面板显示「索引中」而不是一片 0 */
let indexing = false
/** 已消费到的最大 time_created，只增不减，落地保存 */
let watermark = 0
/** 旧快照的字符账混入了子代理行，下次读库时扣掉；扣完落盘，不再触发 */
let typedNeedsMigration = false
const OVERLAP_MS = 300_000

/**
 * 消息身份：tc + model + 5 个 token 分量。逐字段拼，不用 JSON 序列化以免键序漂移。
 *
 * 去重只靠它挡住 fork 副本，这是承重逻辑，改动前先读这段：
 *
 * - session_v2 虽有 fork_session_id / fork_boundary 两列，实测全是 NULL，
 *   没法按「是不是 fork 出来的」过滤，只能靠指纹。
 * - 实测有互为副本的会话，assistant 消息内容完全相同，仅 session_message.id
 *   不同；全库 6351 组指纹对应多个会话。
 * - 折掉的是 fork 继承的那段前缀，语义上正确：钱在父会话已经花过一遍。
 * - **关键前提（已实测）**：fork 副本会原样复制 `time_created`，6351/6351 组
 *   的 `min(inserted) == max(inserted)`、最大偏差 0。副本因此永远落在旧时间点，
 *   增量扫描根本扫不到它们 —— 这正是窗口指纹足够、无需全历史指纹的原因。
 *   若哪天 V2 给副本盖新时间戳，这里会静默翻倍，届时必须扩大指纹范围。
 */
function fingerprintOf(row: ScanRow): string {
  return `${row.tc}|${row.model}|${row.i}|${row.o}|${row.r}|${row.cr}|${row.cw}`
}

/**
 * 把一个旧版 `Group`（已确认花过、但库里已删的消息）累加进按天索引。
 *
 * 只用于把升级前的 `retired` 账并进新快照，运行时不再产生 Group。
 */
function accumulateGroup(group: Group): void {
  let totals = byDay.get(group.day)
  if (!totals) {
    totals = { input: 0, output: 0, cached: 0, cost: 0, typedChars: 0, models: new Map() }
    byDay.set(group.day, totals)
  }
  totals.input += group.i
  totals.output += group.o + group.r
  totals.cached += group.cr + group.cw
  totals.cost += group.cost
  const modelID = modelIdOf(group.model)
  let bucket = totals.models.get(modelID)
  if (!bucket) {
    bucket = { tokens: 0, cost: 0, providers: new Map() }
    totals.models.set(modelID, bucket)
  }
  const tokens = group.i + group.o + group.r + group.cr + group.cw
  bucket.tokens += tokens
  bucket.cost += group.cost
  const provider = providerOf(group.model)
  if (provider !== "") bucket.providers.set(provider, (bucket.providers.get(provider) ?? 0) + tokens)
}

/** 把一行直接累加进按天索引。O(1)，与已有数据量无关。 */
function accumulateRow(row: ScanRow): void {
  const day = dayKey(row.tc)
  let totals = byDay.get(day)
  if (!totals) {
    totals = { input: 0, output: 0, cached: 0, cost: 0, typedChars: 0, models: new Map() }
    byDay.set(day, totals)
  }
  totals.input += row.i
  totals.output += row.o + row.r
  totals.cached += row.cr + row.cw
  totals.cost += row.cost

  // 按 model.id 归档，不按 provider 归档：换供应商只换账本，不换模型。
  const modelID = modelIdOf(row.model)
  let bucket = totals.models.get(modelID)
  if (!bucket) {
    bucket = { tokens: 0, cost: 0, providers: new Map() }
    totals.models.set(modelID, bucket)
  }
  const tokens = row.i + row.o + row.r + row.cr + row.cw
  bucket.tokens += tokens
  bucket.cost += row.cost
  const provider = providerOf(row.model)
  if (provider !== "") bucket.providers.set(provider, (bucket.providers.get(provider) ?? 0) + tokens)
}

/**
 * 把用户消息的字符数累加进按天索引。
 *
 * 与 token 侧同一个 `byDay`：一天一行，切换周期时按日期汇总。
 */
function accumulateChars(day: string, chars: number): void {
  let totals = byDay.get(day)
  if (!totals) {
    totals = { input: 0, output: 0, cached: 0, cost: 0, typedChars: 0, models: new Map() }
    byDay.set(day, totals)
  }
  totals.typedChars += chars
}

/** 从快照按天重建内存索引。体积实测 12 KB，几十毫秒。 */
function loadSnapshot(snap: StateSnapshot): void {
  byDay = new Map<string, DayTotals>()
  for (const entry of snap.byDay) {
    const models = new Map<string, ModelBucket>()
    for (const [modelID, tokens, cost, providers] of entry.models) {
      models.set(modelID, { tokens, cost, providers: new Map(providers) })
    }
    byDay.set(entry.d, {
      input: entry.input,
      output: entry.output,
      cached: entry.cached,
      cost: entry.cost,
      typedChars: entry.typedChars,
      models,
    })
  }
}

/** 把内存索引摊平成可 JSON 化的快照。Map 必须先摊平，否则 stringify 成 `{}`。 */
function exportSnapshot(): StateSnapshot {
  const days: DaySnapshot[] = []
  for (const [d, totals] of byDay) {
    const models: DaySnapshot["models"] = []
    for (const [modelID, bucket] of totals.models) {
      models.push([modelID, bucket.tokens, bucket.cost, [...bucket.providers.entries()]])
    }
    days.push({
      d,
      input: totals.input,
      output: totals.output,
      cached: totals.cached,
      cost: totals.cost,
      typedChars: totals.typedChars,
      models,
    })
  }
  return {
    version: STATE_VERSION,
    typedVersion: TYPED_VERSION,
    watermark,
    byDay: days,
    recentFps: [...recentFps].slice(-MAX_RECENT_FPS),
    recentTypedFps: [...recentTypedFps].slice(-MAX_RECENT_FPS),
  }
}

/**
 * 分块扫描用的 SQL。多带一列 `rowid` 作为分页游标。
 *
 * 为什么按 rowid 而不是 time_created 分页：实测 rowid 顺序与 time_created
 * 有 6881 处逆序，按时间做 keyset 会漏行/重行；rowid 是物理顺序，天然连续，
 * 且 keyset 分页（`rowid > ? ORDER BY rowid LIMIT ?`）实测与一次性全拉等速
 * （1407 ms vs 1395 ms）—— 分块不额外花钱，只是把同一份 IO 切成能喘气的片。
 */
const PAGE_SQL = `SELECT
            rowid AS rid,
            json_extract(data,'$.time.created') AS tc,
            session_id AS session,
            COALESCE(json_extract(data,'$.model.providerID') || '/' || json_extract(data,'$.model.id'), 'unknown') AS model,
            IFNULL(CAST(json_extract(data,'$.tokens.input') AS INTEGER),0) AS i,
            IFNULL(CAST(json_extract(data,'$.tokens.output') AS INTEGER),0) AS o,
            IFNULL(CAST(json_extract(data,'$.tokens.reasoning') AS INTEGER),0) AS r,
            IFNULL(CAST(json_extract(data,'$.tokens.cache.read') AS INTEGER),0) AS cr,
            IFNULL(CAST(json_extract(data,'$.tokens.cache.write') AS INTEGER),0) AS cw,
            IFNULL(CAST(json_extract(data,'$.cost') AS REAL),0.0) AS cost,
            time_created AS inserted
          FROM session_message
          WHERE type='assistant' AND rowid > ? AND time_created >= ?
          ORDER BY rowid
          LIMIT ?`

/**
 * 只统计根会话：`session_v2.parent_id` 非空的是子代理会话，里面的 user 行是
 * 主代理派活时写的任务描述，不是用户打的字。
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

/** 一次性对账用：子代理会话的 user 行。与 token 侧无关，只影响字符账。 */
const CHILD_TYPED_SQL = `SELECT
            json_extract(m.data,'$.time.created') AS tc,
            IFNULL(length(json_extract(m.data,'$.text')),0) AS n
          FROM session_message m
          JOIN session_v2 s ON s.id = m.session_id
          WHERE m.type='user' AND s.parent_id IS NOT NULL AND s.parent_id <> ''`

type PageRow = ScanRow & { rid: number }
type UserPageRow = UserRow & { rid: number }

/**
 * 让出一次事件循环。
 *
 * 这是「磁盘占满、界面卡死」的直接解药：全量扫描是一段 20 秒级的同步循环，
 * 中间没有任何插针点；切成 1000 行一页（实测中位 15 ms、最慢 39 ms）之后，
 * 每页之间 `await` 一次，UI 渲染、事件分发、日志落盘都能挤进来。
 */
const yieldToLoop = (): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * 扫描任务的状态机。
 *
 * 单飞是必须的：`session.usage.updated` 在一次回答的每一步都会触发，扫描慢的时候
 * 事件会堆叠。以前每次都直接跑，几个扫描并发读同一张 735 MB 的表，磁盘自然被
 * 顶满。现在同一时刻只有一个扫描在跑，期间到来的请求只置脏标记，跑完补一次。
 */
type ScanState = {
  running: boolean
  dirty: boolean
  /** 连续失败次数，用于指数退避 */
  failures: number
  /** 退避到什么时候（epoch ms） */
  retryAt: number
}
const scanState: ScanState = { running: false, dirty: false, failures: 0, retryAt: 0 }

/** 退避上限：数据库被占用这类问题通常几十秒内自愈，不无限拉长 */
const MAX_BACKOFF_MS = 60_000

/**
 * 分页读 assistant 行并就地累加。
 *
 * 去重指纹 `recentFps` 在**扫描期间覆盖整个扫描范围**，扫完只保留重叠窗口内的
 * 条目（见 `pruneRecentFps`）。这两件事必须分开：
 *
 * - 扫描期间：首次全量要跨全部历史去重 fork 副本（实测不做的话总额会从
 *   18.58B 虚高到 22.18B），所以这一趟必须登记所有行。
 * - 持久化时：只有窗口内的行下次还可能被扫到，历史行永远落在窗口之外，
 *   持久化它们纯属浪费（实测 6 MB）。内存里的瞬时开销无所谓。
 */
async function scanAssistant(db: Database, from: number): Promise<number> {
  let cursor = 0
  let maxInserted = 0
  let pages = 0
  for (;;) {
    const rows = db.query(PAGE_SQL).all(cursor, from, SCAN_PAGE) as PageRow[]
    if (rows.length === 0) break
    for (const row of rows) {
      cursor = row.rid
      const inserted = row.inserted
      if (typeof inserted === "number" && inserted > maxInserted) maxInserted = inserted
      if (typeof row.tc !== "number") continue
      const fp = fingerprintOf(row)
      if (recentFps.has(fp)) continue
      recentFps.add(fp)
      accumulateRow(row)
    }
    pages++
    if (rows.length < SCAN_PAGE) break
    if (pages % YIELD_EVERY_PAGES === 0) await yieldToLoop()
  }
  return maxInserted
}

/** 分页读 user 行并累加字符。与 assistant 同一套分页与让出策略。 */
async function scanUserChars(db: Database, from: number): Promise<number> {
  let cursor = 0
  let maxInserted = 0
  let pages = 0
  for (;;) {
    const rows = db.query(USER_PAGE_SQL).all(cursor, from, SCAN_PAGE) as UserPageRow[]
    if (rows.length === 0) break
    for (const row of rows) {
      cursor = row.rid
      const inserted = row.inserted
      if (typeof inserted === "number" && inserted > maxInserted) maxInserted = inserted
      const tc = row.tc
      if (typeof tc !== "number") continue
      const chars = typeof row.n === "number" ? row.n : 0
      if (chars <= 0) continue
      const key = `${tc}|${chars}`
      if (recentTypedFps.has(key)) continue
      recentTypedFps.add(key)
      accumulateChars(dayKey(tc), chars)
    }
    pages++
    if (rows.length < SCAN_PAGE) break
    if (pages % YIELD_EVERY_PAGES === 0) await yieldToLoop()
  }
  return maxInserted
}

/** 从指纹键里取 `tc`（键形如 `tc|...`）。解析失败返回 NaN，由调用方丢弃。 */
function tcOfFingerprint(fp: string): number {
  const bar = fp.indexOf("|")
  return bar < 0 ? Number.NaN : Number(fp.slice(0, bar))
}

/**
 * 扫完只保留重叠窗口内的指纹。
 *
 * 这是体积的关键：首次全量会登记约 8 万条，若不裁剪，持久化就是 6 MB；裁剪后
 * 只剩窗口内的几百条、几 KB。丢掉的都是 `tc` 早于窗口的历史行，它们下次扫描
 * 也扫不到，留着没有任何作用。
 */
function pruneRecentFps(windowStart: number): void {
  for (const fp of recentFps) {
    const tc = tcOfFingerprint(fp)
    if (!Number.isFinite(tc) || tc < windowStart) recentFps.delete(fp)
  }
  for (const fp of recentTypedFps) {
    const tc = tcOfFingerprint(fp)
    if (!Number.isFinite(tc) || tc < windowStart) recentTypedFps.delete(fp)
  }
  // 窗口本身也可能很大（长时间离线后一次性扫进来），再兜一层上限。
  trimRecentFps()
  trimRecentTypedFps()
}

/**
 * 窗口指纹裁剪，按 Set 插入序丢最老的。
 *
 * 丢掉的指纹只会让那几条消息在**重叠窗口内**被重复计入一次（窗口是 5 分钟，
 * 丢的是最老的、早已在窗口之外），所以影响可忽略。上限 2 万条是兜底：实测
 * 5 分钟窗口只有几十到几百条。
 */
function trimRecentFps(): void {
  if (recentFps.size <= MAX_RECENT_FPS) return
  const drop = recentFps.size - MAX_RECENT_FPS
  let n = 0
  for (const fp of recentFps) {
    if (n++ >= drop) break
    recentFps.delete(fp)
  }
}

function trimRecentTypedFps(): void {
  if (recentTypedFps.size <= MAX_RECENT_FPS) return
  const drop = recentTypedFps.size - MAX_RECENT_FPS
  let n = 0
  for (const fp of recentTypedFps) {
    if (n++ >= drop) break
    recentTypedFps.delete(fp)
  }
}

/**
 * 一次性对账：从旧快照的字符账里扣掉子代理会话的行。
 *
 * 旧快照的 `byDay[].typedChars` 是按天累加值，分辨不出单条归属，只能读库把
 * 子代理 user 行按天汇总后减回去。子代理会话已删除的那部分无从追溯，留在
 * 账里（占比极小）。
 */
async function migrateTypedChars(db: Database): Promise<void> {
  const rows = db.query(CHILD_TYPED_SQL).all() as Array<{ tc: unknown; n: unknown }>
  const perDay = new Map<string, number>()
  for (const row of rows) {
    const tc = row.tc
    const chars = row.n
    if (typeof tc !== "number" || typeof chars !== "number" || chars <= 0) continue
    const day = dayKey(tc)
    perDay.set(day, (perDay.get(day) ?? 0) + chars)
  }
  let removed = 0
  for (const [day, chars] of perDay) {
    const totals = byDay.get(day)
    if (!totals) continue
    const cut = Math.min(totals.typedChars, chars)
    totals.typedChars -= cut
    removed += cut
  }
  typedNeedsMigration = false
  if (removed > 0) {
    console.info(`[token-usage] removed ${removed} subagent chars from typed char totals`)
  }
}

/**
 * 一次扫描：读增量行、累加、推进水位线、落盘。
 *
 * 首次调用（`watermark === 0` 且没有快照）才是全量；之后只扫水位线往前
 * 5 分钟的重叠窗口。这是把启动从 23.7 秒拉到毫秒级的关键。
 */
async function runScan(): Promise<void> {
  let db: Database | null = null
  try {
    db = new Database(DB_PATH, { readonly: true })
    if (typedNeedsMigration) await migrateTypedChars(db)
    const from = watermark > 0 ? Math.max(0, watermark - OVERLAP_MS) : 0
    const maxAssistant = await scanAssistant(db, from)
    const maxUser = await scanUserChars(db, from)
    const next = Math.max(maxAssistant, maxUser)
    if (next > watermark) watermark = next
    // 扫完才裁剪：扫描期间必须保留全部指纹，否则 fork 副本会被重复计入。
    pruneRecentFps(Math.max(0, watermark - OVERLAP_MS))
    persistState?.()
    lastError = undefined
    onScanComplete?.()
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error)
    console.error(`[token-usage] usage scan failed: ${lastError}`)
  } finally {
    try {
      db?.close()
    } catch {
      // ignore
    }
  }
}

/**
 * 调度一次扫描，带单飞、去重与指数退避。
 *
 * 不 await：调用方（事件回调、首帧渲染）不该被扫描阻塞。
 */
function scheduleScan(reason: string): void {
  if (scanState.running) {
    // 已经在扫：只记脏，跑完补一次，避免并发读同一张表
    scanState.dirty = true
    return
  }
  const now = Date.now()
  if (now < scanState.retryAt) {
    // 退避期内不扫，但记脏，退避结束后会补
    scanState.dirty = true
    return
  }
  scanState.running = true
  void (async () => {
    try {
      do {
        scanState.dirty = false
        await runScan()
      } while (scanState.dirty)
      scanState.failures = 0
      scanState.retryAt = 0
    } catch (error) {
      scanState.failures++
      const backoff = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** (scanState.failures - 1))
      scanState.retryAt = Date.now() + backoff
      console.warn(
        `[token-usage] scan failed (${reason}), retry in ${backoff} ms: ${error}`,
      )
    } finally {
      scanState.running = false
    }
  })()
}

/**
 * 冷启动。
 *
 * 与旧实现的根本区别：**不再做全量重扫**。`byDay` 和 `watermark` 从 storage
 * 装回，首帧立刻有数；随后只扫水位线往前的重叠窗口（实测 3–400 ms），
 * 分页让出保证它不会把磁盘顶满。
 *
 * 首次启用（没有快照）时无法避免一次全量，但那是分页 + 让出的，界面不会卡死。
 */
let calibrated = false
function calibrate(): void {
  if (calibrated) return
  calibrated = true
  scheduleScan("calibrate")
}

/** 纯内存读一个周期，不碰数据库。跨天/跨周的口径在读取时才计算，无需刷新。 */
function snapshotFromCache(mode: Exclude<RangeMode, "collapsed">): UsageSnapshot {
  const { label, start } = periodStart(mode)
  const from = dayKey(start)
  const snap = emptySnapshot(label)
  const perModel = new Map<string, ModelBucket>()
  for (const [day, totals] of byDay) {
    // YYYY-MM-DD 定长可比，字典序即时间序
    if (day < from) continue
    snap.totals.input += totals.input
    snap.totals.output += totals.output
    snap.totals.cached += totals.cached
    snap.totals.cost += totals.cost
    snap.totals.typedChars += totals.typedChars
    for (const [modelID, bucket] of totals.models) {
      let target = perModel.get(modelID)
      if (!target) {
        target = { tokens: 0, cost: 0, providers: new Map() }
        perModel.set(modelID, target)
      }
      target.tokens += bucket.tokens
      target.cost += bucket.cost
      // provider 份额同样跨天累加，主力 provider 按整个周期算，而不是按最后一天
      for (const [provider, tokens] of bucket.providers) {
        target.providers.set(provider, (target.providers.get(provider) ?? 0) + tokens)
      }
    }
  }
  snap.models = [...perModel.entries()]
    .map(([modelID, bucket]) => ({
      modelID,
      tokens: bucket.tokens,
      cost: bucket.cost,
      providers: [...bucket.providers.entries()]
        .map(([id, tokens]) => ({ id, tokens }))
        .sort((a, b) => b.tokens - a.tokens),
    }))
    .sort((a, b) => b.tokens - a.tokens)
    .slice(0, MAX_MODEL_ROWS)
  return snap
}

/**
 * 模型显示名。
 *
 * 数据库里只存 `{ id, providerID, variant }`，没有可读名字，显示名要向
 * `GET /api/model`（插件里是 `context.client.model.list()`）取。但那只覆盖
 * **当前上架**的模型 —— 历史用量里已经下架的查不到，面板上就只能靠
 * 下面这份缓存兜底。
 *
 * 所以名字既不能只靠目录，也不能只活在进程里：这里维护 ID -> 显示名 的
 * **只增不减**缓存，并落地保存（MODEL_NAMES_KEY）。目录里查到的名字会覆盖
 * 旧值（改名要跟上），但**永远不删** —— 模型下架、换供应商、目录暂时拉
 * 失败，都还能显示上次确认过的名字。真查不到才退回由 id 推导。
 *
 * 键是纯 model.id，不是 `providerID/id`：同一个模型换供应商后 id 不变，
 * 名字应该跟着模型走，而不是跟着账本走。
 */
let modelNames = new Map<string, string>()
let namesFetch: Promise<void> | null = null
/** 由 setup() 注入，把 modelNames 写回 storage */
let persistModelNames: (() => void) | undefined

/**
 * 拉一次模型目录，把 id -> 显示名**合并**进缓存。
 *
 * 合并而不是替换，就是「下架后还有名字」的全部实现：替换会把已经消失的
 * 模型从缓存里抹掉，下次渲染就只能退化到 id 推导。合并规则见
 * `core.mergeModelNames`，GUI 走同一份逻辑。
 */
function ensureModelNames(client: Context["client"]): Promise<void> {
  if (!namesFetch) {
    namesFetch = client.model
      .list()
      .then((res) => {
        if (!mergeModelNames(modelNames, res.data)) return
        trimModelNames()
        persistModelNames?.()
      })
      .catch((error: unknown) => {
        // 失败不致命：缓存里的旧名字和 id 推导都还能用；清掉 promise 让下次能重试
        console.error(`[token-usage] model list failed: ${error}`)
        namesFetch = null
      })
  }
  return namesFetch
}

/** 无上限增长会撑爆 storage，按插入序丢最老的（目录一年也就多几十个）。 */
function trimModelNames(): void {
  if (modelNames.size <= MAX_MODEL_NAMES) return
  const drop = modelNames.size - MAX_MODEL_NAMES
  let n = 0
  for (const id of modelNames.keys()) {
    if (n++ >= drop) break
    modelNames.delete(id)
  }
  console.warn(`[token-usage] model name cache capped, dropped ${drop} oldest ids`)
}

/**
 * 有目录名用目录名；没有就用 id 末段推导：vendor/some-model -> Some Model
 *
 * 目录里的官方名原样直出，不做归一化：试过把横杠全换成空格，但 GPT-6 Luna
 * 这类名字里横杠本来就是产品名的一部分（GPT-6），替掉反而错了。
 */
function modelLabel(modelID: string): string {
  return resolveModelLabel(modelID, modelNames)
}
function View(props: {
  context: Context
  settings: Store<Settings>
  updateSettings: (mutation: (draft: Settings) => void) => Promise<void>
}) {
  const theme = () => props.context.theme
  const initialMode = normalizeRange(props.settings.range)
  const [mode, setMode] = createSignal<RangeMode>(initialMode)

  // 冷启动：`byDay` 与 `watermark` 已从 storage 装回，这里只触发一次增量扫描，
  // 不再全量重扫。首帧用快照里的聚合直接渲染，不等待扫描。
  calibrate()
  const [snapshot, setSnapshot] = createSignal<UsageSnapshot>(
    initialMode === "collapsed" ? emptySnapshot("") : snapshotFromCache(initialMode),
  )

  // 扫描是异步的，完成后必须重绘；否则数据只进了 byDay，面板还停在旧数字。
  const refreshFromScan = () => {
    const current = mode()
    if (current === "collapsed") return
    setSnapshot(snapshotFromCache(current))
  }
  onScanComplete = refreshFromScan

  // usage 事件每一步都会触发，直接同步重扫会跟着抖；合并到一个短窗口里。
  const REFRESH_DEBOUNCE_MS = 400
  let pending: ReturnType<typeof setTimeout> | undefined
  const refresh = () => {
    // 扫描是异步、分页、可让出的；这里不 await，界面立刻用现有缓存重绘，
    // 扫描完成后由 reload 回调再刷一次。
    scheduleScan("usage")
    const current = mode()
    if (current === "collapsed") return
    setSnapshot(snapshotFromCache(current))
  }
  const scheduleRefresh = () => {
    if (pending !== undefined) clearTimeout(pending)
    pending = setTimeout(() => {
      pending = undefined
      refresh()
    }, REFRESH_DEBOUNCE_MS)
  }

  /** 点击标题循环切换：Monthly -> Weekly -> Daily -> 收起 -> Yearly -> Monthly
   * 用 onMouseDown 而不用 onMouseUp：up 会被 renderer 的选区流程吃掉
   *（up + currentSelection.isDragging -> finishSelection + return），短标题行
   * 必中 text 建选区，导致要点两次；down 建完选区仍会正常分发，一次即触发。
   *
   * 切换只读缓存，不碰数据库 —— 这是加缓存的主要目的。
   */
  const cycle = (event: any) => {
    // 只响应左键，避免右键/滚轮误触
    if (event != null && typeof event.button === "number" && event.button !== 0) return
    if (event != null && typeof event.preventDefault === "function") event.preventDefault()
    const next = RANGE_ORDER[(RANGE_ORDER.indexOf(mode()) + 1) % RANGE_ORDER.length]
    setMode(next)
    void props.updateSettings((draft) => {
      draft.range = next
    })
    if (next !== "collapsed") setSnapshot(snapshotFromCache(next))
    if (event != null && typeof event.stopPropagation === "function") event.stopPropagation()
  }

  // V1 监听的是 "message.updated"，V2 没有对应事件：usage 变化改用
  // session.usage.updated，会话空闲仍用 session.idle。
  const offIdle = props.context.data.on("session.idle", scheduleRefresh)
  const offUsage = props.context.data.on("session.usage.updated", scheduleRefresh)

  /**
   * 会话被删除。
   *
   * 旧实现要重扫全库来把消失的指纹搬进 retired。新实现不需要了：
   * `byDay` 是只增不减的落地聚合，删会话不会让它变小 —— 打过的字、花过的钱
   * 依然算数，这正是想要的语义。这里只需触发一次扫描，让水位线往前推进，
   * 顺手把新消息补进来。
   */
  let sweepTimer: ReturnType<typeof setTimeout> | undefined
  const scheduleSweep = () => {
    if (sweepTimer !== undefined) clearTimeout(sweepTimer)
    sweepTimer = setTimeout(() => {
      sweepTimer = undefined
      scheduleScan("session.deleted")
      const current = mode()
      if (current !== "collapsed") setSnapshot(snapshotFromCache(current))
    }, 300)
  }
  const offDeleted = props.context.data.on("session.deleted", scheduleSweep)

  // 显示名是异步拉的，先用 id 推导顶上，落地后重算标签。
  // model.updated 在 V2Event union 里，目录变了就重新拉一次。
  const [nameVersion, setNameVersion] = createSignal(0)
  const reloadNames = () => {
    namesFetch = null
    void ensureModelNames(props.context.client).then(() => setNameVersion((v) => v + 1))
  }
  void ensureModelNames(props.context.client).then(() => setNameVersion((v) => v + 1))
  const offModel = props.context.data.on("model.updated", reloadNames)
  onCleanup(() => {
    if (pending !== undefined) clearTimeout(pending)
    if (sweepTimer !== undefined) clearTimeout(sweepTimer)
    // 扫描是模块级的，View 卸载后它的回调不能再指到一个已销毁的 signal。
    if (onScanComplete === refreshFromScan) onScanComplete = undefined
    offIdle()
    offUsage()
    offDeleted()
    offModel()
  })

  const usage = createMemo(() => snapshot())
  const modelColor = createMemo(() => {
    const map = new Map<string, string>()
    for (const row of usage().models) {
      if (!map.has(row.modelID)) map.set(row.modelID, colorForModel(row.modelID))
    }
    return map
  })
  const modelTagColor = createMemo(() => {
    const map = new Map<string, string>()
    for (const row of usage().models) {
      if (!map.has(row.modelID)) map.set(row.modelID, colorForModel(row.modelID, MODEL_TAG_L))
    }
    return map
  })
  // 每次返回新的 Map：solid 的 memo 对相同引用不通知下游，
  // 而 modelNames 是模块级普通变量、不会自己触发响应式，所以靠这个新引用
  // 把 nameVersion 的变化传导到文本节点。
  const modelLabels = createMemo(() => {
    nameVersion()
    const map = new Map<string, string>()
    for (const row of usage().models) map.set(row.modelID, modelLabel(row.modelID))
    return map
  })

  return (
    <box>
      <box onMouseDown={cycle}>
        <Show
          when={mode() !== "collapsed"}
          fallback={<text selectable={false} fg={theme().text.muted}>{`▶ Token usage`}</text>}
        >
          <text selectable={false} fg={theme().text.base}>
            <b>{rangeTitle(mode(), usage().label)}</b>
          </text>
        </Show>
      </box>
      <Show when={mode() !== "collapsed"}>
        <Show
          when={lastError === undefined}
          fallback={
            <text selectable={false} fg={theme().text.muted}>
              {`usage unavailable: ${lastError}`}
            </text>
          }
        >
          <For each={metricLines(usage().totals)}>
            {(row) => <text fg={theme().text.muted}>{`${row.value} ${row.label}`}</text>}
          </For>
        </Show>
        <Show when={lastError === undefined && usage().models.length > 0}>
          <text>{" "}</text>
          <text fg={theme().text.base}>
            <b>Top models</b>
          </text>
          <For each={usage().models}>
            {(row) => {
              const fg = modelColor().get(row.modelID) ?? theme().text.base
              const dim = modelTagColor().get(row.modelID) ?? theme().text.muted
              const [tagLine2, tagLine3] = modelTagLines(row.modelID, row.providers)
              return (
                <box flexDirection="column">
                  <text fg={fg}>{modelLabels().get(row.modelID) ?? row.modelID}</text>
                  {/* 右栏靠 space-between 顶到同一右边缘，不用手算宽度 */}
                  <box flexDirection="row" justifyContent="space-between">
                    <text fg={dim}>{tagLine2}</text>
                    <text fg={dim}>{`${formatCompact(row.tokens)} tokens`}</text>
                  </box>
                  <box flexDirection="row" justifyContent="space-between">
                    <text fg={dim}>{tagLine3}</text>
                    <text fg={dim}>{formatMoney(row.cost)}</text>
                  </box>
                </box>
              )
            }}
          </For>
        </Show>
      </Show>
    </box>
  )
}

export default Plugin.define({
  id: "opencode-token-usage",
  setup(context) {
    const [settings, updateSettings] = context.storage.store<Settings>(STORAGE_KEY, {
      initial: { range: "monthly" },
    })

    // 已删除会话的账。storage.store 是落地 JSON，且跨 TUI 实例实时同步，
    // 所以一个实例删了会话，另一个实例也能看到同一份 retired。
    //
    // 新版把「删除不丢账」直接做进了 `state` 的按天聚合里（只增不减），
    // 这里保留读入只为兼容旧快照：老用户的 retired 条目会并入 byDay 一次，
    // 之后不再写入，文件留着不影响正确性。
    const [retiredState, updateRetired] = context.storage.store<RetiredState>(RETIRED_KEY, {
      initial: { entries: [], knownSessions: [] },
    })
    void updateRetired
    // 旧快照里已经是「确认花过、但库里已删」的账，必须并进 byDay 一次，
    // 否则升级瞬间总额会掉下来。并进去之后不再写回 retired。
    const legacyRetired = retiredState.entries ?? []
    if (legacyRetired.length > 0) {
      let merged = 0
      for (const entry of legacyRetired) {
        if (!entry || typeof entry.day !== "string") continue
        accumulateGroup(entry)
        merged++
      }
      if (merged > 0) {
        console.warn(`[token-usage] merged ${merged} legacy retired entries into the day aggregate`)
      }
    }

    // 聚合快照：启动不再扫全库的全部依据。
    //
    // 装入顺序很关键 —— 必须在 `calibrate()`（首次渲染时调用）之前完成，
    // 否则首帧会读到空的 byDay，闪一下 0 再跳成真实数字。
    const [stateSnapshot, updateState] = context.storage.store<StateSnapshot>(STATE_KEY, {
      initial: {
        version: STATE_VERSION,
        typedVersion: TYPED_VERSION,
        watermark: 0,
        byDay: [],
        recentFps: [],
        recentTypedFps: [],
      },
    })
    if (stateSnapshot.version === STATE_VERSION) {
      loadSnapshot(stateSnapshot)
      watermark = stateSnapshot.watermark
      for (const fp of stateSnapshot.recentFps ?? []) recentFps.add(fp)
      for (const fp of stateSnapshot.recentTypedFps ?? []) recentTypedFps.add(fp)
      // 旧快照的字符账含子代理会话的行，扫描前会做一次按天扣减。
      typedNeedsMigration = stateSnapshot.typedVersion !== TYPED_VERSION
    } else if (stateSnapshot.version !== STATE_VERSION) {
      // 版本不匹配（改了指纹算法或字段）：宁可全量重建一次，也不能误读。
      // watermark 保持 0，下一次扫描就是全量，分页让出保证界面不卡。
      console.warn(
        `[token-usage] state snapshot version ${stateSnapshot.version} != ${STATE_VERSION}, rebuilding`,
      )
    }

    persistState = () => {
      const snap = exportSnapshot()
      void updateState((draft) => {
        draft.version = snap.version
        draft.typedVersion = snap.typedVersion
        draft.watermark = snap.watermark
        draft.byDay = snap.byDay
        draft.recentFps = snap.recentFps
        draft.recentTypedFps = snap.recentTypedFps
      }).catch((error: unknown) => {
        console.error(`[token-usage] failed to persist state snapshot: ${error}`)
      })
    }

    // 模型名缓存同样落地：模型下架后目录里就没有它了，名字只能靠这份历史。
    // 在 setup 里同步装入，保证首帧渲染就能用上，不会先闪一下 id 推导的名字。
    // 编解码与 GUI 共用 core 里那一对，两端格式不会分叉。
    const [nameState, updateModelNames] = context.storage.store<ModelNameState>(MODEL_NAMES_KEY, {
      initial: { names: [] },
    })
    for (const [id, name] of decodeModelNames(nameState.names)) modelNames.set(id, name)
    persistModelNames = () => {
      const names = encodeModelNames(modelNames, MAX_MODEL_NAMES)
      void updateModelNames((draft) => {
        draft.names = names
      }).catch((error: unknown) => {
        console.error(`[token-usage] failed to persist model names: ${error}`)
      })
    }
    // V1 用 order: 400 挤在 LSP 与 files 之间；V2 的 slot 只按锚点排序，
    // 没有 order 概念，改为追加到 sidebar.content 末尾。
    return context.ui.slot({
      append: "sidebar.content",
      render: () => <View context={context} settings={settings} updateSettings={updateSettings} />,
    })
  },
})
