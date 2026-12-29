const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("headers",typeof Headers.prototype.toJSON==="function",()=>{
  const h=new Headers([["a","1"],["set-cookie","x=1"],["set-cookie","y=2"]]);
  return h.count>=1&&h.getAll("set-cookie").length===2&&h.toJSON().a==="1";});
feat("usp",typeof URLSearchParams.prototype.toJSON==="function",()=>{
  const u=new URLSearchParams("a=1&b=2"); return u.length===2&&u.toJSON().b==="2";});
feat("formdata",typeof FormData.prototype.toJSON==="function",()=>{
  const f=new FormData(); f.append("a","1");
  return f.length===1&&f.toJSON().a==="1"&&FormData.from({b:"2"}).get("b")==="2";});
