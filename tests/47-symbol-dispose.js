console.log(typeof Symbol.dispose, String(Symbol.dispose));
console.log(typeof Symbol.asyncDispose, String(Symbol.asyncDispose));
console.log("dispose" in Symbol, Object.getOwnPropertyNames(Symbol).includes("dispose"));
class A { [Symbol.dispose]() { return 42; } }
console.log(new A()[Symbol.dispose]());
try { Object.defineProperty(Symbol, "dispose", { value: 1 }); } catch (e) { console.log(e.message); }
