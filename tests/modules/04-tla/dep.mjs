console.log("dep start");
export let ready = "not yet";
await Promise.resolve();
ready = "ready";
console.log("dep after await");
