const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("worker-shape",typeof Worker==="function",()=>{
  return "postMessage" in Worker.prototype&&"terminate" in Worker.prototype;});
