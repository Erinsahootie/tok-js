// arguments object: kind, callee, iterator, mapped sloppy
// aliasing, strict/default/destructured unmapped, generic
// Array.prototype methods over array-likes.
function t(l,f){try{console.log(l+"="+JSON.stringify(f()))}catch(e){console.log(l+"=THROW "+e.name+": "+e.message)}}
function argsFn(a,b){return arguments}
let ar=argsFn(1,2);
t("isArray tag proto",()=>[Array.isArray(ar),Object.prototype.toString.call(ar),Object.getPrototypeOf(ar)===Object.prototype,ar.length]);
t("ownkeys",()=>Reflect.ownKeys(ar).map(String));
t("callee",()=>[ar.callee===argsFn,Object.getOwnPropertyDescriptor(ar,"callee").enumerable]);
t("iterator identity spread",()=>[ar[Symbol.iterator]===Array.prototype.values,[...ar],Array.from(ar)]);
t("length desc",()=>{let d=Object.getOwnPropertyDescriptor(ar,"length");return [d.value,d.writable,d.enumerable,d.configurable]});
t("index desc",()=>{let d=Object.getOwnPropertyDescriptor(ar,"0");return [d.value,d.writable,d.enumerable,d.configurable,typeof d.get]});
t("alias set arguments",()=>{function h(a){arguments[0]=99;return a}return h(1)});
t("alias set param",()=>{function h(a){a=99;return arguments[0]}return h(1)});
t("alias escaped",()=>{function h(a){let ar=arguments;return [ar,()=>a]}let [ar,get]=h(1);ar[0]=42;return [get(),ar[0]]});
t("alias delete unmaps",()=>{function h(a){delete arguments[0];arguments[0]=99;return a}return h(1)});
t("missing param no alias",()=>{function h(a,b){arguments[1]=99;return b}return h(1)});
t("extra arg",()=>{function h(a){return [arguments.length,arguments[1]]}return h(1,2)});
t("strict no alias",()=>{function h(a){"use strict";arguments[0]=99;return a}return h(1)});
t("strict callee throw",()=>{function h(){"use strict";return arguments.callee}return h()});
t("strict ownkeys",()=>{function h(a){"use strict";return Reflect.ownKeys(arguments).map(String)}return h(1)});
t("default param no alias",()=>{function h(a=1){arguments[0]=99;return a}return h(5)});
t("destructured no alias",()=>{function h({a}){arguments[0]=99;return a}return h({a:5})});
t("rest arguments",()=>{function h(a,...r){return [arguments.length,r]}return h(1,2,3)});
t("arrow outer",()=>{function h(){let a=()=>arguments[0];return a()}return h(42)});
t("values entries assign",()=>[Object.values(ar),Object.entries(ar),Object.assign({},ar)]);
t("json",()=>JSON.stringify(ar));
t("keys forin",()=>{let ks=[];for(let k in ar)ks.push(k);return ks});
t("defineProperty index unmaps",()=>{function h(a){Object.defineProperty(arguments,"0",{value:7});a=9;return arguments[0]}return h(1)});
t("freeze arguments",()=>{function h(a){Object.freeze(arguments);arguments[0]=99;return [a,arguments[0]]}return h(1)});
t("length writable",()=>{let a=argsFn(1,2);a.length=0;return [a.length,a[0],[...a]]});
t("inspect",()=>{console.log(argsFn(1,"x"));return "done"});
t("slice call arguments",()=>{function h(){return [].slice.call(arguments)}return h(1,2)});
t("array methods generic",()=>{function h(){return [Array.prototype.map.call(arguments,x=>x*2),Array.prototype.join.call(arguments,"-"),Array.prototype.indexOf.call(arguments,2)]}return h(1,2)});
t("seal keeps alias",()=>{function h(a){Object.seal(arguments);arguments[0]=99;return a}return h(1)});
