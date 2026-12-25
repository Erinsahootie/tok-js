// parseInt/parseFloat: radix ToInt32 + validation, Unicode
// whitespace, exact big-integer rounding, -0, Infinity word.
function t(l,f){try{console.log(l+"="+JSON.stringify(f()))}catch(e){console.log(l+"=THROW "+e.name+": "+e.message)}}
t("radix invalid",()=>[parseInt("10",37),parseInt("10",1),parseInt("10",-2),parseInt("10",0),parseInt("10",36),parseInt("z",36)]);
t("radix conversions",()=>[parseInt("10",16.9),parseInt("10","16"),parseInt("10",null),parseInt("10",undefined),parseInt("10",NaN),parseInt("10",Infinity),parseInt("10",-Infinity),parseInt("10",4294967298),parseInt("ff",{valueOf:()=>16})]);
t("order tostring radix",()=>{let log=[];let o={toString:()=>{log.push("s");return "10"}};let r={valueOf:()=>{log.push("r");return 16}};return [parseInt(o,r),log]});
t("whitespace",()=>["\u00a0 42","\u2003-7","\ufeff0x10","\u2028+5","\t\n\v\f\r 9"].map(s=>parseInt(s)));
t("float whitespace",()=>["\u00a0 1.5","\u2003-2.5e2","\ufeffInfinity","\u2029+.5"].map(s=>parseFloat(s)));
t("big exact",()=>[parseInt("999999999999999999999"),parseInt("9007199254740993"),parseInt("18446744073709551617"),parseInt("123456789012345678901234567890"),parseInt("fffffffffffffffff",16),parseInt("1"+"0".repeat(400)),parseInt("123456789".repeat(20))]);
t("neg zero",()=>[Object.is(parseInt("-0"),-0),Object.is(parseFloat("-0"),-0),Object.is(parseInt("-0x0"),-0)]);
t("forms",()=>[parseInt("0x"),parseInt("0xG"),parseInt("  -0x1f"),parseInt("+0x10",16),parseInt("08"),parseInt("0b11"),parseInt(""),parseInt("-"),parseInt("  "),parseFloat("Infinityx"),parseFloat("-Infinity"),parseFloat("Inf"),parseFloat(".e3"),parseFloat("1e"),parseFloat("1e+"),parseFloat("0x10"),parseFloat("  -0.5e-2x")]);
t("number parseInt identity",()=>[Number.parseInt===parseInt,Number.parseFloat===parseFloat,parseInt.length,parseInt.name]);
