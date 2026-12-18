// @ts-check
/**
 * OpenCode Desktop (Psychoscript) GUI half.
 *
 * Waves that were in the old Solid `.cjs` bundle, rebuilt on the declarative
 * `ui.*` API: a titlebar pill, a side panel, and a window-bottom status bar.
 * Data comes from the server's stats endpoint plus this plugin's own
 * `userChars` RPC.
 */
const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const core = require("./core")

const PANEL_ID = "usage"
const DIALOG_ID = "usage"
const PANEL_WIDTH = 360
const PERIOD_STORE = "period"
const NAMES_STORE = "names"
const MAX_MODEL_ROWS = 7
const MAX_MODEL_NAMES = 2000
const REFRESH_SECONDS = 60

const MODES = ["monthly", "weekly", "daily", "yearly"]
const MODE_LABELS = {
  monthly: "Monthly",
  weekly: "Weekly",
  daily: "Daily",
  yearly: "Yearly",
}
const MODE_OPTIONS = MODES.map((value) => ({ value, label: MODE_LABELS[value] }))

function modeOf(value) {
  return MODES.includes(value) ? value : "monthly"
}

function totalOf(totals) {
  return totals.input + totals.output + totals.cached
}

/** `SessionStats.Info` -> the snapshot shape `core` formats. */
function toSnapshot(stats, label, typedChars) {
  const perModel = new Map()
  for (const usage of stats.models) {
    const tokens =
      usage.tokens.input +
      usage.tokens.output +
      usage.tokens.reasoning +
      usage.tokens.cache.read +
      usage.tokens.cache.write
    let bucket = perModel.get(usage.model.id)
    if (!bucket) {
      bucket = { tokens: 0, cost: 0, providers: new Map() }
      perModel.set(usage.model.id, bucket)
    }
    bucket.tokens += tokens
    bucket.cost += usage.cost
    const provider = usage.model.providerID
    if (provider) bucket.providers.set(provider, (bucket.providers.get(provider) || 0) + tokens)
  }
  return {
    label,
    totals: {
      // Same accounting as the TUI: reasoning is output, both cache directions
      // are cached tokens.
      input: stats.tokens.input,
      output: stats.tokens.output + stats.tokens.reasoning,
      cached: stats.tokens.cache.read + stats.tokens.cache.write,
      cost: stats.cost,
      typedChars,
    },
    models: [...perModel.entries()]
      .map(([modelID, bucket]) => ({
        modelID,
        tokens: bucket.tokens,
        cost: bucket.cost,
        providers: [...bucket.providers.entries()]
          .map(([id, tokens]) => ({ id, tokens }))
          .sort((a, b) => b.tokens - a.tokens),
      }))
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, MAX_MODEL_ROWS),
  }
}

