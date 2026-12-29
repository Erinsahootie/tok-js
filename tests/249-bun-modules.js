const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("bun-modules",(()=>{try{require("bun:sqlite");return true;}catch(e){return false;}})(),()=>{
  const mods=require("module").builtinModules;
  return ["bun","bun:ffi","bun:jsc","bun:sqlite","bun:test","undici","ws"]
    .every(m=>mods.includes(m))&&typeof require("bun:sqlite").Database==="function"&&
    typeof require("undici").fetch==="function";});
