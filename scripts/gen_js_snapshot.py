#!/usr/bin/env python3
"""Regenerate the jsSnapshot pool/scalar tables in js.tok.

Startup snapshot (flip blocker 1, 2026-12-16): after jsInit +
DOM prelude install, the host streams realm state out through
pluto_snap_write and later streams it back through
pluto_snap_read, so realm creation / navigation reset is a
memcpy restore instead of a prelude reinstall (~190 ms debug).

Every top-level pool must be classified here, or generation
fails (drift guard, like gen_js_reset.py):

- SLICE: bump pools copied [0:count] (count scalar at save
  time; restore reads the same byte count because scalars are
  restored first, so the count matches).
- FULL: sparse/probed tables and small state pools copied at
  full capacity.
- SKIP: pure scratch (dead at a quiescent task boundary;
  counters come back with the scalars), GC marks (cleared in
  fixups), JIT feedback/native pointers (fJit is raw mmap
  pointers -- never snapshot; freed + zeroed on restore),
  IC/OSR feedback (cleared), host source slices.

Scalars: the jsReset list inverted -- save post-install
values, restore them, except PRESERVE (host budgets / RNG /
CLI flag survive, same as jsReset).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JS = ROOT / "js.tok"
PRESERVE = {"jsDeadlineMsCfg", "jsMemLimit", "rngState", "dumpCode",
            "snapBytes", "snapFailed"}
BEGIN = "// BEGIN GENERATED jsSnapshot tables (scripts/gen_js_snapshot.py)"
END = "// END GENERATED jsSnapshot tables"

# Bump pools: pool -> count scalar (elements, not bytes).
SLICE = {
    "bp": "bpN", "sOff": "sN", "sLen": "sN", "sHash": "sN",
    "sInt": "sN", "sKind": "sN",
    "vTag": "vN", "vNum": "vN", "vObj": "vN",
    "cVal": "cN", "cCap": "cN",
    "oKind": "oN", "oShape": "oN", "oProto": "oN", "oPOff": "oN",
    "oPCap": "oN", "oEOff": "oN", "oELen": "oN", "oECap": "oN",
    "oFunc": "oN", "oEnv": "oN", "oName": "oN", "oFlags": "oN",
    "prState": "oN", "prReact": "oN", "prUnhandled": "prUnhandledN",
    "rOnF": "rN", "rOnR": "rN", "rChild": "rN", "rState": "rN",
    "rVal": "rN", "rNext": "rN",
    "pv": "pvN", "ev": "evN", "dv": "dvN",
    "shParent": "shN", "shName": "shN", "shCount": "shN",
    "symDesc": "symN", "symReg": "symN",
    "eParent": "eN", "eOff": "eN", "eCnt": "eN", "eCap": "eN",
    "eThisT": "eN", "eThisN": "eN", "eThisO": "eN", "eNewTgtO": "eN", "ec": "ecN",
    "fOff": "fN", "fLen": "fN", "fPar": "fN", "fArity": "fN",
    "fLoc": "fN",
    "fName": "fN", "fSrc": "fN", "fFlags": "fN", "fArgsSlot": "fN",
    "fCapOff": "fN", "fUpCnt": "fN", "fSelf": "fN",
    "capPool": "capPoolN",
    "codeOp": "codeN", "codeArg": "codeN",
    "icShape": "codeN", "icSlot": "codeN",
    "coKind": "coN", "coState": "coN", "coPc": "coN",
    "coSavedN": "coN", "coHandlerN": "coN", "coSelfVal": "coN",
    "coPromiseVal": "coN", "coDelegateVal": "coN",
    "coPendVal": "coN", "coQueueVal": "coN", "coReqVal": "coN",
    "coAwaitCont": "coN",
    "consts": "constsN",
    "hostRoots": "hostRootN", "hostRootName": "hostRootN",
    "jsAwaitRoots": "jsAwaitRootN",
    "modSpec": "modN", "modSrc": "modN", "modState": "modN",
    "modNsVal": "modN", "modDepsVal": "modN",
    "modPromiseVal": "modN", "modCoroVal": "modN",
    "modErrVal": "modN", "modFid": "modN", "modDepOff": "modN",
    "modDepCnt": "modN", "modImpOff": "modN", "modImpCnt": "modN",
    "modExpOff": "modN", "modExpCnt": "modN",
    "modEvalNext": "modN", "modGateDone": "modN",
    "modParsed": "modN", "modErrKind": "modN",
    "depRaw": "depN", "depMod": "depN",
    "impLocal": "impN", "impName": "impN", "impDep": "impN",
    "expName": "expN", "expLocal": "expN", "expDep": "expN",
    "expImpName": "expN", "expKind": "expN",
    "aliasSpec": "aliasN", "aliasTarget": "aliasN",
    "biName": "biCount", "biKind": "biCount",
    "statObj": "statN", "statName": "statN", "statVal": "statN",
}

# Sparse probed tables + small state: full capacity copy.
FULL = {
    "inTab", "trPar", "trName", "trVal",
    "biHashName", "biHashId", "biWrap",
    "mfName", "mfCode", "mfSlot", "mfBuiltin",
    "regFree", "bpFreeList", "evFree", "dvFree", "ecFree",
    "jobA", "jobB", "jobC",
    "fmtStr",
}

# Pure scratch / feedback / pointers: never copied. Counters
# return with the scalars; marks + JIT + IC/OSR state are
# cleared in jsSnapFixups.
SKIP = {
    "mcObj", "mcIdx", "mcGen", "mapEpoch",
    "snapScalarsI", "snapScalarsF",
    "sb", "sMark", "vMark", "cMark", "oMark", "eMark", "rMark",
    "fJit", "fCalls", "fHasLoop",
    "stT", "stN", "stO",
    "frRet", "frFunc", "frBase", "frEnv", "frThisT", "frThisN",
    "frThisO", "frNewTgtO",
    "tmpRoots", "jsErrBuf", "jsJitTicks", "jitRecDepth",
    "conBuf", "bigRoots",
    "bigScrA", "bigScrB", "bigScrC", "bigScrD", "bigScrE",
    "bigScrF", "bigScrG", "bigScrH", "bigScrI", "bigScrJ",
    "bigScrK", "bigScrL", "bigScrM", "bigScrN", "bigScrO",
    "bigScrP", "bigScrQ",
    "encScratch", "tmpDigits", "jsonSeen", "jsonSeenKey", "srcBuf",
    "inspAnc", "inspRef",
    "tKind", "tVal", "tNum", "tLine", "tOff", "tEnd", "tplBrace",
    "lxParen", "lxBrace", "lxFnKind", "lxFnDepth",
    "nKind", "nA", "nB", "nC", "nD", "nNext", "nStr", "nLine",
    "nSrcS", "nSrcE",
    "nNum", "nE", "pCtxKind", "pCtxInPar",
    "bufOp", "bufArg", "bufName", "optPatchPos", "bufJump",
    "scName", "scSlot", "scConst", "upName", "upConst",
    "ctxNLocals", "ctxUpOff", "ctxUpCnt", "ctxGlobal",
    "ctxStrict", "ctxMod", "ctxModDepsSlot", "capImpStk",
    "capConstStk",
    "capStk", "ctxCapBase", "astDone",
    "lpBreak", "lpCont", "lpContTgt", "lpLabel", "lpBreakFin",
    "lpContFin", "patchPos", "patchNext",
    "finBody", "finKind", "finDepth", "finName",
    "ctxFnKind", "ctxHandlerDepth", "scMarks", "ctxScBases",
    "nsName", "frName", "fr2Name",
    "hPc", "hSp", "hFp",
    "fmtBuf", "fmtDigits", "sdCand", "trapArgs",
    "coScratch", "coBuf", "coStackKind",
    "pxScratchKeys", "pxScratchAttrs", "pxScratchSmall",
    "argT", "argN", "argO",
    "jitBuf", "jitDepth", "jitOff", "jitFixPos", "jitFixTgt",
    "jitArgs", "jitTmpF", "jitTmpI", "jitLocalKind",
    "jitEntryKind", "jitLocalUse", "jitLocalReg",
    "jitIsTarget", "jitLocalStored", "jitSnapK", "jitSnapS",
    "jitStK", "jitStS", "jitBailBlk", "jitBailStack",
    "jitShapeList", "jitSlotList", "jitLocPos", "jitDoneFix",
    "fJitSig", "fJitRet", "fJitFails", "fJitCompiles",
    "fJitAttempts",
    "spPc", "spShape", "spSlot", "osrCount", "osrState",
    "inlDepthAt", "inlSnapK", "inlLocKind", "inlIsTgt",
    "inlStoredDom", "inlStoredCur", "inlStK", "inlOff",
    "inlFixPos", "inlFixTgt",
    "omCode", "omHeader", "omEnd", "omFid", "omNloc",
    "omAttempts", "omFails", "omCompiles", "omKinds",
    "omStored", "omEntry", "osrBuf", "osrBufEntry",
    "bmPc", "bmDepth", "bmKinds", "bmSrcs",
    "tsBuf", "tmBuf", "tmSec", "exclKeys", "jpBuf",
    "rxNK", "rxNA", "rxNB", "rxNC", "rxND", "rxNext",
    "rxOp", "rxA", "rxB", "rxC", "rxD",
    "rxClsLo", "rxClsHi", "rxClsOff", "rxClsCnt", "rxClsNeg",
    "rxClsPOff", "rxClsPCnt", "rxPropList",
    "rxStA", "rxStB", "rxCaps", "rxCapSt", "rxGName",
    "rxAltId", "rxAltBr", "rxGSigId", "rxGSigBr",
    "rxGSigOff", "rxGSigCnt",
    "rxCacheBytes", "rxTmpLo", "rxTmpHi", "rxTmpBytes",
    # parse-gaps scratch: label/private scopes, eval private
    # snapshots, normalize work buffers
    "pLabelName", "pLabelKind", "pendLabel",
    "pPrivName", "pPrivVar", "pPrivKind", "pPrivCtor",
    "evalPrivOff", "evalPrivCnt", "evalPrivName", "evalPrivVar",
    "evalPrivKind", "evalPrivCtor",
    "normDec", "normOut", "normTmp", "normRes", "locScr",
    "modLinkMark", "modResVisit", "modScratchBuf",
    "modSegOff", "modSegLen", "modWork", "modSeen", "modNames",
}

ELEM = {"i64": 8, "f64": 8, "u8": 1, "i32": 4, "bool": 1}


def pools(src):
    out = []
    for m in re.finditer(
            r"^([A-Za-z_][A-Za-z0-9_]*) := alloc\((\w+), (.+?)\)"
            r"(?: //.*)?$", src, re.M):
        out.append(m.groups())
    return out


def scalars(src):
    out = []
    for line in src.splitlines():
        m = re.match(r"^([A-Za-z_][A-Za-z0-9_]*) := (.+)$", line)
        if not m:
            continue
        name, val = m.group(1), m.group(2).split(" //")[0].strip()
        if val.startswith("alloc("):
            continue
        if re.match(r"^(CAP_|T_|ATTR_|EK_)", name):
            continue
        if name in PRESERVE:
            continue
        if not re.fullmatch(r"-?\d+(\.\d+)?", val):
            raise SystemExit(f"non-literal top-level scalar {name}")
        out.append((name, "." in val))
    return out


def render(src):
    ps = pools(src)
    names = {p[0] for p in ps}
    classified = set(SLICE) | FULL | SKIP
    missing = names - classified
    # snapScalarsI/F are generated by this script; absent on
    # first run before the section exists.
    extra = classified - names - {"snapScalarsI", "snapScalarsF"}
    if missing or extra:
        raise SystemExit(
            f"unclassified pools {sorted(missing)}; "
            f"classified but absent {sorted(extra)}; "
            "classify in scripts/gen_js_snapshot.py")
    sc = scalars(src)
    ints = [n for n, isf in sc if not isf]
    floats = [n for n, isf in sc if isf]
    lines = [BEGIN]
    lines.append(f"snapScalarsI := alloc(i64, {len(ints)})")
    lines.append(f"snapScalarsF := alloc(f64, {max(len(floats),1)})")
    # scalar save/restore, chunked like jsResetScalars
    for kind, items, arr in (("I", ints, "snapScalarsI"),
                             ("F", floats, "snapScalarsF")):
        chunks = [items[i:i + 170] for i in range(0, len(items), 170)]
        for idx, chunk in enumerate(chunks, 1):
            base = (idx - 1) * 170
            lines.append(f"fn jsSnapScalars{kind}{idx}Save() {{")
            for j, name in enumerate(chunk):
                lines.append(f"  {arr}[{base + j}] = {name}")
            lines.append("}")
            lines.append(f"fn jsSnapScalars{kind}{idx}Restore() {{")
            for j, name in enumerate(chunk):
                lines.append(f"  {name} = {arr}[{base + j}]")
            lines.append("}")
        lines.append(f"fn jsSnapScalars{kind}Save() {{")
        for idx in range(1, len(chunks) + 1):
            lines.append(f"  jsSnapScalars{kind}{idx}Save()")
        lines.append("}")
        lines.append(f"fn jsSnapScalars{kind}Restore() {{")
        for idx in range(1, len(chunks) + 1):
            lines.append(f"  jsSnapScalars{kind}{idx}Restore()")
        lines.append("}")
    # pool save/restore: snapW/snapR accumulate byte count in
    # snapBytes and latch snapFailed on short write/read.
    entries = []
    for name, ty, expr in ps:
        if name in SKIP:
            continue
        if name in SLICE:
            entries.append((name, f"{SLICE[name]} * {ELEM[ty]}"))
        else:
            entries.append((name, f"({expr}) * {ELEM[ty]}"))
    chunks = [entries[i:i + 60] for i in range(0, len(entries), 60)]
    for idx, chunk in enumerate(chunks, 1):
        lines.append(f"fn jsSnapPools{idx}Save() !io {{")
        for name, nbytes in chunk:
            lines.append(f"  snapW(addr({name}), {nbytes})")
        lines.append("}")
        lines.append(f"fn jsSnapPools{idx}Restore() !io {{")
        for name, nbytes in chunk:
            lines.append(f"  snapR(addr({name}), {nbytes})")
        lines.append("}")
    lines.append("fn jsSnapPoolsSave() !io {")
    for idx in range(1, len(chunks) + 1):
        lines.append(f"  jsSnapPools{idx}Save()")
    lines.append("}")
    lines.append("fn jsSnapPoolsRestore() !io {")
    for idx in range(1, len(chunks) + 1):
        lines.append(f"  jsSnapPools{idx}Restore()")
    lines.append("}")
    lines.append(END)
    return "\n".join(lines), len(entries), len(ints), len(floats)


def main():
    src = JS.read_text()
    section, npools, ni, nf = render(src)
    if BEGIN not in src or END not in src:
        raise SystemExit("generated-section markers missing in js.tok")
    head, rest = src.split(BEGIN, 1)
    _, tail = rest.split(END, 1)
    new = head + section + tail
    if "--check" in sys.argv:
        if new != src:
            print("jsSnapshot tables stale: "
                  "run scripts/gen_js_snapshot.py")
            return 1
        print(f"jsSnapshot tables current ({npools} pools, "
              f"{ni} int + {nf} float scalars)")
        return 0
    JS.write_text(new)
    print(f"wrote jsSnapshot tables ({npools} pools, "
          f"{ni} int + {nf} float scalars)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
