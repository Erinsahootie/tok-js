const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("messages",typeof BuildMessage==="function",()=>{
  return typeof BuildError==="function"&&typeof ResolveMessage==="function"&&
    typeof ResolveError==="function"&&"message" in BuildMessage.prototype;});
