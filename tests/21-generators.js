// B7: generators — yield/yield*, next/return/throw, delegation,
// finally on return(), iterator protocol integration.
function* g1() { let a = yield 1; let b = yield a + 1; return b; }
let it = g1();
console.log(it.next(), it.next(10), it.next(20), it.next());
function* g2() { try { yield 1; yield 2; } finally { console.log("g2fin"); } }
let it2 = g2(); console.log(it2.next());
console.log(it2.return(99)); console.log(it2.next());
function* g3() { try { yield 1; } catch (e) { console.log("g3catch", e); yield 2; } yield 3; }
let it3 = g3(); console.log(it3.next());
console.log(it3.throw("x")); console.log(it3.next());
// delegation
function* inner() { yield "i1"; return "iret"; }
function* outer() { let r = yield* inner(); console.log("outer-r", r);
  yield* [7, 8]; return 9; }
console.log([...outer()]);
for (let v of outer()) console.log("fo", v);
function* d1() { try { yield 1; yield 2; } finally { console.log("d1fin"); } }
function* d2() { yield* d1(); }
let itd = d2(); console.log(itd.next()); console.log(itd.return(77));
function* d3() { try { yield 1; } catch (e) { console.log("d3catch", e); return 5; } }
function* d4() { let r = yield* d3(); console.log("d4r", r); }
let itd4 = d4(); itd4.next(); console.log(itd4.throw("zz"));
// delegate without throw: closed, then throw propagates
let dclosed = 0;
let custom = { [Symbol.iterator]() { return {
  next() { return { value: 1, done: false }; },
  return() { dclosed++; return { done: true }; } }; } };
function* d5() { try { yield* custom; } catch (e) { console.log("d5catch", e.name, e.message, dclosed); } }
let itd5 = d5(); itd5.next(); console.log(itd5.throw("qq"));
// return/throw before start, after done
function* g4() { console.log("g4body"); yield 1; }
console.log(g4().return(5));
try { g4().throw("pre"); } catch (e) { console.log("prethrow", e); }
let it4 = g4(); it4.next(); it4.next();
console.log(it4.next(), it4.return(6));
try { it4.throw("done"); } catch (e) { console.log("donethrow", e); }
// yield in finally on return(); second return() abandons finally
function* g5() { try { yield 1; }
  finally { console.log("g5fin1"); yield 2; console.log("g5fin2"); } }
let it5 = g5(); console.log(it5.next()); console.log(it5.return(50));
console.log(it5.next()); console.log(it5.next());
let it5b = g5(); it5b.next();
console.log(it5b.return(50)); console.log(it5b.return(60));
// throw into finally that yields
function* g6() { try { yield 1; }
  finally { console.log("g6fin"); yield 2; console.log("g6fin2"); } }
let it6 = g6(); it6.next();
try { console.log(it6.throw("t6")); } catch (e) { console.log("g6throw", e); }
try { console.log(it6.next()); } catch (e) { console.log("g6throw2", e); }
// for-of close on break/return/throw; destructuring close
function* g7() { try { yield 1; yield 2; yield 3; } finally { console.log("g7fin"); } }
for (let v of g7()) { console.log("g7", v); break; }
let [first] = g7(); console.log("destr", first);
console.log([...g7()]);
// closures, this, arguments, operand temporaries across yield
function mk() { let c = 0;
  return function* () { c++; yield c; c++; yield arguments.length + c; }; }
let mi = mk()(1, 2, 3); console.log(mi.next(), mi.next(), mi.next());
function* tmp() { return (yield 1) + (yield 2) * 10; }
let ti = tmp(); ti.next(); ti.next(3); console.log(ti.next(4));
const o = { k: 3, *gm(x) { yield x + this.k; } };
console.log([...o.gm(30)]);
// destructuring defaults + class heritage/computed name across yield
function* dg() { let [a = (yield 1)] = []; console.log("dg-a", a);
  let { b = (yield 2) } = {}; console.log("dg-b", b); }
let itd2 = dg(); console.log(itd2.next());
console.log(itd2.next(100)); console.log(itd2.next(200));
class Base {}
function* cg() { class K extends (yield "base") {
  [(yield "name")]() { return 1; } } return K; }
let itc = cg(); console.log(itc.next()); console.log(itc.next(Base));
let kr = itc.next("m");
console.log(kr.done, new kr.value().m(), kr.value.prototype instanceof Base);
// reentrant next, new, tags, prototype, Symbol.iterator identity
function* re() { yield itre.next(); }
let itre = re();
try { itre.next(); } catch (e) { console.log("reentrant", e.name, e.message); }
function* gf() {}
try { new gf(); } catch (e) { console.log("new-gen", e.name); }
console.log(Object.prototype.toString.call(gf),
            Object.prototype.toString.call(gf()));
let gg = gf();
console.log(gg[Symbol.iterator]() === gg, typeof gf.prototype,
            gg.next === gf.prototype.next);
// param defaults run at call time; throw is synchronous
let pdlog = [];
function* gpd(x = (pdlog.push("def"), 4)) { yield x; }
let itp = gpd(); console.log("pdlog", pdlog); console.log(itp.next());
function* gpd2(x = (() => { throw "gpd"; })()) { yield x; }
try { gpd2(); } catch (e) { console.log("gpd2", e); }
// many suspended generators under GC pressure
let gens = [];
function* cnt(n) { yield n; yield n * 2; }
for (let i = 0; i < 300; i++) gens.push(cnt(i));
let junk = 0;
for (let i = 0; i < 20000; i++) { let t = { a: i, b: [i, i + 1] }; junk += t.a; }
console.log("gens", gens[0].next().value, gens[299].next().value,
            gens[299].next().value, junk);
// hot numeric loop inside a generator (OSR must not break suspend)
function* hot() { let s = 0; for (let i = 0; i < 100000; i++) s += i;
  yield s; let t = 0; for (let i = 0; i < 100000; i++) t += i; return t; }
let hi = hot(); console.log("hot", hi.next(), hi.next());
console.log("gen-done");
