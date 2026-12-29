// Temporal depth: PlainTime.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };
const PT=s=>Temporal.PlainTime.from(s);

feat("plain-time fields",()=>{
  const t=PT("23:59:58.123456789");
  return eq(t,"23:59:58.123456789")&&t.hour===23&&
    t.minute===59&&t.second===58&&t.millisecond===123&&
    t.microsecond===456&&t.nanosecond===789;});
feat("plain-time from forms",()=>
  eq(PT("05:06"),"05:06:00")&&eq(PT("T05:06:07"),"05:06:07")&&
  eq(PT("05"),"05:00:00")&&
  eq(Temporal.PlainTime.from({hour:5}),"05:00:00")&&
  eq(Temporal.PlainTime.from({minute:30}),"00:30:00")&&
  eq(Temporal.PlainTime.from({hour:24}),"23:00:00")&&
  eq(new Temporal.PlainTime(1,2,3,4,5,6),"01:02:03.004005006")&&
  throws(()=>PT("24:00"),"RangeError")&&
  throws(()=>Temporal.PlainTime.from({}),"TypeError"));
feat("plain-time add subtract",()=>
  eq(PT("23:59:58.123456789").add({seconds:2}),
    "00:00:00.123456789")&&
  eq(PT("00:30").subtract({hours:1}),"23:30:00")&&
  eq(PT("12:00").add({years:1,months:1,days:1,hours:1}),
    "13:00:00")&&
  eq(PT("23:59").add("PT2M"),"00:01:00"));
feat("plain-time with",()=>
  eq(PT("23:59:58").with({minute:0}),"23:00:58")&&
  throws(()=>PT("12:00").with({hour:24},
    {overflow:"reject"}),"RangeError"));
feat("plain-time until since",()=>
  eq(PT("01:00").until("03:30"),"PT2H30M")&&
  eq(PT("03:00").until("01:00"),"-PT2H")&&
  eq(PT("01:00").until("03:30:15",
    {largestUnit:"minutes"}),"PT150M15S")&&
  eq(PT("03:30").since("01:00"),"PT2H30M")&&
  eq(PT("00:00").until("01:40",
    {smallestUnit:"hour",roundingMode:"halfExpand"}),"PT2H")&&
  Temporal.PlainTime.compare("01:00","02:00")===-1&&
  PT("01:00").equals("01:00:00"));
feat("plain-time round",()=>
  eq(PT("23:59:58").round({smallestUnit:"minute"}),
    "00:00:00")&&
  eq(PT("12:34:56").round(
    {smallestUnit:"minute",roundingMode:"floor"}),
    "12:34:00")&&
  eq(PT("12:07").round({smallestUnit:"minute",
    roundingIncrement:15,roundingMode:"halfExpand"}),
    "12:00:00"));
feat("plain-time tostring",()=>
  eq(PT("23:59:58.123456789").toString(
    {fractionalSecondDigits:3}),"23:59:58.123")&&
  eq(PT("05:06:07").toString({smallestUnit:"minute"}),
    "05:06")&&
  JSON.stringify(PT("05:06:07"))==='"05:06:07"'&&
  throws(()=>PT("05:06:07").valueOf(),"TypeError"));
