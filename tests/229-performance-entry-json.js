const j=x=>console.log(JSON.stringify(x));

const m=performance.mark("mm",{startTime:5,detail:{a:1}});
const mj=m.toJSON(); j([mj.name,mj.entryType,mj.startTime,mj.duration,mj.detail.a]);
const me=performance.measure("meas",{start:2,duration:3,detail:"d"});
const ej=me.toJSON(); j([ej.name,ej.entryType,ej.startTime,ej.duration,ej.detail]);
j([typeof PerformanceResourceTiming.prototype.toJSON,
   "contentType" in PerformanceResourceTiming.prototype,
   "deliveryType" in PerformanceResourceTiming.prototype,
   "renderBlockingStatus" in PerformanceResourceTiming.prototype]);
