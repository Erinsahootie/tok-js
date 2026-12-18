// RT3: numeric ops. One module, one exported function per
// opcode; WAT shape in comments. Float results printed as
// rounded micro-units (deterministic across engines).
import { WA, T, mod, funcType, exp, body, ic, i64c, f32c, f64c,
         I32, I64, F32, F64, instantiate } from "./_wasm_helper.mjs";

const micro = (x) => typeof x === "number" && x === x && isFinite(x)
  ? Math.round(x * 1e6) : x;

// Binary/unary op tables: [label, opcode, typeIdx]
// types: 0:(i32,i32)->i32 1:(i32)->i32 2:(i64,i64)->i64
// 3:(i64)->i64 4:(i64,i64)->i32 5:(f64,f64)->f64
// 6:(f64)->f64 7:(f32,f32)->f32 8:(f32)->f32
// 9:(f64,f64)->i32 10:(f32,f32)->i32
const types = [
  funcType([I32, I32], [I32]), funcType([I32], [I32]),
  funcType([I64, I64], [I64]), funcType([I64], [I64]),
  funcType([I64, I64], [I32]), funcType([F64, F64], [F64]),
  funcType([F64], [F64]), funcType([F32, F32], [F32]),
  funcType([F32], [F32]), funcType([F64, F64], [I32]),
  funcType([F32, F32], [I32]),
];
const bin = (op) => [0x20, 0, 0x20, 1, op];
const un = (op) => [0x20, 0, op];
const ops = [
  // i32 binary (type 0)
  ["i32.add", 0x6a, 0], ["i32.sub", 0x6b, 0], ["i32.mul", 0x6c, 0],
  ["i32.div_s", 0x6d, 0], ["i32.div_u", 0x6e, 0],
  ["i32.rem_s", 0x6f, 0], ["i32.rem_u", 0x70, 0],
  ["i32.and", 0x71, 0], ["i32.or", 0x72, 0], ["i32.xor", 0x73, 0],
  ["i32.shl", 0x74, 0], ["i32.shr_s", 0x75, 0], ["i32.shr_u", 0x76, 0],
  ["i32.rotl", 0x77, 0], ["i32.rotr", 0x78, 0],
  ["i32.eq", 0x46, 0], ["i32.ne", 0x47, 0], ["i32.lt_s", 0x48, 0],
  ["i32.lt_u", 0x49, 0], ["i32.gt_s", 0x4a, 0], ["i32.gt_u", 0x4b, 0],
  ["i32.le_s", 0x4c, 0], ["i32.le_u", 0x4d, 0],
  ["i32.ge_s", 0x4e, 0], ["i32.ge_u", 0x4f, 0],
  // i32 unary (type 1)
  ["i32.eqz", 0x45, 1], ["i32.clz", 0x67, 1], ["i32.ctz", 0x68, 1],
  ["i32.popcnt", 0x69, 1], ["i32.extend8_s", 0xc0, 1],
  ["i32.extend16_s", 0xc1, 1],
  // i64 binary (type 2) + comparisons (type 4)
  ["i64.add", 0x7c, 2], ["i64.sub", 0x7d, 2], ["i64.mul", 0x7e, 2],
  ["i64.div_s", 0x7f, 2], ["i64.div_u", 0x80, 2],
  ["i64.rem_s", 0x81, 2], ["i64.rem_u", 0x82, 2],
  ["i64.and", 0x83, 2], ["i64.or", 0x84, 2], ["i64.xor", 0x85, 2],
  ["i64.shl", 0x86, 2], ["i64.shr_s", 0x87, 2], ["i64.shr_u", 0x88, 2],
  ["i64.rotl", 0x89, 2], ["i64.rotr", 0x8a, 2],
  ["i64.eq", 0x51, 4], ["i64.lt_s", 0x53, 4], ["i64.lt_u", 0x54, 4],
  ["i64.ge_u", 0x5a, 4],
  // i64 unary (type 3)
  ["i64.clz", 0x79, 3], ["i64.ctz", 0x7a, 3], ["i64.popcnt", 0x7b, 3],
  ["i64.extend8_s", 0xc2, 3], ["i64.extend16_s", 0xc3, 3],
  ["i64.extend32_s", 0xc4, 3],
  // f64 binary/unary/compare
  ["f64.add", 0xa0, 5], ["f64.sub", 0xa1, 5], ["f64.mul", 0xa2, 5],
  ["f64.div", 0xa3, 5], ["f64.min", 0xa4, 5], ["f64.max", 0xa5, 5],
  ["f64.copysign", 0xa6, 5],
  ["f64.abs", 0x99, 6], ["f64.neg", 0x9a, 6], ["f64.ceil", 0x9b, 6],
  ["f64.floor", 0x9c, 6], ["f64.trunc", 0x9d, 6],
  ["f64.nearest", 0x9e, 6], ["f64.sqrt", 0x9f, 6],
  ["f64.eq", 0x61, 9], ["f64.lt", 0x63, 9], ["f64.ge", 0x66, 9],
  // f32 binary/unary/compare
  ["f32.add", 0x92, 7], ["f32.mul", 0x94, 7], ["f32.div", 0x95, 7],
  ["f32.min", 0x96, 7], ["f32.copysign", 0x98, 7],
  ["f32.abs", 0x8b, 8], ["f32.sqrt", 0x91, 8], ["f32.nearest", 0x90, 8],
  ["f32.eq", 0x5b, 10], ["f32.gt", 0x5e, 10],
];
const unaryTypes = new Set([1, 3, 6, 8]);
const bytes = mod({
  types,
  funcs: ops.map((o) => [o[2]]),
  exports: ops.map((o, i) => exp("f" + i, 0, i)),
  code: ops.map((o) => body([], unaryTypes.has(o[2]) ? un(o[1]) : bin(o[1]))),
});
const inst = instantiate(bytes);
const F = {};
ops.forEach((o, i) => { F[o[0]] = inst.exports["f" + i]; });

