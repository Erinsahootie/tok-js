// Round 109: Date toString/toTimeString long zone name
// (Test262 Date.prototype.toString shape; browsers/Node print
// "GMT+0000 (Coordinated Universal Time)"). Exact strings are
// host-zone dependent, so both engines print the same fixed
// instants in whatever zone the suite runs in (TZ=UTC in CI:
// Coordinated Universal Time). Winter + summer instants cover
// standard/daylight naming.
let winter = new Date(Date.UTC(2026, 0, 15, 12, 0, 0));
let summer = new Date(Date.UTC(2026, 6, 15, 12, 0, 0));
console.log(winter.toString());
console.log(summer.toString());
console.log(winter.toTimeString());
console.log(summer.toTimeString());
console.log(String(winter) === winter.toString());
console.log(winter.toDateString());
console.log(new Date(NaN).toString(), new Date(NaN).toTimeString());
console.log(/GMT[+-]\d{4} \(.+\)$/.test(winter.toString()),
  /GMT[+-]\d{4} \(.+\)$/.test(summer.toTimeString()));
console.log(typeof Date(), /GMT[+-]\d{4} \(.+\)$/.test(Date()));
console.log(new Date(0).toString());
console.log("done");
