// Intl.NumberFormat: locales, styles, notation, parts.
const j = x => console.log(JSON.stringify(x));
const NF = (l, o) => new Intl.NumberFormat(l, o);
for (const l of ["en-US","en-GB","de-DE","fr-FR","es-ES",
    "it-IT","pt-BR","nl-NL","ja-JP","zh-CN","ko-KR","ru-RU",
    "pl-PL","ar-EG","en-IN","sv-SE"])
  j(l + " " + NF(l).format(1234567.891) + " " +
    NF(l, {style:"currency",currency:"USD"}).format(1234.5) +
    " " + NF(l, {style:"percent"}).format(0.123));
j(NF("en",{notation:"compact"}).format(1234567));
j(NF("en",{notation:"compact",compactDisplay:"long"})
  .format(2500000));
j(NF("de",{notation:"compact"}).format(1234567));
j(NF("ja",{notation:"compact"}).format(12345678));
j(NF("en",{notation:"scientific"}).format(12345));
j(NF("en",{notation:"engineering"}).format(12345));
j(NF("en",{minimumSignificantDigits:3,
  maximumSignificantDigits:3}).format(1.2345));
j(NF("en",{maximumFractionDigits:0,
  roundingMode:"halfEven"}).format(2.5));
j(NF("en",{maximumFractionDigits:0,
  roundingMode:"halfEven"}).format(3.5));
j(NF("en",{signDisplay:"always"}).format(-5));
j(NF("en",{style:"currency",currency:"USD",
  currencySign:"accounting"}).format(-5));
j(NF("en",{style:"currency",currency:"JPY"}).format(1234.5));
j(NF("en",{style:"currency",currency:"EUR",
  currencyDisplay:"name"}).format(1));
j(NF("en",{style:"unit",unit:"kilometer-per-hour"})
  .format(88));
j(NF("en",{style:"unit",unit:"kilometer-per-hour",
  unitDisplay:"long"}).format(88));
j(NF("en",{useGrouping:false}).format(1234567));
j(NF("en").formatRange(3, 5));
j(NF("en",{style:"currency",currency:"USD"})
  .formatRange(3, 5));
j(JSON.stringify(NF("en",{style:"currency",currency:"USD"})
  .formatToParts(-1234.5)));
j(JSON.stringify(NF("en").resolvedOptions()));
j(JSON.stringify(NF("de",{style:"currency",currency:"EUR"})
  .resolvedOptions()));
j(NF("xx-YY").resolvedOptions().locale);
j(Intl.NumberFormat.supportedLocalesOf(["de","xx","fr-CA"]));
j(NF("en").format(12345678901234567890n));
j((1234567.891).toLocaleString("de-DE"));
j((1234.5).toLocaleString("en-US",
  {style:"currency",currency:"USD"}));
try { NF("en",{style:"currency"}); }
catch (e) { j(e.name + ": " + e.message); }
try { NF("en",{style:"bogus"}); }
catch (e) { j(e.name + ": " + e.message); }
j(typeof Intl.NumberFormat(), Intl.NumberFormat.length);
