const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

j([Event.NONE,Event.CAPTURING_PHASE,Event.AT_TARGET,Event.BUBBLING_PHASE]);
feat("proto-constants","NONE" in Event.prototype,()=>Event.prototype.AT_TARGET===2);
feat("preconnect",typeof fetch.preconnect==="function",()=>{fetch.preconnect("http://x");return true;});
feat("timingSafeEqual",typeof crypto.timingSafeEqual==="function",()=>{
  return crypto.timingSafeEqual(new Uint8Array([1,2]),new Uint8Array([1,2]))===true&&
         crypto.timingSafeEqual(new Uint8Array([1,2]),new Uint8Array([1,3]))===false;});
