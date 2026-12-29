const j=x=>console.log(JSON.stringify(x));

j(["readable" in TextEncoderStream.prototype,"writable" in TextEncoderStream.prototype,
   "readable" in TextDecoderStream.prototype,"writable" in TextDecoderStream.prototype]);
const enc=new TextEncoderStream();
j([!!enc.readable,!!enc.writable,enc.encoding]);
(async()=>{ const dec=new TextDecoderStream();
  const p=new Response(enc.readable.pipeThrough(dec)).text();
  const w=enc.writable.getWriter(); await w.write("hi"); await w.close();
  j(await p); })();
