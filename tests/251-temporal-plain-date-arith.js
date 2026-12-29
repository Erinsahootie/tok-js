// Temporal depth: PlainDate add/subtract/with/until/since.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };
const PD=s=>Temporal.PlainDate.from(s);

feat("plain-date add",()=>
  eq(PD("2024-01-31").add({months:1}),"2024-02-29")&&
  eq(PD("2024-01-31").add({months:1,days:1}),"2024-03-01")&&
  eq(PD("2024-01-31").add({months:1,hours:25}),"2024-03-01")&&
  eq(PD("2024-01-01").add({weeks:2,days:1}),"2024-01-16")&&
  eq(PD("2024-03-01").add("-P1D"),"2024-02-29")&&
  throws(()=>PD("2024-01-31").add({months:1},
    {overflow:"reject"}),"RangeError"));
feat("plain-date subtract",()=>
  eq(PD("2024-03-31").subtract({months:1}),"2024-02-29")&&
  eq(PD("2024-03-01").subtract("-P1D"),"2024-03-02")&&
  eq(PD("2025-03-15").subtract({years:1,months:1,days:14}),
    "2024-02-01"));
feat("plain-date with",()=>
  eq(PD("2024-01-31").with({month:2}),"2024-02-29")&&
  eq(PD("2024-01-15").with({monthCode:"M02"}),"2024-02-15")&&
  eq(PD("2024-02-29").with({day:1}),"2024-02-01")&&
  throws(()=>PD("2024-01-31").with({month:2},
    {overflow:"reject"}),"RangeError"));
feat("plain-date until",()=>
  eq(PD("2024-02-29").until("2024-03-01"),"P1D")&&
  eq(PD("2024-02-29").until("2025-03-15",
    {largestUnit:"years"}),"P1Y15D")&&
  eq(PD("2024-02-29").until("2025-03-15"),"P380D")&&
  eq(PD("2024-01-31").until("2024-03-30",
    {largestUnit:"months"}),"P1M30D")&&
  eq(PD("2024-03-30").until("2024-01-31",
    {largestUnit:"months"}),"-P1M29D")&&
  eq(PD("2024-01-01").until("2024-01-20",
    {largestUnit:"weeks"}),"P2W5D"));
feat("plain-date since",()=>
  eq(PD("2024-02-29").since("2024-02-01"),"P28D")&&
  eq(PD("2024-02-29").since("2023-01-15",
    {largestUnit:"years"}),"P1Y1M14D")&&
  eq(PD("2024-03-30").since("2024-01-31",
    {largestUnit:"months"}),"P1M29D"));
feat("plain-date until rounding",()=>
  eq(PD("2024-01-31").until("2024-03-30",
    {largestUnit:"months",smallestUnit:"months",
     roundingMode:"halfExpand"}),"P2M")&&
  eq(PD("2024-01-01").until("2024-01-20",
    {largestUnit:"weeks",smallestUnit:"weeks",
     roundingMode:"halfExpand"}),"P3W")&&
  eq(PD("2024-01-01").until("2025-07-01",
    {largestUnit:"years",smallestUnit:"years",
     roundingMode:"halfExpand"}),"P1Y")&&
  eq(PD("2024-01-01").until("2024-01-20",
    {smallestUnit:"days",roundingIncrement:7,
     roundingMode:"halfExpand"}),"P21D"));
feat("plain-date conversions",()=>
  eq(PD("2024-02-29").toPlainDateTime("13:45"),
    "2024-02-29T13:45:00")&&
  eq(PD("2024-02-29").toPlainDateTime(),"2024-02-29T00:00:00")&&
  eq(PD("2024-02-29").toPlainYearMonth(),"2024-02")&&
  eq(PD("2024-02-29").toPlainMonthDay(),"02-29"));
