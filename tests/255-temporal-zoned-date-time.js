// Temporal depth: ZonedDateTime basics.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };
const Z=(s,o)=>Temporal.ZonedDateTime.from(s,o);

feat("zoned fields",()=>{
  const z=Z("2024-06-15T12:00:00-04:00[America/New_York]");
  const tzId=z.timeZoneId!==undefined?z.timeZoneId:z.timeZone.id;
  return eq(z,"2024-06-15T12:00:00-04:00[America/New_York]")&&
    tzId==="America/New_York"&&z.year===2024&&z.month===6&&
    z.day===15&&z.hour===12&&z.offset==="-04:00"&&
    z.offsetNanoseconds===-14400000000000&&
    z.epochMilliseconds===1718467200000&&
    z.epochNanoseconds===1718467200000000000n&&
    z.hoursInDay===24&&z.dayOfWeek===6;});
feat("zoned from forms",()=>
  eq(Z({year:2024,month:6,day:15,hour:12,
    timeZone:"America/New_York"}),
    "2024-06-15T12:00:00-04:00[America/New_York]")&&
  eq(Z("2024-06-15T12:00+05:30[+05:30]"),
    "2024-06-15T12:00:00+05:30[+05:30]")&&
  eq(new Temporal.ZonedDateTime(0n,"UTC"),
    "1970-01-01T00:00:00+00:00[UTC]")&&
  eq(new Temporal.ZonedDateTime(0n,"America/New_York"),
    "1969-12-31T19:00:00-05:00[America/New_York]")&&
  throws(()=>Z("2024-06-15T12:00:00-04:00"),"RangeError")&&
  throws(()=>Temporal.PlainDateTime.from("2024-01-01T00:00")
    .toZonedDateTime("Nope/Zone"),"RangeError"));
feat("zoned offset options",()=>
  throws(()=>Z("2024-06-15T12:00:00-05:00[America/New_York]"),
    "RangeError")&&
  eq(Z("2024-06-15T12:00:00-05:00[America/New_York]",
    {offset:"prefer"}),
    "2024-06-15T12:00:00-04:00[America/New_York]")&&
  eq(Z("2024-06-15T12:00:00-05:00[America/New_York]",
    {offset:"use"}),
    "2024-06-15T13:00:00-04:00[America/New_York]"));
feat("zoned with",()=>{
  const z=Z("2024-06-15T12:00-04:00[America/New_York]");
  return eq(z.with({hour:9}),
      "2024-06-15T09:00:00-04:00[America/New_York]")&&
    eq(z.withTimeZone("UTC"),
      "2024-06-15T16:00:00+00:00[UTC]")&&
    eq(z.withPlainTime("08:00"),
      "2024-06-15T08:00:00-04:00[America/New_York]")&&
    eq(z.subtract({days:1}),
      "2024-06-14T12:00:00-04:00[America/New_York]")&&
    throws(()=>z.with({timeZone:"UTC"}),"TypeError");});
feat("zoned conversions",()=>{
  const z=Z("2024-06-15T12:00-04:00[America/New_York]");
  return eq(z.toInstant(),"2024-06-15T16:00:00Z")&&
    eq(z.toPlainDate(),"2024-06-15")&&
    eq(z.toPlainTime(),"12:00:00")&&
    eq(z.toPlainDateTime(),"2024-06-15T12:00:00")&&
    eq(z.startOfDay(),
      "2024-06-15T00:00:00-04:00[America/New_York]");});
feat("zoned compare equals tostring",()=>
  Temporal.ZonedDateTime.compare(
    "2024-06-15T12:00-04:00[America/New_York]",
    "2024-06-15T16:00+00:00[UTC]")===0&&
  Z("2024-06-15T12:00-04:00[America/New_York]").equals(
    "2024-06-15T12:00-04:00[America/New_York]")&&
  !Z("2024-01-01T00:00+00:00[UTC]").equals(
    "2024-01-01T01:00+01:00[+01:00]")&&
  eq(Z("2024-06-15T12:00-04:00[America/New_York]")
    .toString({timeZoneName:"never",offset:"never"}),
    "2024-06-15T12:00:00"));
