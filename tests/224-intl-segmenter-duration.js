// Intl.Segmenter + DurationFormat.
const j = x => console.log(JSON.stringify(x));
j([...new Intl.Segmenter("en",{granularity:"grapheme"})
  .segment("a👨‍👩‍👧b🇺🇸")].map(s => s.segment).join("|"));
j([...new Intl.Segmenter("en",{granularity:"word"})
  .segment("don't stop, 3.14 ok")]
  .map(s => s.segment + ":" + s.isWordLike).join("|"));
j([...new Intl.Segmenter("en",{granularity:"sentence"})
  .segment("Hi there. Bye now! Ok")]
  .map(s => s.segment).join("|"));
j(new Intl.Segmenter("en",{granularity:"word"})
  .segment("hi there").containing(4).segment);
j(new Intl.DurationFormat("en",{style:"long"})
  .format({days:2,hours:1,minutes:5}));
j(new Intl.DurationFormat("en",{style:"digital"})
  .format({hours:1,minutes:2,seconds:3}));
j(new Intl.DurationFormat("en").format({hours:1,minutes:30}));
j(new Intl.DurationFormat("en").format({seconds:45}));
j(new Intl.DurationFormat("en").format({seconds:0}));
j(JSON.stringify(new Intl.Segmenter("en").resolvedOptions()));
