// Temporal depth: Duration.
const feat=(label,fn)=>{ if(typeof Temporal!=="undefined"){ if(fn()===false) throw new Error(label); } console.log(label,"ok"); };
const eq=(a,b)=>String(a)===String(b);
const throws=(fn,name)=>{ try{ fn(); }catch(e){ return e.constructor.name===name; } return false; };
const D=s=>Temporal.Duration.from(s);

feat("duration fields",()=>{
  const d=D("P1Y2M3DT4H5M6.5S");
  return eq(d,"P1Y2M3DT4H5M6.5S")&&d.years===1&&
    d.months===2&&d.weeks===0&&d.days===3&&d.hours===4&&
    d.minutes===5&&d.seconds===6&&d.milliseconds===500&&
    d.sign===1&&d.blank===false;});
feat("duration from forms",()=>
  eq(D({hours:25}),"PT25H")&&eq(D("-P1D"),"-P1D")&&
  eq(D("PT0S"),"PT0S")&&D("PT0S").sign===0&&
  D("PT0S").blank===true&&eq(D("P1W"),"P1W")&&
  eq(D({weeks:2,days:2}),"P2W2D")&&
  eq(D("PT1,5H"),"PT1H30M")&&eq(D("+P1DT2H"),"P1DT2H")&&
  eq(D("PT90M"),"PT90M")&&
  eq(new Temporal.Duration(1,2,3,4,5,6,7,8,9,10),
    "P1Y2M3W4DT5H6M7.00800901S")&&
  throws(()=>D({}),"TypeError")&&
  throws(()=>D({days:1,hours:-1}),"RangeError")&&
  throws(()=>D({hours:1.9}),"RangeError")&&
  throws(()=>D("P1.5D"),"RangeError"));
feat("duration negated abs with",()=>
  eq(D("-P1DT2H").negated(),"P1DT2H")&&
  eq(D("-P1DT2H").abs(),"P1DT2H")&&
  eq(D("P1Y2M3DT4H").with({days:0}),"P1Y2MT4H")&&
  eq(D("P1D").with({days:-2}),"-P2D"));
feat("duration add subtract",()=>
  eq(D("PT1H").add("PT30M"),"PT1H30M")&&
  eq(D("PT25H").add("PT1H"),"PT26H")&&
  eq(D("P1D").add("PT25H"),"P2DT1H")&&
  eq(D("PT90M").add("PT90M"),"PT180M")&&
  eq(D("P1Y").add("P1M",{relativeTo:"2024-01-01"}),
    "P1Y1M")&&
  eq(D("P1Y").subtract("P1M",{relativeTo:"2024-01-01"}),
    "P11M")&&
  throws(()=>D("P1Y").add("P1M"),"RangeError"));
feat("duration compare",()=>
  Temporal.Duration.compare("PT1H","PT2H")===-1&&
  Temporal.Duration.compare("PT25H","P1D")===1&&
  Temporal.Duration.compare("P1M","P30D",
    {relativeTo:"2024-01-01"})===1&&
  Temporal.Duration.compare("P1D","PT23H",
    {relativeTo:"2024-03-10T00:00-05:00[America/New_York]"})
    ===0&&
  throws(()=>Temporal.Duration.compare("P1M","P30D"),
    "RangeError"));
feat("duration total",()=>
  D("PT90M").total("hours")===1.5&&
  D("P1D").total("hours")===24&&
  D("PT36H").total("days")===2&&
  D("P1Y").total({unit:"days",relativeTo:"2024-01-01"})===366&&
  D("P45D").total({unit:"months",relativeTo:"2024-01-01"})===
    1.4827586206896552&&
  D("P1D").total({unit:"hours",
    relativeTo:"2024-03-10T00:00-05:00[America/New_York]"})
    ===23);
feat("duration round",()=>
  eq(D("PT90M").round({largestUnit:"hours"}),"PT1H30M")&&
  eq(D("PT1H40M").round(
    {smallestUnit:"hours",roundingMode:"halfExpand"}),"PT2H")&&
  eq(D("P40D").round({largestUnit:"months",
    smallestUnit:"days",relativeTo:"2024-01-01"}),"P1M9D")&&
  eq(D("PT47H").round({largestUnit:"days",
    relativeTo:"2024-03-09T12:00-05:00[America/New_York]"}),
    "P2D")&&
  eq(D("-PT90M").round(
    {smallestUnit:"hours",roundingMode:"halfExpand"}),
    "-PT2H"));
feat("duration tostring",()=>
  eq(D("PT1.5S").toString({fractionalSecondDigits:3}),
    "PT1.500S")&&
  JSON.stringify(D("P1D"))==='"P1D"'&&
  throws(()=>D("P1D").valueOf(),"TypeError"));
