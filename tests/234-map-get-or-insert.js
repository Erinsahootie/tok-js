const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("map",typeof Map.prototype.getOrInsert==="function",()=>{
  const m=new Map(); const a=m.getOrInsert("k",1); const b=m.getOrInsert("k",2);
  const c=m.getOrInsertComputed("x",k=>k.length);
  return a===1&&b===1&&c===1&&m.size===2;});
feat("weakmap",typeof WeakMap.prototype.getOrInsert==="function",()=>{
  const wm=new WeakMap(); const k={}; return wm.getOrInsert(k,7)===7&&wm.getOrInsert(k,8)===7;});
