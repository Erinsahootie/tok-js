// Module top-level await on a timer (event loop keeps module alive)
console.log("module start");
const value = await new Promise((resolve) =>
  setTimeout(() => resolve(42), 5));
console.log("module awaited", value);
const text = await new Blob(["module blob"]).text();
console.log(text);
