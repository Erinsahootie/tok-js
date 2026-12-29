const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("shadowrealm",typeof ShadowRealm==="function",()=>{
  const r=new ShadowRealm(); return r.evaluate("1+2")===3;});
