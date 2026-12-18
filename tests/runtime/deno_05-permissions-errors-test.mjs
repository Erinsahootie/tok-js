// Deno.permissions / errors / test registration (vs Deno -A)
for (const name of ["read", "write", "net", "env", "run", "ffi",
                    "sys", "import"]) {
  const status = await Deno.permissions.query({ name });
  console.log("perm-" + name, status.state,
    status instanceof Deno.PermissionStatus);
}
console.log("perm-request",
  (await Deno.permissions.request({ name: "read" })).state);
console.log("perm-path",
  (await Deno.permissions.query({ name: "read", path: "/tmp" }))
    .state);
try {
  await Deno.permissions.query({ name: "bogus" });
  console.log("perm-bogus", "no-throw");
} catch (e) {
  console.log("perm-bogus", e.name, e.message);
}
console.log("errors-keys",
  Object.keys(Deno.errors).sort().join(","));
for (const name of ["NotFound", "PermissionDenied",
                    "AlreadyExists", "InvalidData", "TimedOut",
                    "Interrupted", "WouldBlock", "BadResource",
                    "IsADirectory", "NotADirectory"]) {
  const err = new Deno.errors[name]("msg");
  console.log("error-" + name, err.name, err.message,
    err instanceof Error);
}
console.log("test-type", typeof Deno.test);
Deno.test("registered only", () => {
  console.log("TEST BODY RAN");
});
Deno.test({ name: "object form", fn: () => {
  console.log("OBJ TEST RAN");
} });
console.log("after-test-registration", true);
