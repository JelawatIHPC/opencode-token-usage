import { describe, expect, test } from "bun:test"
import {
  decodeModelNames,
  encodeModelNames,
  fallbackModelLabel,
  formatInt,
  mergeModelNames,
  resolveModelLabel,
} from "../src/core"

describe("formatInt", () => {
  test("groups thousands without Intl, which the GUI sandbox lacks", () => {
    expect(formatInt(0)).toBe("0")
    expect(formatInt(999)).toBe("999")
    expect(formatInt(1000)).toBe("1,000")
    expect(formatInt(1234567)).toBe("1,234,567")
    expect(formatInt(-5)).toBe("0")
  })
})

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

describe("model name cache survives a removed definition", () => {
  test("a name seen once still renders after the model leaves the catalog", () => {
    const names = new Map<string, string>()
    // First run: the model is configured and the catalog reports its name.
    mergeModelNames(names, [{ id: "gpt-6.2-astra", providerID: "a6api", name: "GPT-6.2 Astra" }])
    expect(resolveModelLabel("gpt-6.2-astra", names)).toBe("GPT-6.2 Astra")

    // The definition is deleted from the config; the catalog no longer has it.
    // A merge with the current (empty) catalog must not erase the cached name.
    const current = [{ id: "some-other-model", providerID: "a6api", name: "Other" }]
    mergeModelNames(names, current)

    expect(names.has("gpt-6.2-astra")).toBe(true)
    expect(resolveModelLabel("gpt-6.2-astra", names)).toBe("GPT-6.2 Astra")
  })

  test("a restart round-trip through storage keeps the name", () => {
    const before = new Map<string, string>()
    mergeModelNames(before, [
      { id: "gpt-6.2-astra", providerID: "a6api", name: "GPT-6.2 Astra" },
    ])

    // What gets written to storage, then read back by a fresh process.
    const persisted = JSON.parse(JSON.stringify(encodeModelNames(before, 2000)))
    const after = decodeModelNames(persisted)

    expect(after.get("gpt-6.2-astra")).toBe("GPT-6.2 Astra")
    expect(resolveModelLabel("gpt-6.2-astra", after)).toBe("GPT-6.2 Astra")
  })

  test("the round-trip format is the same for both entries", () => {
    // TUI writes to plugin storage, GUI to localStorage; both must agree.
    const names = new Map([
      ["b", "B"],
      ["a", "A"],
    ])
    const encoded = encodeModelNames(names, 2000)
    expect(Array.isArray(encoded)).toBe(true)
    expect(decodeModelNames(encoded)).toEqual(names)
  })

  test("the cap drops the oldest ids but keeps the newest", () => {
    const names = new Map([
      ["old", "Old"],
      ["mid", "Mid"],
      ["new", "New"],
    ])
    const encoded = encodeModelNames(names, 2)
    expect(encoded.map((entry) => entry.id)).toEqual(["mid", "new"])
    const decoded = decodeModelNames(encoded)
    expect(decoded.has("old")).toBe(false)
    expect(decoded.get("new")).toBe("New")
  })

  test("corrupt entries are skipped without losing the good ones", () => {
    const decoded = decodeModelNames([
      { id: "good", name: "Good" },
      { id: "", name: "NoId" },
      { id: "noname", name: "" },
      { name: "MissingId" },
      null,
      "junk",
    ])
    expect(decoded.size).toBe(1)
    expect(decoded.get("good")).toBe("Good")
  })

  test("a non-array value decodes to an empty cache instead of throwing", () => {
    expect(decodeModelNames(undefined).size).toBe(0)
    expect(decodeModelNames({ gpt: "GPT" }).size).toBe(0)
  })
})
