// Intl.Locale, DisplayNames, getCanonicalLocales,
// supportedValuesOf.
const j = x => console.log(JSON.stringify(x));
j(Intl.getCanonicalLocales("EN-us"));
j(Intl.getCanonicalLocales(["de-de","fr","de-DE"]));
j(new Intl.Locale("zh-Hant-TW-u-ca-chinese").toString());
const loc = new Intl.Locale("en-US-u-nu-arab");
j(loc.language, loc.region, loc.baseName,
  loc.numberingSystem);
j(new Intl.Locale("en").maximize().toString());
j(new Intl.Locale("de").maximize().toString());
j(new Intl.Locale("en-Latn-US").minimize().toString());
j(new Intl.Locale("en-US",{hourCycle:"h23"}).toString());
j(Intl.Locale.length);
j(new Intl.DisplayNames(["en"],{type:"language"}).of("fr"));
j(new Intl.DisplayNames(["en"],{type:"language"})
  .of("en-GB"));
j(new Intl.DisplayNames(["en"],{type:"region"}).of("US"));
j(new Intl.DisplayNames(["de"],{type:"region"}).of("US"));
j(new Intl.DisplayNames(["en"],{type:"currency"}).of("EUR"));
j(new Intl.DisplayNames(["en"],{type:"script"}).of("Cyrl"));
j(new Intl.DisplayNames(["en"],{type:"dateTimeField"})
  .of("month"));
j(new Intl.DisplayNames(["en"],{type:"region",
  fallback:"none"}).of("ZZ"));
j(Intl.supportedValuesOf("unit").length);
j(Intl.supportedValuesOf("collation").join(","));
j(Object.getOwnPropertyNames(Intl).join(","));
try { Intl.getCanonicalLocales("x"); }
catch (e) { j(e.name + ": " + e.message); }
