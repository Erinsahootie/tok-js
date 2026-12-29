const j=x=>console.log(JSON.stringify(x));
const feat=(label,present,fn)=>{ if(present){ const r=fn(); if(r===false) throw new Error(label); } console.log(label,"ok"); };

feat("temporal",typeof Temporal!=="undefined",()=>{
  const i=new Date(0).toTemporalInstant();
  return i.epochMilliseconds===0&&i.toString()==="1970-01-01T00:00:00Z"&&
    Temporal.Instant.fromEpochMilliseconds(1000).epochSeconds===1;});
