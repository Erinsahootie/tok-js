// Intl.DateTimeFormat: styles, fields, time zones.
const j = x => console.log(JSON.stringify(x));
const d = new Date(Date.UTC(2026, 0, 5, 9, 7, 3));
for (const l of ["en-US","en-GB","de-DE","fr-FR","es-ES",
    "it-IT","pt-BR","nl-NL","ja-JP","zh-CN","ko-KR","ru-RU"])
  j(l + " " + new Intl.DateTimeFormat(l,
    {timeZone:"UTC",dateStyle:"full",timeStyle:"medium"})
    .format(d));
for (const ds of ["full","long","medium","short"])
  j(ds + " " + new Intl.DateTimeFormat("en-US",
      {timeZone:"UTC",dateStyle:ds}).format(d) + " | " +
    new Intl.DateTimeFormat("de-DE",
      {timeZone:"UTC",dateStyle:ds}).format(d) + " | " +
    new Intl.DateTimeFormat("fr-FR",
      {timeZone:"UTC",dateStyle:ds}).format(d));
for (const tz of ["America/New_York","America/Phoenix",
    "Europe/London","Europe/Paris","Asia/Kolkata",
    "Asia/Tokyo","Australia/Sydney","Pacific/Auckland"])
  j(tz + " " + new Intl.DateTimeFormat("en-US",
    {timeZone:tz,dateStyle:"medium",timeStyle:"long"})
    .format(new Date(Date.UTC(2026, 6, 5, 12))));
// DST boundary: US spring forward 2026-03-08.
j(new Intl.DateTimeFormat("en-US",
  {timeZone:"America/New_York",hour:"numeric",
   minute:"2-digit",timeZoneName:"short"})
  .format(new Date(Date.UTC(2026, 2, 8, 6, 30))));
j(new Intl.DateTimeFormat("en-US",
  {timeZone:"America/New_York",hour:"numeric",
   minute:"2-digit",timeZoneName:"short"})
  .format(new Date(Date.UTC(2026, 2, 8, 7, 30))));
j(new Intl.DateTimeFormat("en",
  {timeZone:"UTC",weekday:"short",month:"short",day:"numeric",
   hour:"numeric",minute:"2-digit"}).format(d));
j(JSON.stringify(new Intl.DateTimeFormat("en",
  {timeZone:"UTC",dateStyle:"medium"}).resolvedOptions()));
j(JSON.stringify(new Intl.DateTimeFormat("en-US",
  {timeZone:"UTC",weekday:"long",year:"numeric",
   month:"long",day:"numeric"}).formatToParts(d)));
j(new Intl.DateTimeFormat("en",
  {timeZone:"UTC",era:"short",year:"numeric"}).format(d));
j(new Intl.DateTimeFormat("en",
  {timeZone:"UTC",hour:"numeric",dayPeriod:"long"})
  .format(d));
j(new Intl.DateTimeFormat("en",{timeZone:"UTC"})
  .formatRange(d, new Date(Date.UTC(2026, 0, 7))));
j(new Intl.DateTimeFormat("en",
  {timeZone:"UTC",dateStyle:"medium"})
  .formatRange(d, new Date(Date.UTC(2026, 0, 7))));
j(d.toLocaleDateString("fr-FR",
  {timeZone:"UTC",dateStyle:"full"}));
try { new Intl.DateTimeFormat("en",
  {timeZone:"Mars/Olympus"}); }
catch (e) { j(e.name + ": " + e.message); }
