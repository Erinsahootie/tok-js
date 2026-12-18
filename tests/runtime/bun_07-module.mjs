// "bun" module specifier (differential vs Bun)
import { file, write, spawnSync, hash, version } from "bun";
import BunDefault from "bun";
console.log("named", typeof file, typeof write,
  typeof spawnSync, typeof hash, typeof version);
console.log("default-is-global", BunDefault === Bun);
console.log("hash-via-module", hash("hello").toString());
