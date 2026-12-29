// Intl.ListFormat + RelativeTimeFormat.
const j = x => console.log(JSON.stringify(x));
for (const l of ["en","de","fr","es","ja"])
  j(l + " " + new Intl.ListFormat(l).format(["a","b","c"]) +
    " / " + new Intl.ListFormat(l,{type:"disjunction"})
      .format(["a","b"]));
j(new Intl.ListFormat("en",{style:"short"})
  .format(["a","b","c"]));
j(new Intl.ListFormat("en",{style:"narrow",type:"unit"})
  .format(["a","b","c"]));
j(new Intl.ListFormat("en").format([]));
j(JSON.stringify(new Intl.ListFormat("en")
  .formatToParts(["a","b"])));
for (const u of ["second","minute","hour","day","week",
    "month","quarter","year"])
  j(u + " " + new Intl.RelativeTimeFormat("en")
      .format(-2, u) + " / " +
    new Intl.RelativeTimeFormat("en",{style:"narrow"})
      .format(1, u));
j(new Intl.RelativeTimeFormat("en",{numeric:"auto"})
  .format(-1, "day"));
j(new Intl.RelativeTimeFormat("en",{numeric:"auto"})
  .format(1, "week"));
j(new Intl.RelativeTimeFormat("de").format(-1, "day"));
j(new Intl.RelativeTimeFormat("fr",{numeric:"auto"})
  .format(1, "day"));
j(JSON.stringify(new Intl.RelativeTimeFormat("en")
  .resolvedOptions()));
