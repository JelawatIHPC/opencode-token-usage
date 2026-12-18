var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toCommonJS = (from) => {
  var entry = (__moduleCache ??= new WeakMap).get(from), desc;
  if (entry)
    return entry;
  entry = __defProp({}, "__esModule", { value: true });
  if (from && typeof from === "object" || typeof from === "function") {
    for (var key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(entry, key))
        __defProp(entry, key, {
          get: __accessProp.bind(from, key),
          enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
        });
  }
  __moduleCache.set(from, entry);
  return entry;
};
var __moduleCache;
var __returnValue = (v) => v;
function __exportSetter(name, newValue) {
  this[name] = __returnValue.bind(null, newValue);
}
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, {
      get: all[name],
      enumerable: true,
      configurable: true,
      set: __exportSetter.bind(all, name)
    });
};

// src/core.ts
var exports_core = {};
__export(exports_core, {
  MODEL_TAG_L: () => MODEL_TAG_L,
  RANGE_ORDER: () => RANGE_ORDER,
  cacheRate: () => cacheRate,
  colorForModel: () => colorForModel,
  dayKey: () => dayKey,
  decodeModelNames: () => decodeModelNames,
  emptySnapshot: () => emptySnapshot,
  encodeModelNames: () => encodeModelNames,
  fallbackModelLabel: () => fallbackModelLabel,
  formatCompact: () => formatCompact,
  formatInt: () => formatInt,
  formatMoney: () => formatMoney,
  formatPercent: () => formatPercent,
  mergeModelNames: () => mergeModelNames,
  metricLines: () => metricLines,
  modelIdOf: () => modelIdOf,
  modelTagLines: () => modelTagLines,
  modelTags: () => modelTags,
  normalizeRange: () => normalizeRange,
  periodStart: () => periodStart,
  providerOf: () => providerOf,
  rangeTitle: () => rangeTitle,
  resolveModelLabel: () => resolveModelLabel
});
module.exports = __toCommonJS(exports_core);
var RANGE_ORDER = ["monthly", "weekly", "daily", "collapsed", "yearly"];
function emptySnapshot(label) {
  return { label, totals: { input: 0, output: 0, cached: 0, cost: 0, typedChars: 0 }, models: [] };
}
function formatInt(value) {
  const rounded = Math.round(value);
  if (!Number.isFinite(rounded) || rounded <= 0)
    return "0";
  const digits = String(rounded);
  let out = "";
  for (let i = 0;i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0)
      out += ",";
    out += digits[i];
  }
  return out;
}
function formatMoney(value) {
  return `$${Math.max(0, value).toFixed(2)}`;
}
function formatPercent(ratio) {
  if (!Number.isFinite(ratio))
    return "—";
  const percent = Math.max(0, Math.min(1, ratio)) * 100;
  const text = percent.toFixed(1);
  return `${text.endsWith(".0") ? text.slice(0, -2) : text}%`;
}
function cacheRate(totals) {
  const prompt = totals.input + totals.cached;
  return prompt > 0 ? totals.cached / prompt : Number.NaN;
}
var COMPACT_UNITS = [
  [1e9, "B"],
  [1e6, "M"],
  [1000, "K"]
];
function trimZeros(text) {
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}
function formatCompact(value) {
  const v = Math.max(0, value);
  if (!Number.isFinite(v) || v === 0)
    return "0";
  if (v < 1)
    return v.toFixed(2);
  if (v <= 1000)
    return trimZeros(v.toPrecision(4));
  for (let i = 0;i < COMPACT_UNITS.length; i++) {
    const [scale, suffix] = COMPACT_UNITS[i];
    if (v < scale)
      continue;
    const text = trimZeros((v / scale).toPrecision(4));
    if (i > 0 && Number(text) >= 1000) {
      const [upScale, upSuffix] = COMPACT_UNITS[i - 1];
      return `${trimZeros((v / upScale).toPrecision(4))} ${upSuffix}`;
    }
    return `${text} ${suffix}`;
  }
  return `${trimZeros((v / 1e9).toPrecision(4))} B`;
}
function pad2(value) {
  return value.toString().padStart(2, "0");
}
function dayLabel(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
function periodStart(mode, now = new Date) {
  if (mode === "daily") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return { label: dayLabel(now), start };
  }
  if (mode === "weekly") {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() - (now.getDay() + 6) % 7);
    return { label: dayLabel(monday), start: monday.getTime() };
  }
  if (mode === "yearly") {
    const start = new Date(now.getFullYear(), 0, 1).getTime();
    return { label: `${now.getFullYear()}`, start };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return { label: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`, start };
}
function rangeTitle(mode, label) {
  if (mode === "monthly")
    return `Monthly tokens ${label}`;
  if (mode === "weekly")
    return `Weekly tokens ${label}`;
  if (mode === "daily")
    return `Daily tokens ${label}`;
  return `Yearly tokens ${label}`;
}
function dayKey(epochMs) {
  const d = new Date(epochMs);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function modelIdOf(key) {
  const slash = key.indexOf("/");
  return slash < 0 ? key : key.slice(slash + 1);
}
function providerOf(key) {
  const slash = key.indexOf("/");
  return slash < 0 ? "" : key.slice(0, slash);
}
function corpOf(modelID) {
  const slash = modelID.indexOf("/");
  return slash < 0 ? "" : modelID.slice(0, slash);
}
function modelTags(modelID, providers) {
  const top = providers[0];
  const provider = top === undefined ? "" : providers.length > 1 ? `${top.id} +${providers.length - 1}` : top.id;
  return [corpOf(modelID), provider].filter((tag) => tag !== "");
}
function modelTagLines(modelID, providers) {
  const tags = modelTags(modelID, providers);
  const cell = (tag) => tag === undefined ? "" : `[${tag}]`;
  return [cell(tags[0]), cell(tags[1])];
}
function fallbackModelLabel(modelID) {
  const tail = modelID.split("/").pop() ?? modelID;
  return tail.split("-").map((word) => word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word).join(" ");
}
function resolveModelLabel(modelID, names) {
  return names.get(modelID) ?? fallbackModelLabel(modelID);
}
function encodeModelNames(names, limit) {
  const all = [...names.entries()].map(([id, name]) => ({ id, name }));
  return all.length > limit ? all.slice(-limit) : all;
}
function decodeModelNames(value) {
  const names = new Map;
  if (!Array.isArray(value))
    return names;
  for (const entry of value) {
    if (typeof entry?.id !== "string" || entry.id === "")
      continue;
    if (typeof entry.name !== "string" || entry.name === "")
      continue;
    names.set(entry.id, entry.name);
  }
  return names;
}
function mergeModelNames(target, entries) {
  const sorted = [...entries].sort((a, b) => a.providerID === b.providerID ? 0 : a.providerID < b.providerID ? -1 : 1);
  let changed = false;
  for (const info of sorted) {
    const name = info.name?.trim();
    if (!name)
      continue;
    if (target.get(info.id) === name)
      continue;
    target.set(info.id, name);
    changed = true;
  }
  return changed;
}
function hashString(input) {
  let hash = 5381;
  for (let i = 0;i < input.length; i++) {
    hash = (hash << 5) + hash + input.charCodeAt(i) >>> 0;
  }
  return hash;
}
function toHex(value) {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0");
}
var MODEL_NAME_L = 0.58;
var MODEL_TAG_L = 0.45;
function colorForModel(modelID, l = MODEL_NAME_L) {
  const hue = hashString("1048" + modelID) % 360;
  const s = 0.45;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(hue / 60 % 2 - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return `#${toHex((r + m) * 255)}${toHex((g + m) * 255)}${toHex((b + m) * 255)}`;
}
function metricLines(totals) {
  const total = totals.input + totals.output + totals.cached;
  return [
    { value: formatInt(total), label: "total" },
    { value: formatInt(totals.input), label: "input" },
    { value: formatInt(totals.output), label: "output" },
    { value: formatInt(totals.cached), label: "cached" },
    { value: formatMoney(totals.cost), label: "spent" },
    { value: formatPercent(cacheRate(totals)), label: "cache rate" },
    { value: formatInt(totals.typedChars), label: "user typed char" }
  ];
}
function normalizeRange(value) {
  return RANGE_ORDER.includes(value) ? value : "monthly";
}
