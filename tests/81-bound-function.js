// Bound functions (Test262 Function.prototype.bind), function
// ownKeys/prototype/arguments/caller shape, class/method/arrow
// construct rules, builtin constructors.
function t(l,f){try{console.log(l+"="+JSON.stringify(f()))}catch(e){console.log(l+"=THROW "+e.name+": "+e.message)}}
function f(a,b,c){return [this&&this.x,a,b,c]}
let g=f.bind({x:1},10);
t("bound call",()=>g(20,30));
t("bound length name",()=>[g.length,g.name]);
t("bound desc",()=>[Object.getOwnPropertyDescriptor(g,"length"),Object.getOwnPropertyDescriptor(g,"name")].map(d=>[d.value,d.writable,d.enumerable,d.configurable]));
t("bound ownkeys",()=>Reflect.ownKeys(g));
t("bound proto",()=>[g.prototype,"prototype" in g,Object.hasOwn(g,"prototype")]);
t("bound of bound",()=>{let h=g.bind({x:2},20);return [h.length,h.name,h(30)]});
t("bound builtin",()=>{let m=Math.max.bind(null,5);return [m.length,m.name,m(9)]});
t("bound arrow",()=>{let a=((x,y)=>x+y).bind(null,1);return [a.length,a.name,a(2)]});
function C(a){this.a=a} C.prototype.hi=function(){return this.a};
let BC=C.bind(null,7);
t("bound construct",()=>{let o=new BC();return [o.a,o.hi(),o instanceof C,o instanceof BC,Object.getPrototypeOf(o)===C.prototype]});
t("bound construct extra",()=>new BC(99).a);
t("bound instanceof",()=>[new C(1) instanceof BC,{} instanceof BC]);
t("Reflect construct bound",()=>Reflect.construct(BC,[]).a);
t("Reflect construct bound newTarget",()=>{function D(){} D.prototype={mark:1};let o=Reflect.construct(BC,[],D);return [o.a,o.mark]});
t("bind noncallable",()=>Function.prototype.bind.call({}));
t("bound hasInstance custom",()=>{function D(){} Object.defineProperty(D,Symbol.hasInstance,{value:()=>true});return {} instanceof D.bind(null)});
t("bound length redefined",()=>{function h(a,b){} Object.defineProperty(h,"length",{value:5});return h.bind(null,1,2).length});
t("bound length nonnum float neg",()=>{function h(){} Object.defineProperty(h,"length",{value:"x"});let a=h.bind(null).length;Object.defineProperty(h,"length",{value:2.7});let b=h.bind(null).length;Object.defineProperty(h,"length",{value:-3});return [a,b,h.bind(null).length]});
t("bound name nonstr",()=>{function h(){} Object.defineProperty(h,"name",{value:42});return h.bind(null).name});
t("bound name getter throws",()=>{function h(){} Object.defineProperty(h,"name",{get(){throw new Error("boom")}});return h.bind(null)});
t("delete bound length",()=>{let h=(function q(a){}).bind(null);return [delete h.length,h.length,Reflect.ownKeys(h)]});
t("new bound Array",()=>{let a=new (Array.bind(null,3))();return [Array.isArray(a),a.length]});
t("new bound builtin nonctor",()=>{try{new (Math.max.bind(null,1))()}catch(e){return e.name}});
t("new builtin nonctor",()=>{try{new Math.max()}catch(e){return e.name}});
t("new parseInt",()=>{try{new parseInt("1")}catch(e){return e.name}});
t("class call",()=>{class K{} return K()});
t("bound class new/call",()=>{class K{constructor(a){this.a=a}} let B=K.bind(null,5);let o=new B();let err="";try{B()}catch(e){err=e.message}return [o.a,err]});
t("method/arrow/gen/async new",()=>[({m(){}}.m),()=>{},function* gg(){},async function aa(){}].map(fn=>{try{new fn();return "ok"}catch(e){return e.name}}));
t("ownkeys arr",()=>[Reflect.ownKeys([1,2]),(()=>{let a=[1];a.x=2;return Reflect.ownKeys(a)})()]);
t("ownkeys rx",()=>Reflect.ownKeys(/a/g));
t("ownkeys fn kinds",()=>[function q(){},function q2(){"use strict"},({m(){}}.m),function* gg(){},async function aa(){},async function* ag(){},class K{},()=>{}].map(fn=>Reflect.ownKeys(fn)));
t("getOwnNames fn",()=>Object.getOwnPropertyNames(function q(){}));
t("getOwnDescs fn",()=>Object.keys(Object.getOwnPropertyDescriptors(function q(){})));
t("fn arguments caller desc",()=>[Object.getOwnPropertyDescriptor(function q(){},"arguments"),Object.getOwnPropertyDescriptor(function q(){},"caller")].map(d=>[d.value,d.writable,d.enumerable,d.configurable]));
t("fn arguments caller inactive",()=>{function q(){} return [q.arguments,q.caller]});
t("strict fn arguments own",()=>Object.hasOwn(function q(){"use strict"},"arguments"));
t("method arguments own",()=>Object.hasOwn({m(){}}.m,"arguments"));
t("desc prototype kinds",()=>[()=>{},(function(){}).bind(null),({m(){}}.m),async function aa(){}].map(fn=>Object.getOwnPropertyDescriptor(fn,"prototype")));
t("desc prototype gen class",()=>[function* gg(){},class K{}].map(fn=>{let d=Object.getOwnPropertyDescriptor(fn,"prototype");return [d.writable,d.enumerable,d.configurable]}));
t("delete fn length name",()=>{function q(a,b){}return [delete q.length,q.length,delete q.name,q.name,Reflect.ownKeys(q)]});
t("redefine fn length twice",()=>{function q(){} Object.defineProperty(q,"length",{value:2.7});let a=q.length;Object.defineProperty(q,"length",{value:-3});return [a,q.length,Object.getOwnPropertyDescriptor(q,"length").configurable]});
t("promise resolve name length",()=>{let r,j;new Promise((res,rej)=>{r=res;j=rej});return [r.name,r.length,j.name,j.length]});
t("derived class still works",()=>{class A{constructor(a){this.a=a}} class B extends A{constructor(){super(3)}} return new B().a});
t("class method strict this",()=>{class K{m(){return this}} return new K().m() instanceof K});
