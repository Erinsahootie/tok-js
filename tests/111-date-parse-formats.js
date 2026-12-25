// Round 111: Date.parse common non-ISO formats (WPT/web:
// RFC 2822, Date.toString round-trip, slash dates, month
// names, AM/PM, zone abbreviations and offsets). ISO forms
// still win first; unknown words stay NaN. Local-midnight
// forms print the same in both engines in any host zone.
const cases = ["2026/01/02", "01/02/2026", "1/2/2026",
  "13/02/2026", "02/13/2026", "1/2/26", "01/02/69",
  "01/02/49", "01/02/50", "Jan 2 2026", "January 2, 2026",
  "2 Jan 2026", "02-Jan-2026", "2026-Jan-02", "Jan-02-2026",
  "Fri Jan 02 2026", "Fri, 02 Jan 2026 03:04:05 GMT",
  "Fri, 02 Jan 26 03:04:05 GMT",
  "Fri Jan 02 2026 03:04:05 GMT+0000 (Coordinated Universal Time)",
  "Fri Jan 02 2026 03:04:05 GMT-0700 (Mountain Standard Time)",
  "Jan 2 2026 3:04 PM", "Jan 2 2026 3:04:05.123 PM",
  "01/02/2026 15:04:05", "2026/01/02 15:04",
  "Jan 2, 2026, 3:04 PM", "2 January 2026 15:04 UTC",
  "Jan 2 2026 EST", "Jan 2 2026 03:04 EST",
  "Jan 2 2026 03:04 PST", "Jan 2 2026 03:04 BST",
  "Jan 2 2026 03:04 +02:00", "Jan 2 2026 03:04 +0200",
  "Jan 2 2026 03:04 GMT+02", "03:04:05", "Jan 2026",
  "2026 Jan", "Jan 2", "2026-1-2", "26-01-02",
  "01-02-2026", "2026.01.02", "01.02.2026", "20260102",
  "Jan 32 2026", "Feb 30 2026", "Jan 2 2026 25:00",
  "Foo 2 2026", "Thu, 01 Jan 1970 00:00:00 GMT",
  "01 Jan 1970 00:00:00 +0000",
  "January 2 2026 03:04:05.123456789", "Mon Jan 02 2026",
  "2026-01-02T03:04:05.123Z junk", "  Jan   2   2026  ",
  "JAN 2 2026", "Sept 2 2026", "Jan 2 2026 12:00 AM",
  "Jan 2 2026 12:00 PM", "Jan 2 2026 13:00 PM",
  "Jan 2 2026 24:00", "Jan 2 26", "2026-01-02",
  "2026-01-02T03:04:05Z", "junk", ""];
for (const s of cases) {
  const d = new Date(s);
  console.log(JSON.stringify(s),
    isNaN(d) ? "NaN" : d.toISOString());
}
let fixed = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));
console.log("roundtrip",
  new Date(fixed.toString()).getTime() === fixed.getTime());
console.log("parse==ctor",
  Date.parse("Fri, 02 Jan 2026 03:04:05 GMT") ===
    Date.UTC(2026, 0, 2, 3, 4, 5));
console.log("done");
