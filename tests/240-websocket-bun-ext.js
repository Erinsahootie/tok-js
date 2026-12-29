const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("ws",typeof WebSocket!=="undefined"&&"pause" in WebSocket.prototype,()=>{
  const ws=new WebSocket("ws://127.0.0.1:1/");
  const ok=ws.isPaused===false&&typeof ws.URL==="string";
  ws.pause(); const p=ws.isPaused===true; ws.resume(); ws.terminate();
  return ok&&p&&ws.isPaused===false;});
