import fake from "fake-pkg";
import path from "node:path";
import { createRequire } from "node:module";
import { esmValue } from "./lib/esm-dep.mjs";
import cjs from "./lib/cjs-for-esm.js";
import { named } from "./lib/cjs-for-esm.js";
const require = createRequire(import.meta.url);
const data = require("./lib/data.json");
export const result = [fake.name, path.basename("/a/b.txt"), esmValue,
  cjs.default, named, data.answer].join("|");
