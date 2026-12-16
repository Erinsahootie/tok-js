// JIT stage 2: loop OSR (top-level, nested, break/continue, bailouts).
let s = 0;
for (let i = 0; i < 100000; i++) { s += i; }
console.log(s);

let pts = [];
for (let i = 0; i < 100; i++) pts.push({x: i, y: i * 2});
let s2 = 0;
for (let r = 0; r < 50; r++) {
  for (let i = 0; i < 100; i++) { s2 += pts[i].x + pts[i].y; }
}
console.log(s2);

// mixed shapes in the array: poly guards / bailout resume
let mixed = [{x: 1}, {y: 0, x: 2}, {x: 3, z: 0}, {a: 0, b: 0, x: 4}];
let s3 = 0;
for (let r = 0; r < 500; r++) {
  for (let i = 0; i < 4; i++) { s3 += mixed[i].x; }
}
console.log(s3);
mixed[1] = {x: "10"};
let s4 = 0;
for (let r = 0; r < 500; r++) {
  for (let i = 0; i < 4; i++) { s4 += mixed[i].x; }
}
console.log(s4);

let s5 = 0;
let i5 = 0;
while (i5 < 50000) { s5 += i5; i5++; }
console.log(s5);

let s6 = 0;
let i6 = 0;
do { s6 += i6; i6++; } while (i6 < 50000);
console.log(s6);

let s7 = 0;
for (let i = 0; i < 100000; i++) {
  if (i % 3 === 0) continue;
  if (i > 60000) break;
  s7 += i;
}
console.log(s7);

var gs = 0;
for (var gi = 0; gi < 50000; gi++) { gs += gi; }
console.log(gs, gi);

let s8 = 0;
for (let i = NaN; i < 10; i++) { s8++; }
console.log(s8);

function outer(n) {
  let t = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 100; j++) { t += i * j; }
  }
  return t;
}
console.log(outer(200));
