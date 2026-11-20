/**
 * 面向 GUI 的数据接口。
 *
 * GUI 窗口进程只拿得到宿主提供的那几个模块，没有 `bun:sqlite`，也读不到数据库；
 * 而统计用户字符必须扫 `session_message` 的 user 行。所以查询放在服务端入口
 * （./index.ts）里执行，窗口经这条 RPC 取结果。
 *
 * 走 RPC 而不是 `/api/session/{id}/message` 逐会话翻页：后者要按会话拉取并翻页，
 * 一年区间实测 516 次请求 / 1181ms，而这里是一条聚合 SQL / 百毫秒级。
 */
import { Rpc } from "@opencode/plugin/rpc"

export const Usage = Rpc.define({
  id: "opencode-token-usage.usage",
  methods: {
    userChars: {
      input: {
        type: "object",
        properties: {
          from: { type: "number" },
          to: { type: "number" },
        },
        required: ["from", "to"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          /** 用户消息正文的字符总数（已按 fork 副本去重） */
          chars: { type: "number" },
          /** 参与统计的消息条数 */
          messages: { type: "number" },
        },
        required: ["chars", "messages"],
        additionalProperties: false,
      },
    },
  },
  events: {},
})
