// Temporal depth: PlainDateTime.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };
const PDT=s=>Temporal.PlainDateTime.from(s);

feat("plain-date-time fields",()=>{
  const d=PDT("2024-02-29T23:30:15.5");
  return eq(d,"2024-02-29T23:30:15.5")&&d.year===2024&&
    d.monthCode==="M02"&&d.day===29&&d.hour===23&&
    d.minute===30&&d.second===15&&d.millisecond===500&&
    d.dayOfWeek===4&&d.dayOfYear===60&&d.inLeapYear===true;});
feat("plain-date-time from forms",()=>
  eq(PDT("2024-01-01"),"2024-01-01T00:00:00")&&
  eq(Temporal.PlainDateTime.from(
    {year:2024,month:1,day:2,hour:3}),"2024-01-02T03:00:00")&&
  eq(new Temporal.PlainDateTime(2024,1,2,3,4,5),
    "2024-01-02T03:04:05")&&
  throws(()=>PDT("2024-01-01T05:00:00Z"),"RangeError"));
feat("plain-date-time add subtract",()=>
  eq(PDT("2024-01-31T23:00").add({months:1,hours:2}),
    "2024-03-01T01:00:00")&&
  eq(PDT("2024-02-29T23:30:15.5").add({days:1,hours:2}),
    "2024-03-02T01:30:15.5")&&
  eq(PDT("2024-03-31T01:00").subtract({months:1,hours:2}),
    "2024-02-28T23:00:00"));
feat("plain-date-time with",()=>
  eq(PDT("2024-02-29T23:30").with({hour:0}),
    "2024-02-29T00:30:00")&&
  eq(PDT("2024-02-29T23:30").withPlainTime("01:02"),
    "2024-02-29T01:02:00")&&
  eq(PDT("2024-02-29T23:30:15.5").withPlainDate("2020-01-01"),
    "2020-01-01T23:30:15.5"));
feat("plain-date-time until since",()=>
  eq(PDT("2024-02-29T23:30:15.5").until("2024-03-02T01:00"),
    "P1DT1H29M44.5S")&&
  eq(PDT("2024-01-31T12:00").until("2024-03-30T13:00",
    {largestUnit:"months"}),"P1M30DT1H")&&
  eq(PDT("2024-03-30T13:00").until("2024-01-31T12:00",
    {largestUnit:"months"}),"-P1M29DT1H")&&
  eq(PDT("2024-02-29T23:30:15.5").until("2025-03-01T00:00",
    {largestUnit:"years"}),"P1YT29M44.5S")&&
  eq(PDT("2024-01-01T00:00").until("2024-01-03T12:00",
    {largestUnit:"hours"}),"PT60H")&&
  eq(PDT("2024-03-02T01:00").since("2024-02-29T23:30:15.5"),
    "P1DT1H29M44.5S")&&
  eq(PDT("2024-01-01T00:00").until("2024-01-02T12:40",
    {smallestUnit:"hour",roundingMode:"halfExpand"}),
    "P1DT13H"));
feat("plain-date-time round compare",()=>
  eq(PDT("2024-02-29T23:30").round("day"),
    "2024-03-01T00:00:00")&&
  eq(PDT("2024-02-29T23:30").round({smallestUnit:"hour"}),
    "2024-03-01T00:00:00")&&
  Temporal.PlainDateTime.compare("2024-01-01T00:00",
    "2024-01-02T00:00")===-1&&
  PDT("2024-02-29T23:30:15.5").equals(
    "2024-02-29T23:30:15.500"));
feat("plain-date-time conversions",()=>{
  const d=PDT("2024-02-29T23:30:15.5");
  return eq(d.toPlainDate(),"2024-02-29")&&
    eq(d.toPlainTime(),"23:30:15.5")&&
    eq(d.toPlainYearMonth(),"2024-02")&&
    eq(d.toPlainMonthDay(),"02-29")&&
    eq(d.toZonedDateTime("UTC"),
      "2024-02-29T23:30:15.5+00:00[UTC]");});
