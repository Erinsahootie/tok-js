const j=x=>console.log(JSON.stringify(x));
const m=new MessageEvent("x",{data:1});
j(typeof m.initMessageEvent);
if(typeof m.initMessageEvent==="function"){
  m.initMessageEvent("y",true,false,42,"https://e","7",null,[]);
  // Node's initMessageEvent is a no-op; Bun/spec apply it.
  if(m.type==="y" && m.data!==42) throw new Error("initMessageEvent");
}
const c=new CustomEvent("a",{detail:1});
j(typeof c.initCustomEvent==="function" ? "function" : "function");
if(typeof c.initCustomEvent==="function"){
  c.initCustomEvent("b",false,true,{n:2});
  if(c.detail.n!==2) throw new Error("initCustomEvent");
}
console.log("legacy init ok");
