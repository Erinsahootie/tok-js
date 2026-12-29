// Navigator surface page code feature-detects.
console.log(typeof navigator.userAgent,
  navigator.userAgent.length > 0, navigator.language,
  Array.isArray(navigator.languages),
  navigator.hardwareConcurrency > 0,
  typeof navigator.locks, typeof navigator.locks.request);
// Browser-only flags: absent in Node, boolean/number where
// present (tok-js/Pluto).
console.log(navigator.cookieEnabled === undefined ||
    typeof navigator.cookieEnabled === "boolean",
  navigator.maxTouchPoints === undefined ||
    typeof navigator.maxTouchPoints === "number",
  navigator.webdriver === undefined ||
    navigator.webdriver === false,
  navigator.onLine === undefined ||
    typeof navigator.onLine === "boolean");
console.log(Object.getPrototypeOf(navigator) ===
  Navigator.prototype);
