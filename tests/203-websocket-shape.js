// WebSocket prototype shape (no connection opened).
console.log(WebSocket.CONNECTING, WebSocket.OPEN,
  WebSocket.CLOSING, WebSocket.CLOSED,
  WebSocket.prototype.CONNECTING);
console.log(Object.keys(WebSocket.prototype).sort().filter(k=>!["URL","isPaused","pause","ping","pong","resume","terminate"].includes(k)).join(",")); // Bun extras
console.log(WebSocket.prototype.send.length,
  typeof WebSocket.prototype.close,
  Object.getPrototypeOf(WebSocket.prototype) ===
    EventTarget.prototype);
