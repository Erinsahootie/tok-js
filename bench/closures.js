function counter(){let c=0; return ()=>++c;}
let cs=[]; for(let i=0;i<1000;i++) cs.push(counter());
let s=0; for(let r=0;r<1000;r++){ for(let i=0;i<1000;i++) s+=cs[i](); }
console.log(s);
