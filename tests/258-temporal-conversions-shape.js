// Temporal depth: cross-type conversions, PlainYearMonth/
// PlainMonthDay, namespace shape, error kinds.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };

feat("plain-year-month",()=>
  eq(Temporal.PlainYearMonth.from("2024-02"),"2024-02")&&
  Temporal.PlainYearMonth.from("2024-02").daysInMonth===29&&
  eq(Temporal.PlainYearMonth.from("2024-02").add({months:1}),
    "2024-03")&&
  eq(Temporal.PlainYearMonth.from("2024-02")
    .toPlainDate({day:15}),"2024-02-15")&&
  Temporal.PlainYearMonth.compare("2024-02","2024-03")===-1&&
  eq(Temporal.PlainYearMonth.from("2024-01")
    .until("2025-03",{largestUnit:"years"}),"P1Y2M"));
feat("plain-month-day",()=>
  eq(Temporal.PlainMonthDay.from("02-29"),"02-29")&&
  eq(Temporal.PlainMonthDay.from("--02-29"),"02-29")&&
  eq(Temporal.PlainMonthDay.from("02-29")
    .toPlainDate({year:2024}),"2024-02-29")&&
  eq(Temporal.PlainMonthDay.from({monthCode:"M02",day:29}),
    "02-29")&&
  eq(Temporal.PlainMonthDay.from("02-29").with({day:28}),
    "02-28")&&
  throws(()=>Temporal.PlainMonthDay.from("02-29")
    .toPlainDate({year:2023}),"RangeError"));
feat("cross conversions",()=>
  eq(Temporal.PlainDate.from(
    Temporal.PlainDateTime.from("2024-01-02T03:00")),
    "2024-01-02")&&
  eq(Temporal.PlainTime.from(
    Temporal.PlainDateTime.from("2024-01-02T03:04")),
    "03:04:00")&&
  eq(Temporal.PlainDate.from("2024-06-15")
    .toZonedDateTime({timeZone:"America/New_York",
      plainTime:"09:30"}),
    "2024-06-15T09:30:00-04:00[America/New_York]")&&
  eq(Temporal.PlainTime.from("09:30").toZonedDateTime(
    {plainDate:"2024-06-15",timeZone:"America/New_York"}),
    "2024-06-15T09:30:00-04:00[America/New_York]"));
feat("namespace shape",()=>
  ["Now","PlainDate","PlainTime","PlainDateTime",
   "ZonedDateTime","Duration","Instant","PlainYearMonth",
   "PlainMonthDay"].every(k=>Temporal[k]!==undefined)&&
  Object.prototype.toString.call(
    Temporal.PlainDate.from("2024-01-01"))===
    "[object Temporal.PlainDate]"&&
  Object.prototype.toString.call(Temporal)==="[object Temporal]"&&
  Temporal.PlainDate.length===3&&
  Temporal.PlainTime.length===0&&
  Temporal.PlainDateTime.length===3&&
  Temporal.ZonedDateTime.length===2&&
  Temporal.Duration.length===0&&
  Temporal.Instant.length===1&&
  Temporal.PlainDate.prototype.add.length===1&&
  Temporal.PlainDate.prototype.toString.length===0);
feat("from returns copy",()=>{
  const d=Temporal.PlainDate.from("2024-01-01");
  const dur=Temporal.Duration.from("P1D");
  return Temporal.PlainDate.from(d)!==d&&
    Temporal.Duration.from(dur)!==dur&&
    eq(Temporal.PlainDate.from(d),"2024-01-01");});
feat("error kinds",()=>
  throws(()=>Temporal.PlainDate.from("not-a-date"),
    "RangeError")&&
  // Node's draft Temporal says RangeError here, the final
  // spec TypeError; accept either kind.
  (()=>{ try{ Temporal.PlainDate.from(42); return false; }
    catch(e){ return e.constructor.name==="TypeError"||
      e.constructor.name==="RangeError"; } })()&&
  throws(()=>Temporal.Duration.from("P1X"),"RangeError")&&
  throws(()=>Temporal.PlainDate.from("2024-01-01")
    .until("2024-01-02",{largestUnit:"hours"}),"RangeError")&&
  throws(()=>Temporal.PlainTime.from("01:00")
    .until("02:00",{largestUnit:"days"}),"RangeError"));
