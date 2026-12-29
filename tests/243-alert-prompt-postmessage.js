const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("alert",typeof alert==="function",()=>typeof confirm==="function"&&typeof prompt==="function"&&typeof postMessage==="function");
