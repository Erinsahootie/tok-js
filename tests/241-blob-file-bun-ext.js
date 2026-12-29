const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

(async()=>{
feat("blob",typeof Blob.prototype.json==="function",()=>true);
if(typeof Blob.prototype.json==="function"){
  const b=new Blob(['{"a":2}'],{type:"application/json"});
  if((await b.json()).a!==2) throw new Error("blob json");
  if(await b.exists()!==true) throw new Error("exists");
  const f=new File(["hi"],"x.txt",{type:"text/plain"});
  if(await f.text()!=="hi"||f.name!=="x.txt") throw new Error("file");
}
console.log("blob-file ok");
})();
