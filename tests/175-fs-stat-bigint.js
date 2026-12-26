// Round 175 (Node fs): statSync/lstatSync/fstatSync with
// {bigint:true} return BigInt numeric fields, Date objects
// and working kind methods.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const file = path.join(os.tmpdir(), "tok-js-stat-bigint.txt");
fs.writeFileSync(file, "hello");
try {
  const st = fs.statSync(file, { bigint: true });
  console.log(typeof st.size, st.size, typeof st.ino,
    typeof st.mtimeMs, st.mtime instanceof Date, st.isFile());
  const lst = fs.lstatSync(file, { bigint: true });
  console.log(typeof lst.size, lst.isFile());
  const fd = fs.openSync(file, "r");
  const fst = fs.fstatSync(fd, { bigint: true });
  console.log(typeof fst.size, fst.size);
  fs.closeSync(fd);
  const plain = fs.statSync(file);
  console.log(typeof plain.size, plain.size);
} finally {
  fs.unlinkSync(file);
}
