import { Plugin } from "@opencode/plugin"
import { Database } from "bun:sqlite"
import { homedir } from "node:os"
import { join } from "node:path"
import { Usage } from "./rpc"

const DB_PATH = join(homedir(), ".local", "share", "opencode", "opencode.db")

/**
 * 用户消息的字符总数。
 *
 * user 行没有 `tokens`，只有 `text`，所以「用户输入了多少」只能按字符量：
 * `length()` 在 SQLite 里按 Unicode 码点计数，一个汉字算 1。
 *
 * 去重口径与 TUI 的指纹一致：fork 会把 fork 点之前的消息复制一份到新会话
 * （新 id、`time.created` 与正文不变），只按 `time.created` 分组会把用户
 * 只打了一次的字算两次。`GROUP BY time_created, text` 是精确的：同一毫秒
 * 内两条内容相同的用户消息在现实中不会出现。
 *
 * 只读 `session_message`：V2 迁移已把 V1 的 `message`/`part` 历史并进新表，
 * 与 TUI 侧同一取舍。V1 独有的极少数残留（实测一年区间 58 行 / 2511 字符）
 * 不计入。
 */
const CHARS_SQL = `SELECT IFNULL(sum(length(text)),0) chars, count(*) messages FROM (
    SELECT json_extract(data,'$.text') text
    FROM session_message
    WHERE type='user' AND time_created >= ? AND time_created <= ?
    GROUP BY time_created, text
  )`

/**
 * 服务端入口：只提供插件身份与 GUI 需要的那条 RPC。
 *
 * 面板本身在终端侧（./tui）和桌面侧（./gui-experimental）；GUI 窗口进程
 * 没有 `bun:sqlite`，读库只能留在这里。
 */
export default Plugin.define({
  id: "opencode-token-usage",
  async setup(ctx) {
    const registration = await ctx.rpc.register(Usage, {
      async userChars(input) {
        const { from, to } = input as { from: number; to: number }
        let db: Database | null = null
        try {
          db = new Database(DB_PATH, { readonly: true })
          const row = db.query(CHARS_SQL).get(from, to) as { chars: number; messages: number } | null
          return { chars: Math.max(0, row?.chars ?? 0), messages: Math.max(0, row?.messages ?? 0) }
        } finally {
          try {
            db?.close()
          } catch {
            // ignore
          }
        }
      },
    })

    return async () => {
      await registration.dispose()
    }
  },
})
