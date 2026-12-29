const j=x=>console.log(JSON.stringify(x));

const b=Buffer.from([1,2,3,4,5,6,7,8]);
j([b.readUint8(0),b.readUint16LE(0),b.readUint16BE(0),b.readUint32LE(0),b.readUintLE(0,3),b.readUintBE(0,3)]);
j([b.readBigUint64LE(0).toString(),b.readBigUint64BE(0).toString()]);
const c=Buffer.alloc(8); c.writeUint16LE(0x1234,0); c.writeUint32BE(0xdeadbeef,2); j(c.toString("hex"));
const d=Buffer.alloc(8); d.writeBigUint64LE(255n,0); j(d.toString("hex")); d.writeUint8(9,0); j(d[0]);
