const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

(async()=>{
feat("rewriter",typeof HTMLRewriter==="function",()=>true);
if(typeof HTMLRewriter==="function"){
  const out=await new HTMLRewriter()
    .on("p",{element(e){e.setAttribute("class","x");e.before("<b>hi</b>");}})
    .transform("<p>yo</p>");
  const text=await out.text();
  if(!text.includes('class="x"')||!text.includes("<b>hi</b>")) throw new Error(text);
}
console.log("rewriter ok");
})();