const i32pairs = [[7, 3], [-7, 3], [7, -3], [-2147483648, -1],
                  [0x12345678, 8], [-1, 1], [1000000, 999]];
for (const [label] of ops.filter((o) => o[2] === 0))
  T(label, () => i32pairs.map(([a, b]) =>
    (label.includes("div") || label.includes("rem")) && b === 0
      ? "skip" : F[label](a, b)).join(","));
T("i32.div_s-zero", () => F["i32.div_s"](1, 0));
T("i32.rem_u-zero", () => F["i32.rem_u"](1, 0));
T("i32.div_s-overflow", () => F["i32.div_s"](-2147483648, -1));
for (const [label] of ops.filter((o) => o[2] === 1))
  T(label, () => [0, 1, -1, 0x7f, 0x80, 0x7fff, 0x8000, -2147483648]
    .map((a) => F[label](a)).join(","));

const i64pairs = [[7n, 3n], [-7n, 3n], [(1n << 62n), 4n],
                  [-1n, 2n], [0x123456789abcdefn, 16n]];
for (const [label] of ops.filter((o) => o[2] === 2 || o[2] === 4))
  T(label, () => i64pairs.map(([a, b]) => String(F[label](a, b))).join(","));
T("i64.div_s-zero", () => F["i64.div_s"](1n, 0n));
T("i64.div_s-overflow", () => F["i64.div_s"](-(1n << 63n), -1n));
T("i64.eqz-via-clz", () => F["i64.clz"](0n));
for (const [label] of ops.filter((o) => o[2] === 3))
  T(label, () => [0n, 1n, -1n, 0x7fn, 0x80n, 0x8000n, 0x80000000n,
                  -(1n << 63n)].map((a) => String(F[label](a))).join(","));

const f64pairs = [[1.5, 0.5], [-2.25, 4], [0, -0], [1e300, 1e300],
                  [5, 0], [-5, 0]];
for (const [label] of ops.filter((o) => o[2] === 5 || o[2] === 9))
  T(label, () => f64pairs.map(([a, b]) => micro(F[label](a, b))).join(","));
T("f64.min-nan", () => F["f64.min"](NaN, 1));
T("f64.max-nan", () => F["f64.max"](1, NaN));
for (const [label] of ops.filter((o) => o[2] === 6))
  T(label, () => [2.5, 3.5, -2.5, -0.5, 0.5, 2, -0, 1e20]
    .map((a) => micro(F[label](a))).join(","));
T("f64.sqrt-neg", () => F["f64.sqrt"](-1));
for (const [label] of ops.filter((o) => o[2] === 7 || o[2] === 10))
  T(label, () => [[1.5, 0.25], [0.1, 0.2], [-3, 7]]
    .map(([a, b]) => micro(F[label](a, b))).join(","));
for (const [label] of ops.filter((o) => o[2] === 8))
  T(label, () => [2.5, -0.5, 9, -9].map((a) => micro(F[label](a))).join(","));

