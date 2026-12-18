// Headless check of the Desktop GUI half: stub the host modules, run setup,
// and assert the contributions and what they render.
const Module = require("node:module")
const assert = require("node:assert/strict")

const contributions = { titlebar: [], panel: [], slot: [], dialog: [] }
const calls = []

function makeSignal() {
  let version = 0
  const listeners = []
  return {
    Connect(callback) {
      listeners.push(callback)
      return { Connected: true, Disconnect() {} }
    },
    Once(callback) {
      listeners.push(callback)
      return { Connected: true, Disconnect() {} }
    },
    Wait() {
      return Promise.resolve()
    },
    Fire(...args) {
      version += 1
      for (const listener of listeners) listener(...args)
    },
    Version() {
      return version
    },
  }
}

function makeStoreValue(initial) {
  let value = initial
  let version = 0
  const changed = makeSignal()
  return {
    Get: () => value,
    Set(next) {
      if (next === value) return
      value = next
      version += 1
      changed.Fire(next)
    },
    Version: () => version,
    Changed: changed,
  }
}

const node = (type, props, children) => ({ type, props: props || {}, children: children || [] })

const ui = {
  hex: (color) => color,
  text(content, props, ...args) {
    const n = node("text", props)
    n.content = content
    n.args = args
    return n
  },
  row: (props, children) => node("row", props, children),
  col: (props, children) => node("col", props, children),
  box: (props) => node("box", props),
  divider: (props) => node("divider", props),
  loader: (props) => node("loader", props),
  select: (props) => node("select", props),
  iconButton: (props) => node("iconButton", props),
}

let routed = null
const stats = {
  tokens: {
    input: 1_000_000,
    output: 200_000,
    reasoning: 50_000,
    cache: { read: 300_000, write: 20_000 },
  },
  cost: 12.5,
  models: [
    {
      model: { id: "deepseek-v4.1-flash-eco", providerID: "opendesign" },
      tokens: { input: 900_000, output: 180_000, reasoning: 40_000, cache: { read: 280_000, write: 20_000 } },
      cost: 11.2,
    },
    {
      model: { id: "gpt-6.2-astra", providerID: "a6api" },
      tokens: { input: 100_000, output: 20_000, reasoning: 10_000, cache: { read: 20_000, write: 0 } },
      cost: 1.3,
    },
  ],
}

const ctx = {
  id: "opencode-token-usage",
  options: {},
  CreateSignal: makeSignal,
  GetService(name) {
    if (name === "Store") {
      return {
        Value(_name, initial) {
          return makeStoreValue(initial)
        },
      }
    }
    if (name === "Server") {
      return {
        EncodeUri: encodeURIComponent,
        async RequestAsync(method, path) {
          calls.push({ kind: "stats", method, path })
          return { ok: true, status: 200, json: { data: stats } }
        },
        async RpcAsync(rpcId, method, input, options) {
          calls.push({ kind: "rpc", rpcId, method, input, options })
          return { ok: true, status: 200, json: { output: { chars: 42, messages: 1 } } }
        },
        OnEvent() {
          return makeSignal()
        },
      }
    }
    if (name === "Models") {
      return {
        List: () => [{ providerId: "opendesign", modelId: "deepseek-v4.1-flash-eco", name: "DeepSeek V4.1 Flash Eco" }],
        Changed: makeSignal(),
      }
    }
    if (name === "Layout") {
      return {
        PanelState() {
          return "closed"
        },
        OpenPanel(id, options) {
          calls.push({ kind: "open", id, options })
        },
        ClosePanel(id) {
          calls.push({ kind: "close", id })
        },
        ResizeSide(width) {
          calls.push({ kind: "resize", width })
        },
        TogglePanel(id) {
          calls.push({ kind: "toggle", id })
        },
      }
    }
    if (name === "Dialog") {
      return {
        Open(id) {
          calls.push({ kind: "dialog", id })
        },
      }
    }
    if (name === "Sessions") {
      return { Routed: () => routed }
    }
    if (name === "Composer") {
      return { Active: () => true, Directory: () => "C:/workspace" }
    }
    throw new Error(`unexpected service ${name}`)
  },
  AddTitlebarItem(spec) {
    contributions.titlebar.push(spec)
    return { Withdraw() {}, Refresh() {} }
  },
  AddPanel(spec) {
    contributions.panel.push(spec)
    return { Withdraw() {}, Refresh() {} }
  },
  AddSlot(spec) {
    contributions.slot.push(spec)
    return { Withdraw() {}, Refresh() {} }
  },
  AddDialog(spec) {
    contributions.dialog.push(spec)
    return { Withdraw() {}, Refresh() {} }
  },
}

