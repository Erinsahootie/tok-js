const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

(async()=>{
feat("shape",typeof ReadableStream.prototype.text==="function",()=>true);
if(typeof ReadableStream.prototype.text==="function"){
  const s=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"a":1}'));c.close();}});
  const v=await s.json(); if(v.a!==1) throw new Error("json");
  const s2=new ReadableStream({start(c){c.enqueue("hi");c.close();}});
  if(await s2.text()!=="hi") throw new Error("text");
}
console.log("readers ok");
})();
