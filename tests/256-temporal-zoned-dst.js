// Temporal depth: ZonedDateTime across DST transitions.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };
const Z=(s,o)=>Temporal.ZonedDateTime.from(s,o);
const wall=(s,tz,opts)=>Temporal.PlainDateTime.from(s)
  .toZonedDateTime(tz,opts);

feat("zoned spring forward add",()=>{
  const z=wall("2024-03-10T01:30","America/New_York");
  return eq(z,"2024-03-10T01:30:00-05:00[America/New_York]")&&
    eq(z.add({days:1}),
      "2024-03-11T01:30:00-04:00[America/New_York]")&&
    eq(z.add({hours:24}),
      "2024-03-11T02:30:00-04:00[America/New_York]")&&
    z.hoursInDay===23&&
    eq(z.startOfDay(),
      "2024-03-10T00:00:00-05:00[America/New_York]");});
feat("zoned add date then exact time",()=>
  eq(Z("2024-03-09T01:30-05:00[America/New_York]")
    .add({days:1,hours:2}),
    "2024-03-10T04:30:00-04:00[America/New_York]")&&
  eq(Z("2024-01-15T12:00-05:00[America/New_York]")
    .add({months:2}),
    "2024-03-15T12:00:00-04:00[America/New_York]"));
feat("zoned gap disambiguation",()=>
  eq(wall("2024-03-10T02:30","America/New_York"),
    "2024-03-10T03:30:00-04:00[America/New_York]")&&
  eq(wall("2024-03-10T02:30","America/New_York",
    {disambiguation:"earlier"}),
    "2024-03-10T01:30:00-05:00[America/New_York]")&&
  throws(()=>wall("2024-03-10T02:30","America/New_York",
    {disambiguation:"reject"}),"RangeError"));
feat("zoned fold disambiguation",()=>
  eq(wall("2024-11-03T01:30","America/New_York"),
    "2024-11-03T01:30:00-04:00[America/New_York]")&&
  eq(wall("2024-11-03T01:30","America/New_York",
    {disambiguation:"later"}),
    "2024-11-03T01:30:00-05:00[America/New_York]")&&
  Z("2024-11-03T12:00-05:00[America/New_York]")
    .hoursInDay===25);
feat("zoned until since dst",()=>
  eq(Z("2024-03-09T12:00-05:00[America/New_York]")
    .until("2024-03-11T12:00-04:00[America/New_York]"),
    "PT47H")&&
  eq(Z("2024-03-09T12:00-05:00[America/New_York]")
    .until("2024-03-11T12:00-04:00[America/New_York]",
      {largestUnit:"days"}),"P2D")&&
  eq(Z("2024-03-09T13:00-05:00[America/New_York]")
    .until("2024-03-10T12:00-04:00[America/New_York]",
      {largestUnit:"days"}),"PT22H")&&
  eq(Z("2024-01-31T12:00-05:00[America/New_York]")
    .until("2024-03-30T13:00-04:00[America/New_York]",
      {largestUnit:"months"}),"P1M30DT1H")&&
  eq(Z("2024-03-30T13:00-04:00[America/New_York]")
    .since("2024-01-31T12:00-05:00[America/New_York]",
      {largestUnit:"months"}),"P1M29DT1H"));
feat("zoned round and midnight gap",()=>
  eq(Z("2024-06-15T12:00-04:00[America/New_York]")
    .round("day"),"2024-06-16T00:00:00-04:00[America/New_York]")&&
  eq(Z("2024-06-15T12:40-04:00[America/New_York]")
    .round({smallestUnit:"hour"}),
    "2024-06-15T13:00:00-04:00[America/New_York]")&&
  eq(Temporal.PlainDate.from("2024-09-08")
    .toZonedDateTime("America/Santiago"),
    "2024-09-08T01:00:00-03:00[America/Santiago]"));
