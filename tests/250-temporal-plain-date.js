// Temporal depth (slice B): PlainDate basics. Node 24 gates
// Temporal behind --harmony-temporal, so like test 239 the
// checks run only where Temporal exists (tok-js always;
// Node when run with the flag) and print the same lines
// either way.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };

feat("plain-date fields",()=>{
  const d=Temporal.PlainDate.from("2024-02-29");
  return eq(d,"2024-02-29")&&d.year===2024&&d.month===2&&
    d.monthCode==="M02"&&d.day===29&&d.dayOfWeek===4&&
    d.dayOfYear===60&&d.weekOfYear===9&&d.daysInWeek===7&&
    d.daysInMonth===29&&d.daysInYear===366&&
    d.monthsInYear===12&&d.inLeapYear===true&&
    d.era===undefined&&d.eraYear===undefined;});
feat("plain-date calendar spellings",()=>{
  const d=Temporal.PlainDate.from("2024-02-29");
  const id=d.calendarId!==undefined?d.calendarId:d.calendar.id;
  return id==="iso8601";});
feat("plain-date from forms",()=>
  eq(Temporal.PlainDate.from({year:2024,month:2,day:29}),"2024-02-29")&&
  eq(Temporal.PlainDate.from({year:2024,monthCode:"M02",day:1}),"2024-02-01")&&
  eq(new Temporal.PlainDate(2024,2,29),"2024-02-29")&&
  eq(Temporal.PlainDate.from("20240229"),"2024-02-29")&&
  eq(Temporal.PlainDate.from("2024-02-29T10:00"),"2024-02-29")&&
  eq(Temporal.PlainDate.from("-000001-01-01"),"-000001-01-01")&&
  eq(Temporal.PlainDate.from("+010000-01-01"),"+010000-01-01"));
feat("plain-date overflow",()=>
  eq(Temporal.PlainDate.from({year:2023,month:2,day:29}),"2023-02-28")&&
  throws(()=>Temporal.PlainDate.from({year:2023,month:2,day:29},
    {overflow:"reject"}),"RangeError")&&
  throws(()=>Temporal.PlainDate.from("2023-02-29"),"RangeError")&&
  throws(()=>new Temporal.PlainDate(2023,2,29),"RangeError"));
feat("plain-date compare equals",()=>
  Temporal.PlainDate.compare("2024-01-01","2024-01-02")===-1&&
  Temporal.PlainDate.compare("2024-01-02","2024-01-01")===1&&
  Temporal.PlainDate.from("2024-02-29").equals("2024-02-29")&&
  !Temporal.PlainDate.from("2024-02-29").equals("2024-03-01"));
feat("plain-date tostring json",()=>
  eq(Temporal.PlainDate.from("2024-02-29").toString(
    {calendarName:"always"}),"2024-02-29[u-ca=iso8601]")&&
  JSON.stringify(Temporal.PlainDate.from("2024-02-29"))===
    '"2024-02-29"'&&
  throws(()=>Temporal.PlainDate.from("2024-02-29").valueOf(),
    "TypeError"));
feat("plain-date iso fields locale",()=>
  JSON.stringify(Temporal.PlainDate.from("2024-02-29")
    .getISOFields())===
    '{"calendar":"iso8601","isoDay":29,"isoMonth":2,"isoYear":2024}'&&
  Temporal.PlainDate.from("2024-02-29")
    .toLocaleString("en-US")==="2/29/2024");
feat("plain-date week boundaries",()=>
  ["2024-01-01","2023-01-01","2020-12-31","2019-12-30",
   "2021-01-01","2024-12-30"]
    .map(s=>Temporal.PlainDate.from(s).weekOfYear)
    .join(" ")==="1 52 53 1 53 1");
