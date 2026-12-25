// Test262 Date.prototype[Symbol.toPrimitive]
var f=Date.prototype[Symbol.toPrimitive];
var x=Object.getOwnPropertyDescriptor(Date.prototype,Symbol.toPrimitive);
console.log(x.writable,x.enumerable,x.configurable,f.name,f.length);
var dt=new Date(0);
console.log(f.call(dt,"number"), f.call(dt,"string")===dt.toString(),
  f.call(dt,"default")===dt.toString());
console.log(+dt, ""+dt===dt.toString(), dt+1===(dt.toString()+1));
for (var h of ["x",undefined,123,null,{}]) {
  try { f.call(dt,h); } catch(e){ console.log(e.name,e.message); }
}
for (var t of [5,null,undefined,"s",true]) {
  try { f.call(t,"number"); } catch(e){ console.log(e.name,e.message); }
}
console.log(f.call({},"number"));
console.log(f.call({valueOf:function(){return 42;}},"number"));
console.log(f.call({toString:function(){return "x";},
  valueOf:function(){return 42;}},"default"));
console.log(f.call({toString:function(){return "x";},
  valueOf:function(){return 42;}},"number"));
try { f.call({valueOf:function(){return {};},
  toString:function(){return {};}}, "number"); }
catch(e){ console.log(e.name,e.message); }
