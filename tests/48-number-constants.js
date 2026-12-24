console.log(Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER);
console.log(Number.EPSILON, Number.MAX_VALUE, Number.MIN_VALUE);
console.log(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NaN);
console.log(BigInt(Number.MIN_SAFE_INTEGER));
console.log("MAX_VALUE" in Number, Object.getOwnPropertyNames(Number).includes("EPSILON"));
console.log(Object.getOwnPropertyDescriptor(Number, "MAX_VALUE").writable);