globalThis.task = { delay() {} }

const pluginHost = { defineWindow: (setup) => ({ setup }) }
const originalLoad = Module._load
Module._load = function (request, parent, isMain) {
  if (request === "@opencode/plugin") return pluginHost
  if (request === "@opencode/ui") return ui
  return originalLoad.call(this, request, parent, isMain)
}

const half = require("../gui/init.js")
const view = {
  dark: true,
  reducedMotion: false,
  Memo(_key, _version, build) {
    return build()
  },
  Handler(callback) {
    return callback
  },
}

function texts(built) {
  const out = []
  const walk = (n) => {
    if (!n) return
    if (n.type === "text") out.push(String(n.content))
    if (n.children) for (const child of n.children) walk(child)
  }
  walk(built)
  return out
}

async function settle() {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

async function main() {
  half.setup(ctx)
  await settle()

  assert.equal(contributions.titlebar.length, 1, "one titlebar item")
  assert.equal(contributions.panel.length, 1, "one panel")
  assert.equal(contributions.slot.length, 1, "one window.bottom slot")
  assert.equal(contributions.slot[0].at, "window.bottom")
  assert.equal(contributions.dialog.length, 1, "one dialog")

  const item = contributions.titlebar[0]
  const shown = item.show()
  assert.match(shown.label, /^Tokens /, "titlebar shows totals")
  assert.match(shown.label, /12\.50/, "titlebar shows cost")

  assert.ok(calls.some((c) => c.kind === "stats" && c.path.includes("/api/experimental/session/stats")), "stats fetched")
  const statsCall = calls.find((c) => c.kind === "stats")
  assert.ok(statsCall && !statsCall.path.includes("timezone="), "no IANA timezone: the sandbox has no Intl")
  const rpc = calls.find((c) => c.kind === "rpc")
  assert.ok(rpc, "user chars requested over RPC")
  assert.ok(rpc.input.from != null && rpc.input.to != null)
  assert.deepEqual(rpc.options, { directory: "C:/workspace" }, "RPC carries the workspace directory")

  const panelText = texts(contributions.panel[0].render(view, {}))
  assert.ok(panelText.includes("42"), "user typed chars show in the panel")
  assert.ok(panelText.includes("DeepSeek V4.1 Flash Eco"), "catalog name shown")
  assert.ok(panelText.includes("Top models"))

  const statusText = texts(contributions.slot[0].render(view, {}))
  assert.match(statusText[0], /^Monthly · /)
  assert.ok(statusText.includes("DeepSeek V4.1 Flash Eco"), "top model in the status bar")

  // No routed session: the pill opens the dialog. In a session: the side
  // panel, forced to its own width rather than the region's saved width.
  item.run()
  assert.deepEqual(calls.at(-1), { kind: "dialog", id: "usage" })
  routed = { id: "ses_x" }
  item.run()
  assert.deepEqual(calls.at(-2), { kind: "open", id: "usage", options: { pane: "side", mode: "select" } })
  assert.deepEqual(calls.at(-1), { kind: "resize", width: 360 })

  console.log("GUI PLUGIN OK")
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
