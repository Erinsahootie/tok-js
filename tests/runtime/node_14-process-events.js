// beforeExit/exit/uncaughtException/unhandledRejection
process.on("beforeExit", (code) => {
  console.log("beforeExit", code);
});
process.on("exit", (code) => {
  console.log("exit", code);
});
process.on("uncaughtException", (err) => {
  console.log("uncaught", err.message);
});
process.on("unhandledRejection", (reason) => {
  console.log("unhandledRejection", reason.message);
});
setTimeout(() => { throw new Error("task-boom"); }, 0);
Promise.reject(new Error("reject-boom"));
console.log("sync");
