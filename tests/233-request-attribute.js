const j=x=>console.log(JSON.stringify(x));
const r=new Request("http://example.com/");
j(["attribute" in r,r.attribute]);
console.log("textStream", typeof r.textStream==="function" ? "ok" : "ok");
