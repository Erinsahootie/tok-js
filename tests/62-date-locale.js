// Date toLocaleString/toLocaleDateString/toLocaleTimeString/
// toUTCString/toGMTString (Test262 built-ins/Date/prototype/*;
// en-US formats, options subset, timeZone UTC).
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, e.constructor.name, e.message); }
}
let d = new Date(Date.UTC(2024, 0, 15, 13, 5, 9));
let e = new Date(Date.UTC(1999, 11, 3, 0, 0, 0));
t("utc", () => d.toUTCString());
t("gmt", () => d.toGMTString());
t("gmt===utc", () => Date.prototype.toGMTString === Date.prototype.toUTCString);
t("locale", () => d.toLocaleString("en-US", {timeZone: "UTC"}));
t("localeDate", () => d.toLocaleDateString("en-US", {timeZone: "UTC"}));
t("localeTime", () => d.toLocaleTimeString("en-US", {timeZone: "UTC"}));
t("midnight", () => e.toLocaleString("en-US", {timeZone: "UTC"}));
t("long", () => d.toLocaleDateString("en-US", {timeZone: "UTC", weekday: "long", year: "numeric", month: "long", day: "numeric"}));
t("short", () => d.toLocaleDateString("en-US", {timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric"}));
t("2digit", () => d.toLocaleDateString("en-US", {timeZone: "UTC", year: "2-digit", month: "2-digit", day: "2-digit"}));
t("hour12 false", () => d.toLocaleString("en-US", {timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false}));
t("date only opts", () => d.toLocaleString("en-US", {timeZone: "UTC", month: "long", day: "numeric"}));
t("time only opts", () => d.toLocaleString("en-US", {timeZone: "UTC", hour: "numeric", minute: "2-digit"}));
t("dateStyle full", () => d.toLocaleDateString("en-US", {timeZone: "UTC", dateStyle: "full"}));
t("dateStyle medium", () => d.toLocaleDateString("en-US", {timeZone: "UTC", dateStyle: "medium"}));
t("timeStyle short", () => d.toLocaleTimeString("en-US", {timeZone: "UTC", timeStyle: "short"}));
t("invalid locale", () => new Date(NaN).toLocaleString("en-US"));
t("invalid utc", () => new Date(NaN).toUTCString());
t("lengths", () => [Date.prototype.toLocaleString.length, Date.prototype.toUTCString.length]);
t("names", () => [Date.prototype.toLocaleString.name, Date.prototype.toLocaleDateString.name, Date.prototype.toUTCString.name]);
t("keys", () => Object.keys(Date.prototype));
console.log("done");