module.exports = plugin.defineWindow((ctx) => {
  const Store = ctx.GetService("Store")
  const Server = ctx.GetService("Server")
  const Models = ctx.GetService("Models")
  const Layout = ctx.GetService("Layout")
  const Dialog = ctx.GetService("Dialog")
  const Sessions = ctx.GetService("Sessions")
  const Composer = ctx.GetService("Composer")

  const period = Store.Value(PERIOD_STORE, "monthly")
  const nameStore = Store.Value(NAMES_STORE, [])

  // Everything the three surfaces draw. Mutated in place and repainted through
  // `tick`; the host only sees signals, not writes to plain locals.
  let snapshot = null
  let error
  let loading = true
  const tick = ctx.CreateSignal()

  // Model names come from the catalog, never from the id: deriving turns
  // `gpt-6.2-astra` into "Gpt 6.2 Astra" and loses the configured case and
  // hyphen. The cache is additive so a delisted model keeps its last name.
  const names = core.decodeModelNames(nameStore.Get())
  const mergeNames = () => {
    const entries = Models.List().map((entry) => ({
      id: entry.modelId,
      providerID: entry.providerId,
      name: entry.name,
    }))
    if (!core.mergeModelNames(names, entries)) return
    nameStore.Set(core.encodeModelNames(names, MAX_MODEL_NAMES))
    tick.Fire()
  }
  mergeNames()
  Models.Changed.Connect(() => mergeNames())

  let sequence = 0
  const refresh = async () => {
    const id = ++sequence
    const mode = modeOf(period.Get())
    const { label, start } = core.periodStart(mode)
    const to = Date.now()
    loading = true
    tick.Fire()

    // The server aggregates in its own configured timezone; the window runs on
    // the same machine, so the period boundaries `core.periodStart` computes
    // locally line up without sending an IANA name. The sandbox has no `Intl`,
    // so there is no way to read one here anyway.
    const path =
      `/api/experimental/session/stats?from=${start}&to=${to}&tools=none`
    let stats
    try {
      const res = await Server.RequestAsync("GET", path)
      if (id !== sequence) return
      if (!res.ok) error = res.error || `HTTP ${res.status}`
      else {
        stats = res.json && res.json.data
        error = undefined
      }
    } catch (cause) {
      if (id !== sequence) return
      error = cause instanceof Error ? cause.message : String(cause)
    }

    // User typed chars live behind the plugin's own RPC: the window process
    // cannot read the database. It is an add-on metric, so a failure keeps the
    // panel usable and only leaves this one figure at zero.
    // The server answers `{ output: ... }`, and the RPC is registered per
    // workspace, so the request must carry the routed session's directory.
    let typedChars = 0
    try {
      const routed = Sessions.Routed()
      const directory = routed
        ? routed.directory
        : Composer.Active()
          ? Composer.Directory()
          : undefined
      const res = await Server.RpcAsync(
        "opencode-token-usage.usage",
        "userChars",
        { from: start, to },
        directory ? { directory } : undefined,
      )
      if (id !== sequence) return
      const out = res.ok && res.json ? res.json.output : undefined
      if (out && typeof out.chars === "number") typedChars = out.chars
    } catch (cause) {
      if (id !== sequence) return
      console.error(`[token-usage] user char count failed: ${cause}`)
    }

    if (id !== sequence) return
    if (stats) snapshot = toSnapshot(stats, label, typedChars)
    else if (!snapshot || snapshot.label !== label) snapshot = null
    loading = false
    tick.Fire()
  }

  const setPeriod = (value) => {
    const mode = modeOf(value)
    if (period.Get() === mode) return
    period.Set(mode)
  }

  // A period change, here or in another window, drops the previous period's
  // numbers before fetching: they must never wear the new label.
  period.Changed.Connect(() => {
    snapshot = null
    error = undefined
    loading = true
    tick.Fire()
    void refresh()
  })

  void refresh()
  const loop = () => {
    task.delay(REFRESH_SECONDS, () => {
      void refresh()
      loop()
    })
  }
  loop()
  Server.OnEvent("session.usage.updated").Connect(() => void refresh())
  Server.OnEvent("session.idle").Connect(() => void refresh())

  const version = () => `${period.Get()}|${tick.Version()}|${nameStore.Version()}`

  const metrics = (totals) =>
    ui.row({ w: "full", cols: 2, gap: 10 },
      core.metricLines(totals).map((row) =>
        ui.col(
          { key: row.label, gap: 2, minW: 0 },
          [
            ui.text(row.value, {
              size: 17,
              weight: "semibold",
              tabular: true,
              noWrap: true,
              color: "text-strong",
            }),
            ui.text(row.label, { size: 11, color: "text-weak", noWrap: true }),
          ],
        ),
      ),
    )

  const modelBlock = (row) => {
    const name = core.resolveModelLabel(row.modelID, names)
    const nameColor = ui.hex(core.colorForModel(row.modelID))
    const tagColor = ui.hex(core.colorForModel(row.modelID, core.MODEL_TAG_L))
    const tagFill = ui.hex(`${core.colorForModel(row.modelID, core.MODEL_TAG_L)}1F`)
    const tags = core.modelTags(row.modelID, row.providers)
    return ui.col(
      { key: row.modelID, w: "full", gap: 3 },
      [
        ui.text(name, {
          size: 12,
          weight: "semibold",
          color: nameColor,
          noWrap: true,
          truncate: true,
        }),
        ui.row(
          { w: "full", align: "center", justify: "between", gap: 8 },
          [
            ui.row(
              { gap: 4, shrink: true, wrap: true },
              tags.map((tag, index) =>
                // Provider capsules, as the old panel drew them: the model's
                // tag color, a matching hairline and a 12% tint of the same.
                ui.row(
                  {
                    key: `${row.modelID}:tag:${index}`,
                    radius: 999,
                    border: tagColor,
                    fill: tagFill,
                    px: 6,
                    py: 1,
                    align: "center",
                  },
                  [ui.text(tag, { size: 10, color: tagColor, noWrap: true })],
                ),
              ),
            ),
            ui.row({ gap: 10 }, [
              ui.text(`${core.formatCompact(row.tokens)} tokens`, {
                size: 11,
                tabular: true,
                color: "text-weak",
                noWrap: true,
              }),
              ui.text(core.formatMoney(row.cost), {
                size: 11,
                tabular: true,
                color: "text-weak",
                noWrap: true,
              }),
            ]),
          ],
        ),
      ],
    )
  }

  const modelList = (rows) => {
    const blocks = []
    rows.forEach((row, index) => {
      if (index > 0) blocks.push(ui.divider({ key: `${row.modelID}:rule` }))
      blocks.push(modelBlock(row))
    })
    return ui.col({ w: "full", gap: 10 }, [
      ui.text("Top models", {
        size: 10,
        weight: "semibold",
        color: "text-weak",
        tracking: 0.6,
      }),
      ...blocks,
    ])
  }

  const usageView = (view) =>
    view.Memo("usage", version(), () => {
      const mode = modeOf(period.Get())
      const { label } = core.periodStart(mode)
      const data = snapshot
      const placeholder = error
        ? `Usage unavailable: ${error}`
        : loading
          ? "Loading usage…"
          : "No usage data yet."

      return ui.col(
        { w: "full", h: "full", pad: 16, gap: 14, scrollY: true },
        [
          ui.row({ w: "full", align: "center", justify: "between", gap: 8 }, [
            ui.text(core.rangeTitle(mode, data ? data.label : label), {
              size: 13,
              weight: "semibold",
              color: "text-strong",
              shrink: true,
              truncate: true,
            }),
            ui.iconButton({
              icon: "refresh",
              label: "Refresh token usage",
              size: "small",
              disabled: loading,
              onPress: () => void refresh(),
            }),
          ]),
          ui.row({ align: "center", gap: 8 }, [
            ui.text("Period", { size: 11, color: "text-weak" }),
            ui.select({
              value: mode,
              options: MODE_OPTIONS,
              w: 140,
              onChange: (event) => setPeriod(event.value),
            }),
          ]),
          error
            ? ui.text(`Usage unavailable: ${error}`, {
                size: 11,
                color: "status-danger",
              })
            : null,
          data
            ? metrics(data.totals)
            : ui.row({ align: "center", gap: 8 }, [
                loading ? ui.loader({ size: 14 }) : null,
                ui.text(placeholder, { size: 11, color: "text-weak" }),
              ]),
          data && data.models.length > 0 ? modelList(data.models) : null,
        ].filter(Boolean),
      )
    })

  const statusView = (view) =>
    view.Memo("status", version(), () => {
      const mode = modeOf(period.Get())
      const { label } = core.periodStart(mode)
      const data = snapshot
      const children = [
        ui.text(`${MODE_LABELS[mode]} · ${label}`, {
          size: 11,
          weight: "semibold",
          color: "text-weak",
          noWrap: true,
        }),
      ]

      if (!data) {
        children.push(
          ui.text(
            error ? "Usage unavailable" : loading ? "Loading usage…" : "No usage data yet.",
            { size: 11, color: "text-weak", noWrap: true },
          ),
        )
      } else {
        children.push(ui.divider({ vertical: true, h: 12 }))
        children.push(
          ui.text(`${core.formatCompact(totalOf(data.totals))} tokens · ${core.formatMoney(data.totals.cost)}`, {
            size: 11,
            tabular: true,
            noWrap: true,
          }),
        )
        const top = data.models[0]
        if (top) {
          const name = core.resolveModelLabel(top.modelID, names)
          const nameColor = ui.hex(core.colorForModel(top.modelID))
          const tagColor = ui.hex(core.colorForModel(top.modelID, core.MODEL_TAG_L))
          children.push(ui.divider({ vertical: true, h: 12 }))
          children.push(
            ui.row({ align: "center", gap: 6, shrink: true, minW: 0 }, [
              ui.box({ w: 6, h: 6, radius: 999, fill: nameColor }),
              ui.text(name, {
                size: 11,
                weight: "semibold",
                color: nameColor,
                noWrap: true,
                truncate: true,
                shrink: true,
                minW: 0,
              }),
              ui.text(`${core.formatCompact(top.tokens)} tokens · ${core.formatMoney(top.cost)}`, {
                size: 11,
                tabular: true,
                color: tagColor,
                noWrap: true,
              }),
            ]),
          )
        }
      }

      return ui.col({ w: "full", fill: "bg-weak" }, [
        ui.divider(),
        ui.row(
          { w: "full", h: 28, px: 12, gap: 16, align: "center", justify: "end" },
          children,
        ),
      ])
    })

  ctx.AddTitlebarItem({
    id: "usage",
    show: () => {
      const data = snapshot
      if (!data) {
        return {
          label: "Tokens",
          title: error ? `Token usage unavailable: ${error}` : "Loading token usage",
          icon: error ? "circle-exclamation" : "status",
          busy: loading,
        }
      }
      return {
        label: `Tokens ${core.formatCompact(totalOf(data.totals))} · ${core.formatMoney(data.totals.cost)}`,
        title: core.rangeTitle(modeOf(period.Get()), data.label),
        icon: "status",
      }
    },
    run: () => {
      if (!Sessions.Routed()) {
        Dialog.Open(DIALOG_ID)
        return
      }
      // Open explicitly in the side region: the saved region width can be
      // wider than the panel asked for, and a plain toggle would reuse it.
      if (Layout.PanelState(PANEL_ID) === "visible") Layout.ClosePanel(PANEL_ID)
      else {
        Layout.OpenPanel(PANEL_ID, { pane: "side", mode: "select" })
        Layout.ResizeSide(PANEL_WIDTH)
      }
    },
  })

  ctx.AddPanel({
    id: PANEL_ID,
    title: "Token usage",
    width: PANEL_WIDTH,
    render: usageView,
  })

  ctx.AddSlot({
    id: "status",
    at: "window.bottom",
    order: 0,
    render: statusView,
  })

  ctx.AddDialog({
    id: DIALOG_ID,
    title: "Token usage",
    size: "large",
    render: usageView,
  })
})
