const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("chunks",typeof Iterator.from([1]).chunks==="function",()=>{
  return JSON.stringify([...Iterator.from([1,2,3,4,5]).chunks(2)])==="[[1,2],[3,4],[5]]";});
feat("windows",typeof Iterator.from([1]).windows==="function",()=>{
  return JSON.stringify([...Iterator.from([1,2,3]).windows(2)])==="[[1,2],[2,3]]";});
feat("includes-join",typeof Iterator.from([1]).includes==="function",()=>{
  return Iterator.from([1,2]).includes(2)&&Iterator.from([1,2]).join("-")==="1-2";});
feat("concat-zip",typeof Iterator.concat==="function",()=>{
  return JSON.stringify([...Iterator.concat([1],[2,3])])==="[1,2,3]"&&
    JSON.stringify([...Iterator.zip([[1,2],[3,4]])])==="[[1,3],[2,4]]"&&
    JSON.stringify([...Iterator.zipKeyed({a:[1],b:[2]})])==='[{"a":1,"b":2}]';});
