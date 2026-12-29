// Intl.Collator + PluralRules.
const j = x => console.log(JSON.stringify(x));
j(new Intl.Collator("en",{sensitivity:"base"})
  .compare("a", "á"));
j(new Intl.Collator("en",{numeric:true})
  .compare("a2", "a10"));
j(new Intl.Collator("de").compare("ä", "z"));
j(new Intl.Collator("sv").compare("ä", "z"));
j(new Intl.Collator("da").compare("æ", "z"));
j(new Intl.Collator("es").compare("ñ", "n"));
j("ä".localeCompare("z", "sv"));
j("ä".localeCompare("z", "de"));
j(JSON.stringify(new Intl.Collator("en").resolvedOptions()));
const cmp = new Intl.Collator("en").compare;
j(["banana","Apple","cherry"].sort(cmp).join(","));
for (const l of ["en","de","fr","es","ru","pl","ar","ja"])
  j(l + " " + [0,1,2,3,5,11,21,22,100,1.5]
    .map(n => new Intl.PluralRules(l).select(n)).join(","));
j([1,2,3,4,11,12,13,21,22,23,101]
  .map(n => new Intl.PluralRules("en",{type:"ordinal"})
    .select(n)).join(","));
j(JSON.stringify(new Intl.PluralRules("en")
  .resolvedOptions()));
try { Intl.PluralRules(); }
catch (e) { j(e.name + ": " + e.message); }
