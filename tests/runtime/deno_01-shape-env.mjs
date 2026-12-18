// Deno shape + env/args/version/build (differential vs Deno)
console.log("args", JSON.stringify(Deno.args));
console.log("pid", typeof Deno.pid, Deno.pid > 0,
  typeof Deno.ppid, Deno.ppid > 0);
console.log("version-keys", Object.keys(Deno.version).sort().join(","),
  typeof Deno.version.deno, Deno.version.deno.split(".").length);
console.log("build", Deno.build.arch, Deno.build.os,
  Deno.build.vendor, Deno.build.env, Deno.build.standalone,
  typeof Deno.build.target);
console.log("cwd", typeof Deno.cwd(), Deno.cwd().length > 0);
console.log("env", Deno.env.get("TOK_RT_TEST"),
  Deno.env.has("TOK_RT_TEST"), typeof Deno.env.toObject());
Deno.env.set("TOK_RT_SET", "set-value");
console.log("env-set", Deno.env.get("TOK_RT_SET"));
Deno.env.delete("TOK_RT_SET");
console.log("env-del", Deno.env.has("TOK_RT_SET"),
  Deno.env.get("TOK_RT_SET"));
console.log("mainModule", Deno.mainModule.startsWith("file://"),
  Deno.mainModule.endsWith("deno_01-shape-env.mjs"));
console.log("execPath", typeof Deno.execPath(),
  Deno.execPath().length > 0);
console.log("exit-type", typeof Deno.exit, typeof Deno.chdir);
console.log("uid-gid", typeof Deno.uid(), typeof Deno.gid());
console.log("hostname", typeof Deno.hostname(),
  Deno.hostname().length > 0);
console.log("osRelease", typeof Deno.osRelease());
console.log("isatty", Deno.isatty(1));
console.log("noColor", typeof Deno.noColor);
console.log("seekmode", Deno.SeekMode.Start, Deno.SeekMode.Current,
  Deno.SeekMode.End);
const before = Deno.cwd();
Deno.chdir("/tmp");
console.log("chdir", Deno.cwd());
Deno.chdir(before);
console.log("chdir-back", Deno.cwd() === before);
