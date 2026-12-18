# Development

The repository root is the plugin package root. OpenCode loads `src/index.ts` and
`src/tui.tsx` through the `exports` entries, and discovers the Desktop GUI through
`./gui-experimental`, which points at `gui/plugin.toml`. There is no build step
for the server or TUI parts.

```
src/index.ts        server part: plugin id, user-char scan, RPC registration
src/rpc.ts          RPC contract the GUI calls
src/tui.tsx         TUI part: sidebar, database scan, aggregation cache
gui/plugin.toml     Desktop GUI manifest: contract, capabilities, stores
gui/init.js         Desktop GUI: titlebar pill, panel, status bar, dialog
gui/core.js         CommonJS build of src/core.ts, committed
src/core.ts         pure helpers shared by TUI and GUI (no bun/node/DOM/JSX)
tests/              pure-logic tests and a headless GUI smoke test
```

## Commands

```bash
bun install
bun run typecheck    # tsc for the TUI (tsconfig.json) and GUI (gui/tsconfig.json)
bun run build:core   # bun build src/core.ts -> gui/core.js
bun test             # pure-logic tests
bun run test:gui     # load gui/init.js with stubbed host modules
```

`gui/core.js` is committed because a Git install cannot build it: the Desktop
loads the manifest and its `require`d files as-is. Rebuild it whenever
`src/core.ts` changes.

## The GUI manifest

`gui/plugin.toml` targets contract `1.21` and declares only capabilities that
contract supports (`server-write`). It also declares the two stores the GUI uses:

- `period`: the selected range (`monthly` / `weekly` / `daily` / `yearly`), shared by
  the titlebar, panel and status bar, and synced across windows;
- `names`: the additive model display-name cache, capped at 2000 entries.

`gui/init.js` gets host services through `ctx.GetService` rather than importing
window internals:

- `Server.RequestAsync("GET", path)` for
  `/api/experimental/session/stats?from=&to=&timezone=&tools=none`;
- `Server.RpcAsync("opencode-token-usage.usage", "userChars", …)` for typed
  characters, carrying the routed session's `directory`;
- `Models.List()` and `Models.Changed` for catalog names;
- `Layout.TogglePanel` / `Dialog.Open` for the titlebar click.

The window process cannot read the database, so typed-character accounting lives
in `src/index.ts` and is exposed over RPC. That metric is additive: an RPC
failure leaves it at zero instead of failing the whole panel.

The Psychoscript sandbox does not provide `Intl`. Keep `src/core.ts` free of it:
the number helpers group digits by hand, and the GUI asks the stats endpoint
without a `timezone` name (the server aggregates in its own configured zone).

## Verifying the GUI

`bun run test:gui` compiles `gui/init.js` in a stub module registry, calls
`setup`, and asserts the contributions: one titlebar item, one panel, one
`window.bottom` slot and one dialog. It also renders each view and checks the
numbers, catalog names, the RPC `directory` option and the titlebar behaviour
(panel when a session is routed, dialog otherwise). It does not start OpenCode,
so broken exports fail quickly.

On a real host, confirm the manifest is discovered:

```bash
curl -H "authorization: Basic …" \
  "http://127.0.0.1:<port>/api/plugin?location%5Bdirectory%5D=<dir>"
```

The plugin's `features` must include `gui`, and
`GET /api/plugin/gui?id=opencode-token-usage` must return a descriptor. Hosts
older than 2.6 only understand the legacy `.cjs` bundle.

## Local iteration

Point a global `opencode.jsonc` at this directory (a directory, not a file; no
`~`) and run the desktop app:

```jsonc
{ "plugins": ["path\\to\\opencode-token-usage"] }
```

Reload the plugin to pick up `gui/init.js` changes. The TUI part is loaded per
process.

## Storage

Both halves keep their state under the plugin id `opencode-token-usage`. The TUI
writes `plugin.opencode-token-usage.{settings,retired,modelNames}` under the TUI
state directory; the Desktop pieces use the manifest's `period` and `names`
stores. The server keeps the typed-character ledger in its own plugin storage.
Changing the id therefore starts from empty caches.
