import { describe, expect, test } from "bun:test"
import { fallbackModelLabel, mergeModelNames, resolveModelLabel } from "../src/core"

describe("fallbackModelLabel", () => {
  test("derives a label from the id tail only", () => {
    expect(fallbackModelLabel("gpt-6.2-astra")).toBe("Gpt 6.2 Astra")
  })
})

describe("resolveModelLabel", () => {
  test("prefers the catalog name verbatim, keeping case and hyphens", () => {
    const names = new Map([["gpt-6.2-astra", "GPT-6.2 Astra"]])
    expect(resolveModelLabel("gpt-6.2-astra", names)).toBe("GPT-6.2 Astra")
    // The derived label is what users saw before; it must not leak through.
    expect(resolveModelLabel("gpt-6.2-astra", names)).not.toBe(fallbackModelLabel("gpt-6.2-astra"))
  })

  test("falls back to the id when the model is unknown", () => {
    expect(resolveModelLabel("vendor/some-model", new Map())).toBe("Some Model")
  })
})

describe("mergeModelNames", () => {
  test("reports change only when a name actually differs", () => {
    const names = new Map<string, string>()
    const entries = [{ id: "m", providerID: "p", name: "M" }]
    expect(mergeModelNames(names, entries)).toBe(true)
    expect(mergeModelNames(names, entries)).toBe(false)
  })

  test("ignores blank names so an empty entry cannot erase a known one", () => {
    const names = new Map([["m", "Known"]])
    expect(mergeModelNames(names, [{ id: "m", providerID: "p", name: "   " }])).toBe(false)
    expect(names.get("m")).toBe("Known")
  })

  test("resolves a shared id deterministically regardless of catalog order", () => {
    const first = new Map<string, string>()
    const second = new Map<string, string>()
    // Same two providers, opposite order: the winner must be identical.
    mergeModelNames(first, [
      { id: "m", providerID: "beta", name: "From Beta" },
      { id: "m", providerID: "alpha", name: "From Alpha" },
    ])
    mergeModelNames(second, [
      { id: "m", providerID: "alpha", name: "From Alpha" },
      { id: "m", providerID: "beta", name: "From Beta" },
    ])
    expect(first.get("m")).toBe(second.get("m"))
    expect(first.get("m")).toBe("From Beta")
  })
})
