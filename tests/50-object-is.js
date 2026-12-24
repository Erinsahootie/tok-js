console.log(Object.is(NaN,NaN), Object.is(0,-0), Object.is(-0,-0));
const o={}; console.log(Object.is(o,o), Object.is(o,{}), Object.is("a","a"), Object.is(null,null), Object.is(undefined,undefined), Object.is(1n,1n));
