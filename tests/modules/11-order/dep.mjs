console.log("dep sync");
Promise.resolve().then(() => console.log("dep microtask"));
export const d = 1;
