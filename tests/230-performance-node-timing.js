const j=x=>console.log(JSON.stringify(x));

j([typeof performance.nodeTiming,performance.nodeTiming.name,performance.nodeTiming.entryType]);
const f=performance.timerify(function add(a,b){return a+b;});
j(f(2,3));
j(performance.getEntriesByType("measure").some(e=>e.name==="add"));
j(typeof performance.markResourceTiming);