// Conversions: one func each, (param) -> result.
const convTypes = [
  funcType([I64], [I32]), funcType([F64], [I32]),
  funcType([F32], [I32]), funcType([I32], [I64]),
  funcType([F64], [I64]), funcType([I32], [F64]),
  funcType([I64], [F64]), funcType([F64], [F32]),
  funcType([F32], [F64]), funcType([I32], [F32]),
  funcType([I64], [F32]),
];
const convs = [
  ["i32.wrap_i64", 0xa7, 0, [0n, -1n, (1n << 32n) + 5n, -(1n << 63n)]],
  ["i32.trunc_f64_s", 0xaa, 1, [1.9, -1.9, 2147483647, -2147483648]],
  ["i32.trunc_f64_u", 0xab, 1, [1.9, -0.9, 4294967295]],
  ["i32.trunc_f32_s", 0xa8, 2, [2.5, -2.5]],
  ["i64.extend_i32_s", 0xac, 3, [-1, 5]],
  ["i64.extend_i32_u", 0xad, 3, [-1, 5]],
  ["i64.trunc_f64_s", 0xb0, 4, [1e18, -1e18, 9.223372036854776e18 - 1024]],
  ["i64.trunc_f64_u", 0xb1, 4, [1.8e19, -0.5]],
  ["f64.convert_i32_s", 0xb7, 5, [-3, 1000000]],
  ["f64.convert_i32_u", 0xb8, 5, [-1, 3]],
  ["f64.convert_i64_s", 0xb9, 6, [-5n, (1n << 60n)]],
  ["f64.convert_i64_u", 0xba, 6, [-1n, 3n]],
  ["f32.demote_f64", 0xb6, 7, [0.1, 1e40, -0]],
  ["f64.promote_f32", 0xbb, 8, [0.1, 1.5]],
  ["f32.convert_i32_s", 0xb2, 9, [16777217, -3]],
  ["f32.convert_i64_u", 0xb5, 10, [-1n, 3n]],
  ["i32.reinterpret_f32", 0xbc, 2, [1.5, -0, NaN]],
  ["f32.reinterpret_i32", 0xbe, 9, [0x3fc00000, 0x80000000 | 0]],
  ["i64.reinterpret_f64", 0xbd, 4, [1.5, -0]],
  ["f64.reinterpret_i64", 0xbf, 6, [0x3ff8000000000000n]],
];
const convInst = instantiate(mod({
  types: convTypes,
  funcs: convs.map((c) => [c[2]]),
  exports: convs.map((c, i) => exp("c" + i, 0, i)),
  code: convs.map((c) => body([], [0x20, 0, c[1]])),
}));
convs.forEach((c, i) => {
  T(c[0], () => c[3].map((a) =>
    micro(convInst.exports["c" + i](a))).join(","));
});
T("i32.trunc-nan", () => convInst.exports.c1(NaN));
T("i32.trunc-overflow", () => convInst.exports.c1(3e9));
T("i64.trunc-overflow", () => convInst.exports.c6(1e19));

// Saturating truncation (0xfc 0..7)
const satInst = instantiate(mod({
  types: [funcType([F64], [I32]), funcType([F64], [I64]),
          funcType([F32], [I32])],
  funcs: [[0], [0], [1], [1], [2]],
  exports: [exp("s0", 0, 0), exp("s1", 0, 1), exp("s2", 0, 2),
            exp("s3", 0, 3), exp("s4", 0, 4)],
  code: [
    body([], [0x20, 0, 0xfc, 2]), // i32.trunc_sat_f64_s
    body([], [0x20, 0, 0xfc, 3]), // i32.trunc_sat_f64_u
    body([], [0x20, 0, 0xfc, 6]), // i64.trunc_sat_f64_s
    body([], [0x20, 0, 0xfc, 7]), // i64.trunc_sat_f64_u
    body([], [0x20, 0, 0xfc, 0]), // i32.trunc_sat_f32_s
  ],
}));
T("trunc_sat", () => [
  satInst.exports.s0(NaN), satInst.exports.s0(1e30),
  satInst.exports.s0(-1e30), satInst.exports.s1(-5),
  satInst.exports.s1(1e30), String(satInst.exports.s2(1e30)),
  String(satInst.exports.s3(-1)), satInst.exports.s4(Infinity),
].join(","));

// Constants + unreachable trap
const constInst = instantiate(mod({
  types: [funcType([], [I32]), funcType([], [I64]),
          funcType([], [F64])],
  funcs: [[0], [1], [2], [0]],
  exports: [exp("a", 0, 0), exp("b", 0, 1), exp("c", 0, 2),
            exp("boom", 0, 3)],
  code: [
    body([], ic(-123456)),
    body([], i64c(-(1n << 62n))),
    body([], f64c(2.5)),
    body([], [0x00]), // unreachable
  ],
}));
T("consts", () => [constInst.exports.a(),
  String(constInst.exports.b()), constInst.exports.c()].join(","));
T("unreachable", () => constInst.exports.boom());
console.log("done");
