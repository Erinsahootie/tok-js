// Round 114: Date local-time DST gap / ambiguous wall times
// (Test262 Date constructor + setters + parse, WPT): a
// spring-forward gap wall time shifts forward by the gap
// (02:30 -> 03:30 daylight in US zones), a fall-back
// ambiguous wall time picks the earlier instant. Exact
// values are host-zone dependent, so both engines print
// the same fixed wall times in whatever zone the suite
// runs in; the dates below cover US/EU/southern-hemisphere
// (incl. 30/45-minute) transitions, so a DST zone hits
// several of them. Verified byte-identical to Node under
// America/Denver, America/New_York, Europe/London,
// Australia/Sydney, Australia/Lord_Howe, Pacific/Chatham,
// Pacific/Apia, Asia/Kathmandu and UTC.
function show(label, d) {
  console.log(label, isNaN(d) ? "NaN" : d.toISOString(),
    d.getHours(), d.getMinutes(), d.getTimezoneOffset());
}
// US 2026: spring Mar 8 02:00, fall Nov 1 02:00
show("us gap", new Date(2026, 2, 8, 2, 30));
show("us gap start", new Date(2026, 2, 8, 2, 0));
show("us before gap", new Date(2026, 2, 8, 1, 59, 59));
show("us after gap", new Date(2026, 2, 8, 3, 0));
show("us ambig", new Date(2026, 10, 1, 1, 30));
show("us ambig start", new Date(2026, 10, 1, 1, 0));
show("us after ambig", new Date(2026, 10, 1, 2, 0));
show("us gap parse iso", new Date("2026-03-08T02:30:00"));
show("us ambig parse iso", new Date("2026-11-01T01:30:00"));
show("us gap parse fmt", new Date("Mar 8 2026 2:30 AM"));
show("us ambig parse fmt", new Date("Nov 1 2026 1:30 AM"));
let d = new Date(2026, 2, 8, 1, 30);
d.setHours(2, 30); show("us gap setHours", d);
let d2 = new Date(2026, 10, 1, 2, 30);
d2.setHours(1, 30); show("us ambig setHours", d2);
let d3 = new Date(2026, 2, 7, 2, 30);
d3.setDate(8); show("us gap setDate", d3);
console.log("us spring day h",
  (new Date(2026, 2, 9) - new Date(2026, 2, 8)) / 3600000);
console.log("us fall day h",
  (new Date(2026, 10, 2) - new Date(2026, 10, 1)) / 3600000);
// EU 2026: spring Mar 29 01:00 UTC, fall Oct 25 01:00 UTC
show("eu gap", new Date(2026, 2, 29, 1, 30));
show("eu gap2", new Date(2026, 2, 29, 2, 30));
show("eu ambig", new Date(2026, 9, 25, 1, 30));
show("eu ambig2", new Date(2026, 9, 25, 2, 30));
// Sydney 2026: fall Apr 5 03:00, spring Oct 4 02:00
show("syd ambig", new Date(2026, 3, 5, 2, 30));
show("syd gap", new Date(2026, 9, 4, 2, 30));
// Lord Howe 30-minute DST: fall Apr 5 02:00, spring Oct 4 02:00
show("lh ambig", new Date(2026, 3, 5, 1, 45));
show("lh gap", new Date(2026, 9, 4, 2, 15));
// Chatham 45-minute offset: fall Apr 5 03:45, spring Sep 27 02:45
show("chat ambig", new Date(2026, 3, 5, 3, 30));
show("chat gap", new Date(2026, 8, 27, 3, 0));
// ordinary wall times still round-trip
for (const args of [[2026, 0, 15, 12, 30], [2026, 6, 15, 12, 30],
                    [1999, 11, 31, 23, 59], [2030, 5, 1, 0, 0]]) {
  const x = new Date(...args);
  console.log("roundtrip", args.join(","),
    x.getFullYear(), x.getMonth(), x.getDate(), x.getHours(),
    x.getMinutes(), x.getTimezoneOffset());
}
console.log("done");
