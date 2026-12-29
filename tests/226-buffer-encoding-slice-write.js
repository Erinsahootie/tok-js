const j=x=>console.log(JSON.stringify(x));

const b=Buffer.from("hello");
j([b.utf8Slice(1,3),b.hexSlice(),b.base64Slice(),b.latin1Slice(),b.asciiSlice()]);
const c=Buffer.alloc(5); j(c.utf8Write("hi")); j(c.toString());
const d=Buffer.alloc(4); j(d.hexWrite("dead")); j(d.toString("hex"));
const e=Buffer.alloc(6); e.base64Write("aGk="); j(e.toString("utf8",0,2));
