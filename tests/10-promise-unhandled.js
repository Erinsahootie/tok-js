// Unhandled rejection: queued microtasks still run, then the process
// fails (Node default --unhandled-rejections=throw; exit code compared,
// stderr text is engine-specific and not compared by the harness).
console.log("sync");
Promise.reject(new Error("boom"));
Promise.resolve().then(() => console.log("micro1"));
Promise.resolve().then(() => console.log("micro2"));
console.log("sync-end");
