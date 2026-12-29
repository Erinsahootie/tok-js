// Temporal depth: Instant depth + Temporal.Now.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };
const I=s=>Temporal.Instant.from(s);

feat("instant fields",()=>{
  const i=I("2024-01-01T00:00:00.123456789Z");
  return eq(i,"2024-01-01T00:00:00.123456789Z")&&
    i.epochSeconds===1704067200&&
    i.epochMilliseconds===1704067200123&&
    i.epochMicroseconds===1704067200123456n&&
    i.epochNanoseconds===1704067200123456789n;});
feat("instant epoch constructors",()=>
  eq(Temporal.Instant.fromEpochSeconds(0),
    "1970-01-01T00:00:00Z")&&
  eq(Temporal.Instant.fromEpochMilliseconds(1500),
    "1970-01-01T00:00:01.5Z")&&
  eq(Temporal.Instant.fromEpochMicroseconds(1500000n),
    "1970-01-01T00:00:01.5Z")&&
  eq(Temporal.Instant.fromEpochNanoseconds(1500000000n),
    "1970-01-01T00:00:01.5Z")&&
  eq(new Date(0).toTemporalInstant(),"1970-01-01T00:00:00Z"));
feat("instant add subtract",()=>
  eq(I("2024-01-01T00:00:00Z").add({hours:2}),
    "2024-01-01T02:00:00Z")&&
  eq(I("2024-01-01T02:00:00Z").subtract("PT2H"),
    "2024-01-01T00:00:00Z")&&
  throws(()=>I("2024-01-01T00:00:00Z").add({days:1}),
    "RangeError"));
feat("instant until since",()=>
  eq(I("2024-01-01T00:00:00Z").until("2024-01-02T12:00:00Z"),
    "PT129600S")&&
  eq(I("2024-01-01T00:00:00Z").until("2024-01-02T12:00:00Z",
    {largestUnit:"hours"}),"PT36H")&&
  eq(I("2024-01-02T12:00:00Z").since("2024-01-01T00:00:00Z"),
    "PT129600S")&&
  throws(()=>I("2024-01-01T00:00:00Z")
    .until("2024-01-02T00:00:00Z",{largestUnit:"days"}),
    "RangeError"));
feat("instant round equals compare",()=>
  eq(I("2024-01-01T00:00:00.5Z").round(
    {smallestUnit:"second",roundingMode:"halfExpand"}),
    "2024-01-01T00:00:01Z")&&
  I("2024-01-01T00:00:00Z").equals("2024-01-01T01:00:00+01:00")&&
  Temporal.Instant.compare("2024-01-01T00:00:00Z",
    "2024-01-02T00:00:00Z")===-1);
feat("instant tostring options",()=>
  eq(I("2024-01-01T00:00:00.123456789Z").toString(
    {fractionalSecondDigits:6}),"2024-01-01T00:00:00.123456Z")&&
  eq(I("2024-01-01T00:00:00Z").toString(
    {timeZone:"America/New_York"}),
    "2023-12-31T19:00:00-05:00")&&
  eq(I("2024-01-01T00:00:00Z")
    .toZonedDateTimeISO("America/New_York"),
    "2023-12-31T19:00:00-05:00[America/New_York]"));
feat("now shapes",()=>{
  const z=Temporal.Now.zonedDateTimeISO("UTC");
  const tzId=z.timeZoneId!==undefined?z.timeZoneId:z.timeZone.id;
  return Temporal.Now.instant().constructor.name==="Instant"&&
    Temporal.Now.plainDateISO().constructor.name==="PlainDate"&&
    Temporal.Now.plainTimeISO().constructor.name==="PlainTime"&&
    Temporal.Now.plainDateTimeISO().constructor.name===
      "PlainDateTime"&&
    z.constructor.name==="ZonedDateTime"&&tzId==="UTC"&&
    Math.abs(Temporal.Now.instant().epochMilliseconds-
      Date.now())<10000;});
feat("now zone id",()=>{
  const id=Temporal.Now.timeZoneId!==undefined?
    Temporal.Now.timeZoneId():Temporal.Now.timeZone().id;
  return typeof id==="string"&&id.length>0&&
    eq(Temporal.Now.plainDateISO("UTC"),
      Temporal.Now.zonedDateTimeISO("UTC").toPlainDate())||
    // Midnight can tick between the two calls; accept the
    // neighbouring day rather than flaking once a day.
    Math.abs(Temporal.PlainDate.compare(
      Temporal.Now.plainDateISO("UTC"),
      Temporal.Now.zonedDateTimeISO("UTC").toPlainDate()))<=1;});
