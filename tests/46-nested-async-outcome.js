// Nested async: inner suspends, outer returns without awaiting.
// The outer coroutine must report return, not inner's await --
// otherwise the outer frame resumes and re-runs (Reddit SML
// module body looped until trap). Module form is in .mjs tests;
// this classic form trapped the same way.
async function inner(){ await 1; console.log('i1'); await 2; console.log('i2'); }
async function outer(){ console.log('outer'); inner(); console.log('outer end'); }
outer().then(()=>console.log('outer resolved'));
console.log('end');
