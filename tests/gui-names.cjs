// Renders the real GUI panel through solid-js/web into a DOM and reads the
// model label back out of the markup. This is the assertion the earlier bug
// would have failed: the cache existing is not enough, the label must use it.
const fs = require("node:fs")
const path = require("node:path")
const Module = require("node:module")
const { Window } = require("happy-dom")

const window = new Window({ url: "https://local.test/" })
for (const key of ["window", "document", "Node", "HTMLElement", "Element", "Text", "Comment"]) {
  globalThis[key] = window[key]
}
// The plugin reads the bare `localStorage`, so it must be global, and it must
// be the same object the two simulated restarts share.
globalThis.localStorage = window.localStorage

const bundlePath = path.join(__dirname, "..", "dist", "gui-experimental.cjs")
const code = fs.readFileSync(bundlePath, "utf8")

const registries = {
  TitlebarItem: Symbol("TitlebarItem"),
  Panel: Symbol("Panel"),
  Slot: Symbol("Slot"),
  Style: Symbol("Style"),
}
const stub = { Plugin: { define: (value) => value }, ...registries }
const rpcStub = { Rpc: { define: (value) => value } }

const load = Module._load
Module._load = function (request, parent, isMain) {
  if (request === "@opencode/plugin/gui") return stub
  if (request === "@opencode/plugin/rpc") return rpcStub
  // Node resolves solid-js and solid-js/web to their server builds, which
  // reject client-only APIs. The window supplies the client builds, so load
  // those explicitly; the bundle and this test then share one Solid instance.
  if (request === "solid-js/web") {
    return require(path.join(__dirname, "..", "node_modules", "solid-js", "web", "dist", "web.cjs"))
  }
  if (request === "solid-js") {
    return require(path.join(__dirname, "..", "node_modules", "solid-js", "dist", "solid.cjs"))
  }
  return load.call(this, request, parent, isMain)
}

const mod = new Module(bundlePath, module)
mod.filename = bundlePath
mod.paths = Module._nodeModulePaths(path.dirname(bundlePath))
mod._compile(code, bundlePath)
const definition = mod.exports.default

// happy-dom provides localStorage on the window; use it so the plugin's reads
// and writes hit the same shared store across the two simulated restarts.
const KEY = "monthly-tokens.model-names"
const MODEL_ID = "gpt-6.2-astra"
const catalog = [{ id: MODEL_ID, providerID: "a6api", name: "GPT-6.2 Astra" }]

function makeStats() {
  return {
    tokens: { input: 1, output: 2, reasoning: 0, cache: { read: 0, write: 0 } },
    cost: 0.1,
    models: [
      {
        model: { id: MODEL_ID, providerID: "a6api" },
        tokens: { input: 1, output: 2, reasoning: 0, cache: { read: 0, write: 0 } },
        cost: 0.1,
      },
    ],
  }
}

async function renderPanel(models) {
  const added = []
  const ctx = {
    id: "opencode-token-usage",
    signal: new AbortController().signal,
    client: {
      experimental: { session: { stats: async () => makeStats() } },
      model: { list: async () => ({ data: models }) },
      rpc: () => ({ userChars: async () => ({ chars: 0, messages: 0 }) }),
    },
    sessions: { current: () => undefined },
    layout: { open: () => {}, close: () => {} },
    dialogs: { open: () => {} },
    add: (registry, value) => {
      added.push([registry, value])
      return () => {}
    },
    on: () => () => {},
    // The panel renders host UI; these stubs are enough to reach the model rows.
    ui: {
      Button: (props) => props.children,
      Dialog: (props) => props.children,
      IconButton: () => null,
      Loader: () => null,
      Select: () => null,
    },
    t: (key) => key,
  }

  const { createRoot, createSignal } = require("solid-js")
  const host = document.createElement("div")
  document.body.appendChild(host)

  let dispose
  createRoot((d) => {
    dispose = d
    definition.setup(ctx)
  })

  // Mount only the side panel; that is where the model names are rendered.
  const panel = added.find(([registry]) => registry === registries.Panel)
  if (!panel) throw new Error("panel was not registered")

  const { render } = require("solid-js/web")
  // The bundle compiles JSX against solid-js/web, so the same render works.
  const result = render(() => panel[1].render(), host)
  await new Promise((r) => setTimeout(r, 120))

  const names = [...host.querySelectorAll(".mt-model-name")].map((el) => el.textContent)
  const titles = [...host.querySelectorAll(".mt-model")].map((el) => el.textContent)
  dispose?.()
  result?.()
  host.remove()
  return { names, titles, html: host.innerHTML }
}

async function main() {
  // Run 1: model present in the catalog. The panel must show the real name.
  const first = await renderPanel(catalog)
  if (!first.names.includes("GPT-6.2 Astra")) {
    throw new Error(`run 1 did not show the catalog name: ${JSON.stringify(first.names)}`)
  }
  console.log("run 1 panel names:", JSON.stringify(first.names))

  const persisted = window.localStorage.getItem(KEY)
  if (!persisted) throw new Error("run 1 did not persist the name cache")
  console.log("persisted:", persisted.slice(0, 120))

  // Run 2: the definition is deleted, so the catalog no longer has it. The
  // panel must still show the cached name, not the derived "Gpt 6.2 Astra".
  const second = await renderPanel([])
  if (!second.names.includes("GPT-6.2 Astra")) {
    throw new Error(
      `after removing the definition the panel fell back: ${JSON.stringify(second.names)}`,
    )
  }
  if (second.names.includes("Gpt 6.2 Astra")) {
    throw new Error("derived label leaked through despite a cached name")
  }
  console.log("run 2 panel names:", JSON.stringify(second.names))
  console.log("NAMES OK")
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
