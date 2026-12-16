let s=""; for(let i=0;i<200000;i++){ s+="x"; if(s.length>1000) s=""; }
console.log(s.length);
let parts=[]; for(let i=0;i<50000;i++) parts.push("item"+i);
console.log(parts.join(",").length);
