function t(f){try{return String(f())}catch(e){return e.name+": "+e.message}}
// BigInt
console.log(123n, 0n, -5n, typeof 1n, 0xffn, 0b101n, 0o17n, 1_000_000n);
console.log(2n**100n, (2n**100n)+1n, 12345678901234567890n*98765432109876543210n);
console.log(7n/2n, -7n/2n, 7n/-2n, -7n/-2n, 7n%2n, -7n%2n, 7n%-2n, -7n%-2n);
console.log(10n-3n, 10n+3n, 10n*3n, 2n**10n, (-2n)**3n, 1n**999999n, (-1n)**999999n);
console.log(0xfn & 0x3n, 0xfn | 0x30n, 0xfn ^ 0xffn, ~0n, ~5n, 1n<<70n, 256n>>4n, -256n>>4n, -1n>>1n, 8n>>-1n, 1n<<-1n);
console.log(1n<2n, 2n<=2n, 3n>2n, 1n===1n, 1n===1, 1n==1, 1n=="1", 0n==false, 1n==true, 1n<2, 2n>1.5, 1n<"2", 1n<"x", 9007199254740993n>9007199254740992);
console.log(t(()=>1n+1), t(()=>1+1n), t(()=>1n/0n), t(()=>1n%0n), t(()=>2n**-1n), t(()=>+1n), t(()=>1n>>>1n), t(()=>JSON.stringify(1n)), t(()=>JSON.stringify({a:1n})));
console.log(BigInt(42), BigInt("42"), BigInt(" 0x1f "), BigInt(""), BigInt(true), BigInt(false), t(()=>BigInt(1.5)), t(()=>BigInt("x")), t(()=>BigInt(null)), t(()=>new BigInt(1)), t(()=>BigInt("-0x10")));
console.log((255n).toString(16), (255n).toString(2), (-255n).toString(16), t(()=>(1n).toString(1)), t(()=>(1n).toString(37)));
console.log(Number(10n), String(10n), Boolean(0n), Boolean(1n), `${10n}`, ""+10n, Object.prototype.toString.call(1n), Object(1n).valueOf(), Object.getPrototypeOf(1n)===BigInt.prototype);
console.log(BigInt.asIntN(8,255n), BigInt.asIntN(8,128n), BigInt.asUintN(8,-1n), BigInt.asUintN(64,-1n), t(()=>BigInt.asIntN(8,255)));
let bi=5n; bi++; ++bi; bi--; console.log(bi);
let bo={v:5n}; bo.v++; console.log(bo.v);
let bc=10n; bc+=5n; bc*=2n; bc>>=1n; bc&=0xfn; console.log(bc);
console.log([3n,1n,2n].sort(), new Map([[1n,"a"]]).get(1n), new Set([1n,1n]).size, [1n].includes(1n), [1n].indexOf(1n));
console.log({[1n]:"x"}["1"], !0n, !1n);
// bitwise numbers
console.log(5&3, 5|3, 5^3, ~5, 1<<10, -8>>2, -8>>>2, 255>>>0, 1<<31, 1<<32);
let bw=6; bw&=3; bw|=8; bw<<=2; bw>>>=1; console.log(bw);
let pw=2; pw**=10; console.log(pw);
// Proxy basics
let log=[];
let target={a:1,b:2};
let p=new Proxy(target,{
  get(t,k,r){log.push("get "+String(k)); return Reflect.get(t,k,r)},
  set(t,k,v,r){log.push("set "+String(k)); return Reflect.set(t,k,v,r)},
  has(t,k){log.push("has "+String(k)); return Reflect.has(t,k)},
  deleteProperty(t,k){log.push("del "+String(k)); return Reflect.deleteProperty(t,k)},
});
console.log(p.a, "a" in p, p.c=3, target.c, delete p.b, "b" in target, log.join("|"));
let virt=new Proxy({},{get(t,k){return k==="answer"?42:undefined},has(t,k){return k==="answer"},ownKeys(){return["answer"]},getOwnPropertyDescriptor(t,k){return{value:42,enumerable:true,configurable:true}}});
console.log(virt.answer, "answer" in virt, Object.keys(virt), JSON.stringify(virt), {...virt});
let ro=new Proxy({x:1},{set(){return false}});
console.log(Reflect.set(ro,"x",2), ro.x);
let fnp=new Proxy(function foo(a,b){return a+b},{apply(t,thisArg,args){return Reflect.apply(t,thisArg,args)*10},construct(t,args,nt){return {sum:args[0]+args[1]}}});
console.log(typeof fnp, fnp(1,2), new fnp(3,4).sum, fnp.name, fnp.length);
class C{constructor(x){this.x=x}}
let CP=new Proxy(C,{});
let inst=new CP(7);
console.log(inst.x, inst instanceof C, inst instanceof CP);
let arrp=new Proxy([3,1,2],{});
console.log(Array.isArray(arrp), arrp.length, arrp[0], [...arrp], arrp.map(x=>x*2), arrp.join("-"), arrp.push(4), arrp.length, arrp.pop(), arrp.sort(), arrp.slice(1), arrp.includes(2), arrp.indexOf(3));
console.log(arrp.toString(), String(arrp), JSON.stringify(arrp), Object.keys(arrp), Object.getOwnPropertyNames(arrp));
let lenp=new Proxy([1,2,9],{get(t,k,r){if(k==="length")return 2; return Reflect.get(t,k,r)}});
console.log(lenp.length, lenp.map(x=>x*2), lenp.join("-"), JSON.stringify(lenp));
let rev=Proxy.revocable({a:1},{});
console.log(rev.proxy.a);
rev.revoke(); rev.revoke();
console.log(t(()=>rev.proxy.a), t(()=>Object.keys(rev.proxy)), t(()=>Array.isArray(rev.proxy)));
let revf=Proxy.revocable(function(){return 1},{});
revf.revoke();
console.log(typeof revf.proxy, t(()=>revf.proxy()), t(()=>new revf.proxy()));
console.log(t(()=>Proxy({},{})), t(()=>new Proxy(1,{})), t(()=>new Proxy({},1)), typeof Proxy, Proxy.prototype);
let frozen=Object.freeze({a:1});
let fp=new Proxy(frozen,{get(){return 2}});
console.log(t(()=>fp.a));
let hp=new Proxy(frozen,{has(){return false}});
console.log(t(()=>"a" in hp));
let dp=new Proxy(frozen,{deleteProperty(){return true}});
console.log(t(()=>delete dp.a));
let okp=new Proxy(frozen,{ownKeys(){return[]}});
console.log(t(()=>Object.keys(okp)));
let dup=new Proxy({},{ownKeys(){return["a","a"]}});
console.log(t(()=>Reflect.ownKeys(dup)));
let numk=new Proxy({},{ownKeys(){return[1]}});
console.log(t(()=>Reflect.ownKeys(numk)));
let bad=new Proxy({},{get:5});
console.log(t(()=>bad.x));
let child=Object.create(new Proxy({greet(){return "hi "+this.name}},{get(t,k,r){return Reflect.get(t,k,r)}}));
child.name="erin";
console.log(child.greet());
let protoTrap=new Proxy({},{getPrototypeOf(){return Array.prototype}});
console.log(Object.getPrototypeOf(protoTrap)===Array.prototype, Reflect.getPrototypeOf(protoTrap)===Array.prototype);
let extp=new Proxy({a:1},{isExtensible(t){return Reflect.isExtensible(t)},preventExtensions(t){return Reflect.preventExtensions(t)}});
console.log(Object.isExtensible(extp), Object.preventExtensions(extp)===extp, Object.isExtensible(extp));
let frz=new Proxy({a:1},{});
Object.freeze(frz);
console.log(Object.isFrozen(frz), Reflect.set(frz,"a",2), frz.a);
console.log(Reflect.get({x:5},"x"), Reflect.set({},"x",1), Reflect.has({x:1},"x"), Reflect.deleteProperty({x:1},"x"), Reflect.ownKeys({a:1,b:2}), Reflect.apply(Math.max,null,[1,9,3]), Reflect.construct(C,[5]).x);
console.log(Reflect.getOwnPropertyDescriptor({a:1},"a"), Reflect.defineProperty({},"a",{value:1}), Reflect.isExtensible({}), Reflect.preventExtensions({}));
console.log(Object.prototype.toString.call(new Proxy([],{})), Object.prototype.toString.call(new Proxy(function(){},{})), Object.prototype.toString.call(new Proxy(new Map,{})));
console.log(new Proxy({a:1},{}), new Proxy([1,2],{}));
let sym=Symbol("s");
let symp=new Proxy({[sym]:9,a:1},{});
console.log(symp[sym], Reflect.ownKeys(symp).length, Object.getOwnPropertySymbols(symp).length);
let descp=new Proxy({a:1},{getOwnPropertyDescriptor(t,k){return{value:9,configurable:true,enumerable:true,writable:true}}});
console.log(Object.getOwnPropertyDescriptor(descp,"a"));
let defp=new Proxy({},{defineProperty(){return false}});
console.log(t(()=>Object.defineProperty(defp,"x",{value:1})), Reflect.defineProperty(defp,"x",{value:1}));
let assignDst={};
Object.assign(assignDst,new Proxy({a:1},{get(t,k){return t[k]*2}}));
console.log(assignDst);
let forin=[]; for(let k in new Proxy({a:1,b:2},{})) forin.push(k);
console.log(forin);
let {a:restA,...rest}=new Proxy({a:1,b:2,c:3},{});
console.log(restA,rest);
console.log(Array.prototype.map.call(new Proxy([1,2],{}),x=>x+1));
console.log([].push.call(new Proxy([],{}),5));
function sum3(a,b,c){return a+b+c}
console.log(sum3.apply(null,new Proxy([1,2,3],{})), sum3(...new Proxy([1,2,3],{})));
let bound=fnp.bind(null,5);
console.log(bound(5));
let mapp=new Proxy(new Map([[1,2]]),{});
console.log(t(()=>mapp.get(1)), Object.prototype.toString.call(mapp));
console.log(new WeakMap().set(new Proxy({},{}),1) instanceof WeakMap);
// hot loops (JIT/OSR must not bypass traps or miscompile BigInt)
let hotP=new Proxy({a:1},{get(t,k){return t[k]+1}});
let hotS=0; for(let i=0;i<100000;i++) hotS+=hotP.a;
console.log(hotS);
let hotA=new Proxy([1,2,3],{});
let hotS2=0; for(let i=0;i<100000;i++) hotS2+=hotA[i%3]+hotA.length;
console.log(hotS2);
let hotB=0n; for(let i=0;i<10000;i++) hotB+=BigInt(i);
console.log(hotB);
console.log(t(()=>{class A extends Proxy {}}));
class Base2 {}
class Sub2 extends new Proxy(Base2,{}) {}
console.log(new Sub2() instanceof Base2, new Sub2() instanceof Sub2);
let nestedP=new Proxy(new Proxy({a:5},{}),{get(t,k){return t[k]*2}});
console.log(nestedP.a);
