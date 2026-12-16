let keep=[];
for(let i=0;i<500000;i++){ let o={x:i,y:i*2,z:"s"+(i%100)}; if(i%50000===0) keep.push(o); }
console.log(keep.length, keep[4].x);
