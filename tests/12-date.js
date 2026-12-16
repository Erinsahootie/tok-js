// Date: fixed timestamps only (plus Date.now type/range). Local-time
// checks are round-trips so the suite passes in any host timezone.
const d = new Date(Date.UTC(2020, 0, 2, 3, 4, 5, 6));
console.log(d.getTime(), d.valueOf(), +d, d - 0);
console.log(d.toISOString(), d.toJSON(), JSON.stringify({ d }));
console.log(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(),
  d.getUTCDay(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(),
  d.getUTCMilliseconds());
console.log(d);
console.log(new Date(0).toISOString(), new Date(-1).toISOString());
console.log(new Date(8640000000000000).toISOString());
console.log(new Date(8640000000000001).getTime());
console.log(new Date(Date.UTC(999, 0, 2)).toISOString());
console.log(new Date(Date.UTC(10000, 0, 2)).toISOString());
console.log(new Date(Date.UTC(-1, 0, 2)).toISOString());
console.log(Date.UTC(2020, 0, 2, 3, 4, 5, 6), Date.UTC(99, 0, 1),
  Date.UTC(2020), Date.UTC());
console.log(Date.UTC(2020, 12, 32), Date.UTC(2019, 1, 29),
  Date.UTC(2020, 1, 29));
console.log(new Date(1.9).getTime(), new Date(-1.9).getTime(),
  new Date(null).getTime(), new Date(true).getTime(),
  new Date(undefined).getTime());
console.log(new Date(d).getTime() === d.getTime(), d instanceof Date,
  Object.prototype.toString.call(d), d.constructor === Date);
console.log(typeof Date, Date.name, Date.length, Date.now.length,
  Date.parse.length, Date.UTC.length);

// ISO parsing
console.log(Date.parse("2020-01-02"), Date.parse("2020-01"),
  Date.parse("2020"));
console.log(Date.parse("2020-01-02T03:04:05Z"),
  Date.parse("2020-01-02T03:04Z"),
  Date.parse("2020-01-02T03:04:05.123456Z"));
console.log(Date.parse("2020-01-02T03:04:05+02:00"),
  Date.parse("2020-01-02T03:04:05+0200"),
  Date.parse("2020-01-02T03:04:05-05:30"));
console.log(Date.parse("2020-02-30T00:00:00Z"),
  Date.parse("2020-01-02T24:00:00Z"));
console.log(Date.parse("+010000-01-02T00:00:00Z"));
console.log(Date.parse("junk"), Date.parse("2020-13-01"),
  Date.parse("2020-01-32"), Date.parse("2020-01-02T25:00:00Z"),
  Date.parse("2020-01-02T03:04:05+02"), Date.parse(""));
console.log(new Date("2020-01-02T03:04:05Z").getTime());

// local constructor round-trip + offset identity (any timezone)
const loc = new Date(2020, 6, 15, 12, 30, 45, 500);
console.log(loc.getFullYear(), loc.getMonth(), loc.getDate(),
  loc.getHours(), loc.getMinutes(), loc.getSeconds(),
  loc.getMilliseconds());
console.log(loc.toDateString(), loc.toTimeString().slice(0, 8),
  loc.toTimeString().includes("GMT"));
console.log((Date.UTC(2020, 6, 15, 12, 30, 45, 500) - loc.getTime()) / 60000
  === loc.getTimezoneOffset());
console.log(new Date(99, 0, 1).getFullYear(), new Date(99, 0, 1).getYear());
const loc2 = new Date("2020-01-02T03:04:05");
console.log(loc2.getFullYear(), loc2.getMonth(), loc2.getDate(),
  loc2.getHours(), loc2.getMinutes(), loc2.getSeconds());
console.log(new Date(2020, 0, 2).getDay() ===
  new Date(2020, 0, 2).getUTCDay() ||
  Math.abs(new Date(2020, 0, 2).getTimezoneOffset()) > 0);

// overflow normalisation, setTime, comparisons, string form
console.log(new Date(Date.UTC(2020, 0, 1, 25, 61, 61, 1000)).toISOString());
const st = new Date(0);
console.log(st.setTime(123456789), st.getTime(), st.toISOString());
const a = new Date(1000), b = new Date(2000);
console.log(a < b, a > b, a.getTime() === 1000, b - a);
console.log(String(d) === d.toString(), d.toString().includes("GMT"),
  d == d.toString());
console.log(typeof Date(), Date().includes("GMT"));
console.log(typeof Date.now(), Date.now() > 1700000000000,
  new Date().getTime() > 1700000000000);

// invalid dates
const inv = new Date(NaN);
console.log(inv, inv.getTime(), inv.getFullYear(), inv.getUTCMonth(),
  inv.getTimezoneOffset(), inv.toString(), inv.toDateString(),
  inv.toTimeString(), inv.toJSON(), JSON.stringify({ inv }));
try { inv.toISOString(); } catch (e) { console.log(e.name, e.message); }
try { d.getTime.call({}); } catch (e) { console.log(e.name, e.message); }
console.log(new Date("not a date").toString());

// GC pressure with dates rooted in a map
const keep = new Map();
for (let i = 0; i < 3000; i++) {
  const t = new Date(Date.UTC(2020, 0, 1) + i * 86400000);
  if (i % 1000 === 0) keep.set(i, t);
}
console.log(keep.size, keep.get(0).toISOString(),
  keep.get(2000).getUTCFullYear());

// setters + subclass
const sd = new Date(Date.UTC(2020, 0, 2, 3, 4, 5, 6));
console.log(sd.setUTCHours(10), sd.toISOString());
console.log(sd.setUTCMinutes(30, 15), sd.toISOString());
sd.setUTCDate(32);
console.log(sd.toISOString());
sd.setUTCFullYear(2021, 1, 28);
console.log(sd.toISOString());
sd.setUTCMonth(12);
console.log(sd.toISOString(), sd.setUTCMilliseconds(999),
  sd.getUTCMilliseconds());
const ld = new Date(2020, 0, 2, 3, 4, 5);
ld.setHours(23, 59);
console.log(ld.getHours(), ld.getMinutes(), ld.getDate());
ld.setDate(1);
console.log(ld.getDate(), ld.getMonth(), ld.getFullYear());
console.log(new Date(NaN).setHours(1), new Date(0).setYear(99),
  new Date(0).getFullYear());
class MyDate extends Date {}
const md = new MyDate(123456789);
console.log(md instanceof Date, md instanceof MyDate, md.getTime(),
  md.toISOString());
