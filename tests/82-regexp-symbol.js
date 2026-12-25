// RegExp.prototype[@@match/matchAll/replace/search/split] +
// String.prototype symbol delegation + IsRegExp guards.
function t(l,f){try{console.log(l+"="+JSON.stringify(f()))}catch(e){console.log(l+"=THROW "+e.name+": "+e.message)}}
t("types names lengths",()=>[Symbol.match,Symbol.matchAll,Symbol.replace,Symbol.search,Symbol.split].map(s=>{let fn=/a/[s];return [typeof fn,fn.name,fn.length]}));
t("desc",()=>{let d=Object.getOwnPropertyDescriptor(RegExp.prototype,Symbol.match);return [d.writable,d.enumerable,d.configurable]});
t("ownkeys proto has symbols",()=>Reflect.ownKeys(RegExp.prototype).map(String).sort());
t("match direct",()=>/b/[Symbol.match]("abc")[0]);
t("match global",()=>/a/g[Symbol.match]("aaa"));
t("match null",()=>/z/[Symbol.match]("abc"));
t("matchAll global",()=>[.../a/g[Symbol.matchAll]("aaa")].map(m=>m.index));
t("matchAll nonglobal",()=>[.../a/[Symbol.matchAll]("aaa")].map(m=>m.index));
t("replace direct",()=>/a/g[Symbol.replace]("aaa","b"));
t("replace fn",()=>/(\d)/g[Symbol.replace]("a1b2",(m,g)=>"<"+g+">"));
t("search direct",()=>/b/[Symbol.search]("abc"));
t("split direct",()=>/,/[Symbol.split]("a,b,c"));
t("split limit",()=>/,/[Symbol.split]("a,b,c",2));
t("split captures",()=>/(\d)/[Symbol.split]("a1b2c"));
t("string delegation",()=>{let o={};o[Symbol.match]=()=>"M";o[Symbol.replace]=()=>"R";o[Symbol.search]=()=>42;o[Symbol.split]=()=>["S"];o[Symbol.matchAll]=function*(){yield 1};return ["x".match(o),"x".replace(o,"y"),"x".search(o),"x".split(o),[... "x".matchAll(o)]]});
t("delegation args this",()=>{let o={tag:7};o[Symbol.replace]=function(s,r){return [this.tag,s,r]};return "hi".replace(o,"yo")});
t("custom on regexp instance",()=>{let r=/a/;r[Symbol.match]=()=>"custom";return "a".match(r)});
t("replaceAll delegation nonglobal rx custom",()=>{let r=/a/;r[Symbol.replace]=()=>"custom";return "a".replaceAll(r,"b")});
t("startsWith rx",()=>"abc".startsWith(/b/));
t("includes rx",()=>"abc".includes(/b/));
t("endsWith rx-like",()=>{let o={};o[Symbol.match]=true;return "abc".endsWith(o)});
t("indexOf rx converts",()=>"a/b/".indexOf(/b/));
t("symbol null receiver",()=>RegExp.prototype[Symbol.match].call(null,"abc"));
t("symbol primitive receiver",()=>RegExp.prototype[Symbol.search].call(5,"abc"));
t("matchAll string nonglobal throws",()=>[... "aaa".matchAll(/a/)]);
t("lastIndex match global resets",()=>{let r=/a/g;r.lastIndex=2;let m=r[Symbol.match]("aaa");return [m,r.lastIndex]});
t("search preserves lastIndex",()=>{let r=/b/g;r.lastIndex=2;return [r[Symbol.search]("abc"),r.lastIndex]});
