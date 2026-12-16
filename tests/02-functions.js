function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
console.log(fib(20));
function counter() { let c = 0; return function() { return ++c; }; }
const c1 = counter(), c2 = counter();
console.log(c1(), c1(), c2(), c1());
const add = (a, b) => a + b;
const sq = x => x * x;
console.log(add(3, 4), sq(9));
function greet(name = "world", punct = "!") { return "hello " + name + punct; }
console.log(greet(), greet("erin"), greet("erin", "?"));
function sum(...nums) { let s = 0; for (const n of nums) s += n; return s; }
console.log(sum(1, 2, 3, 4), sum());
console.log([1, 2, 3].map(x => x * 2));
console.log([1, 2, 3, 4, 5].filter(x => x % 2 === 0));
console.log([1, 2, 3, 4].reduce((a, b) => a + b, 0));
console.log([5, 12, 8].find(x => x > 10), [5, 12, 8].findIndex(x => x > 10));
console.log([1, 2, 3].some(x => x > 2), [1, 2, 3].every(x => x > 0));
let total = 0; [10, 20, 30].forEach(x => { total += x; }); console.log(total);
function outer() { let x = 10; function inner() { return x * 2; } return inner(); }
console.log(outer());
const obj = { val: 42, getVal: function() { return this.val; }, arrow: () => typeof this };
console.log(obj.getVal());
function makeAdder(n) { return x => x + n; }
console.log(makeAdder(5)(10), makeAdder(100)(1));
console.log((function() { return "iife"; })());
function fact(n, acc = 1) { return n <= 1 ? acc : fact(n - 1, acc * n); }
console.log(fact(10));
function args() { return arguments.length + ":" + arguments[0]; }
console.log(args("a", "b", "c"));
const nums = [3, 1, 4, 1, 5];
console.log(Math.max(...nums));
function applyTwice(f, x) { return f(f(x)); }
console.log(applyTwice(x => x + 3, 10));
