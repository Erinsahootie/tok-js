const j=x=>console.log(JSON.stringify(x));

const mods=require("module").builtinModules;
j(["_http_agent","_stream_readable","_tls_wrap","inspector/promises",
   "node:test","node:test/reporters","node:sea","node:sqlite"]
  .map(m=>mods.includes(m)));
j(typeof require("_stream_readable").Readable);
j(Object.keys(require("node:test/reporters")).sort());
j(require("node:sea").isSea());
j(typeof require("inspector/promises").Session);
