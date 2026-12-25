// JSON.rawJSON / isRawJSON
for (const s of ['123','-0','1.50','1e999','"a\\nb"','true','false','null']) {
  const r = JSON.rawJSON(s);
  console.log(JSON.stringify(s), JSON.stringify(r), r.rawJSON, Object.isFrozen(r),
    Object.getPrototypeOf(r), JSON.isRawJSON(r),
    JSON.stringify(Object.getOwnPropertyDescriptor(r, 'rawJSON')));
}
for (const s of [' 1','1 ','','[1]','{"a":1}','+1','.5',"'a'",'1\t','\t1']) {
  try { JSON.rawJSON(s); console.log(JSON.stringify(s), "no throw"); }
  catch (e) { console.log(JSON.stringify(s), e.name, e.message); }
}
console.log(JSON.rawJSON(123).rawJSON, JSON.rawJSON(null).rawJSON, JSON.rawJSON(true).rawJSON);
console.log(JSON.rawJSON.length, JSON.isRawJSON.length,
  JSON.isRawJSON(null), JSON.isRawJSON({rawJSON:"1"}), JSON.isRawJSON("1"));
const r = JSON.rawJSON('1.50');
console.log(JSON.stringify([r], null, 2));
console.log(JSON.stringify({a:1}, (k,v) => k === "a" ? r : v));
console.log(JSON.stringify({a:r}, (k,v) => k === "a" ? 2 : v));
console.log(JSON.stringify(r, (k,v) => 2));
console.log(JSON.stringify({a:r}, null, 2));
