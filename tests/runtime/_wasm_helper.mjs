// RT3 WebAssembly differential helper: a tiny hand
// assembler (LEB128 + sections) so tests can embed modules
// as documented byte arrays with the WAT in comments,
// identical under tok-js / Node / Bun. Skipped by run.py
// (leading underscore); imported by wasm_*.mjs.
export const WA = WebAssembly;

export function fmt(v) {
  if (typeof v === "bigint") return v.toString() + "n";
  if (typeof v === "number") {
    if (v !== v) return "NaN";
    if (v === 0 && 1 / v < 0) return "-0";
    return String(v);
  }
  if (Array.isArray(v)) return "[" + v.map(fmt).join(",") + "]";
  return String(v);
}
export function T(label, fn) {
  try { console.log(label + ":" + fmt(fn())); }
  catch (e) { console.log(label + ":throw:" + (e && e.name)); }
}
export async function TA(label, fn) {
  try { console.log(label + ":" + fmt(await fn())); }
  catch (e) { console.log(label + ":throw:" + (e && e.name)); }
}

export function uleb(n) {
  let v = BigInt(n), out = [];
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v !== 0n) b |= 0x80;
    out.push(b);
  } while (v !== 0n);
  return out;
}
export function sleb(n) {
  let v = BigInt(n), out = [];
  for (;;) {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    const sign = b & 0x40;
    if ((v === 0n && !sign) || (v === -1n && sign)) {
      out.push(b);
      return out;
    }
    out.push(b | 0x80);
  }
}
export const vec = (items) => [
  ...uleb(items.length),
  ...items.flatMap((x) => (Array.isArray(x) ? x : [x])),
];
export const section = (id, payload) => [
  id, ...uleb(payload.length), ...payload,
];
export const name = (s) => {
  const bytes = [...new TextEncoder().encode(s)];
  return [...uleb(bytes.length), ...bytes];
};
export const I32 = 0x7f, I64 = 0x7e, F32 = 0x7d, F64 = 0x7c;
export const FUNCREF = 0x70, EXTERNREF = 0x6f;
export const funcType = (params, results) => [
  0x60, ...vec(params), ...vec(results),
];
export const limits = (initial, maximum) =>
  maximum === undefined
    ? [0x00, ...uleb(initial)]
    : [0x01, ...uleb(initial), ...uleb(maximum)];
export const ic = (n) => [0x41, ...sleb(n)];       // i32.const
export const i64c = (n) => [0x42, ...sleb(n)];     // i64.const
export function f32c(x) {
  const b = new ArrayBuffer(4);
  new DataView(b).setFloat32(0, x, true);
  return [0x43, ...new Uint8Array(b)];
}
export function f64c(x) {
  const b = new ArrayBuffer(8);
  new DataView(b).setFloat64(0, x, true);
  return [0x44, ...new Uint8Array(b)];
}
export const expr = (bytes) => [...bytes, 0x0b];
export const body = (locals, bytes) => {
  const payload = [...vec(locals), ...bytes, 0x0b];
  return [...uleb(payload.length), ...payload];
};
// Assemble a module from section payloads (arrays of
// entries). Sections emitted in canonical order.
export function mod(parts) {
  const out = [0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0];
  const order = [
    [1, "types"], [2, "imports"], [3, "funcs"],
    [4, "tables"], [5, "memories"], [13, "tags"],
    [6, "globals"], [7, "exports"], [8, "start"],
    [9, "elems"], [12, "datacount"], [10, "code"],
    [11, "datas"],
  ];
  for (const [id, key] of order) {
    if (parts[key] === undefined) continue;
    if (key === "start") out.push(...section(id, uleb(parts.start)));
    else if (key === "datacount")
      out.push(...section(id, uleb(parts.datacount)));
    else out.push(...section(id, vec(parts[key])));
  }
  if (parts.custom)
    for (const c of parts.custom) out.push(...c);
  return new Uint8Array(out);
}
export const exp = (n, kind, index) => [
  ...name(n), kind, ...uleb(index),
];
export const imp = (m, n, kindBytes) => [
  ...name(m), ...name(n), ...kindBytes,
];
export function instantiate(bytes, imports) {
  return new WA.Instance(new WA.Module(bytes), imports);
}
