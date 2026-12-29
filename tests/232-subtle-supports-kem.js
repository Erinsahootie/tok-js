const j=x=>console.log(JSON.stringify(x));

j([typeof SubtleCrypto.supports,
   SubtleCrypto.supports("digest","SHA-256"),
   SubtleCrypto.supports("digest","NOPE"),
   SubtleCrypto.supports("nope","SHA-256")]);
j(["encapsulateBits","decapsulateKey","getPublicKey"].map(k=>typeof crypto.subtle[k]));
crypto.subtle.encapsulateBits({name:"X25519"},null).then(
  ()=>j("resolved"),e=>j(e.name));
