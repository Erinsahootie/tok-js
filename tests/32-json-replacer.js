// JSON.stringify replacer/whitelist/space + JSON.parse reviver
// (all were ignored before, 2026-12-18).
console.log(JSON.stringify({a:1,b:2},(k,v)=>k==="a"?undefined:v));
console.log(JSON.stringify({a:1,b:[1,2,3]},(k,v)=>typeof v==="number"?v*10:v));
console.log(JSON.stringify({a:undefined,b:1},(k,v)=>v===undefined?"was-undef":v));
try { JSON.stringify({a:1},()=>{throw 7;}); } catch(e) { console.log("caught",e); }
console.log(JSON.stringify({b:1,a:2,c:3},["a","b"]));
console.log(JSON.stringify({a:{x:1,y:2},b:3},["a","x"]));
console.log(JSON.stringify([{a:1,b:2}],["a"]));
console.log(JSON.stringify({a:[1,{b:2}]},null,2));
console.log(JSON.stringify({a:1},null,"--"));
console.log(JSON.stringify({a:1},null,20));
console.log(JSON.stringify({},null,2), JSON.stringify([],null,2));
console.log(JSON.stringify({a:1},null,new Number(3)));
let holderCheck = JSON.stringify({x:{y:5}},function(k,v){ if(k==="y") console.log("holder y", this.x === undefined, this.y); return v; });
console.log(holderCheck);
console.log(JSON.stringify({d:new Date(0)},(k,v)=>k==="d"?"date!":v));
console.log(JSON.parse('{"a":1,"b":[2,3]}',(k,v)=>typeof v==="number"?v+1:v));
console.log(JSON.parse('{"a":1,"b":2}',(k,v)=>k==="b"?undefined:v));
console.log(JSON.parse('[1,2,3]',(k,v)=>k==="1"?undefined:v));
console.log(JSON.parse('{"a":{"b":1}}',function(k,v){ if(k==="b") console.log("rev holder", this.b); return v; }));
try { JSON.parse('{"a":1}',()=>{throw 9;}); } catch(e) { console.log("rev caught",e); }
console.log(JSON.stringify({a:{toJSON(k){return {k:k};}}}));
let circ={a:1}; circ.self=circ;
console.log(JSON.stringify(circ,(k,v)=>k==="self"?undefined:v));
