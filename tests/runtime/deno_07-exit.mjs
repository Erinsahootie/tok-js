// Deno.exit code (differential vs Deno: stdout + exit code)
console.log("before-exit");
Deno.exit(3);
console.log("after-exit");
