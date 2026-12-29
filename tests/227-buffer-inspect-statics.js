const j=x=>console.log(JSON.stringify(x));

const b=Buffer.from("hello");
j([b.inspect(),typeof b.offset,b.parent.byteLength>=5,b.toLocaleString()]);
j(Buffer.copyBytesFrom(new Uint8Array([1,2,3,4]),1,2).toString("hex"));
j(Buffer.of(104,105).toString());
