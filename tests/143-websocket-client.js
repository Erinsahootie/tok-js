// Round 143 (WPT websockets): WebSocket client over ws://
// against a same-script net server doing the RFC 6455
// handshake and echo. wss:// is an honest limit in tok-js
// (no TLS client yet) and is not asserted here.
const net = require("net");
const crypto = require("crypto");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("constants", () => [WebSocket.CONNECTING, WebSocket.OPEN,
  WebSocket.CLOSING, WebSocket.CLOSED]);
t("invalid url", () => new WebSocket("not a url"));
t("invalid scheme", () => new WebSocket("ftp://example.com/"));
const server = net.createServer((socket) => {
  let buffer = Buffer.alloc(0), handshaken = false;
  socket.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    if (!handshaken) {
      const text = buffer.toString("latin1");
      const end = text.indexOf("\r\n\r\n");
      if (end < 0) return;
      const key = /sec-websocket-key: (.+)\r/i.exec(text)[1].trim();
      const accept = crypto.createHash("sha1")
        .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
        .digest("base64");
      socket.write("HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\nConnection: Upgrade\r\n" +
        "Sec-WebSocket-Accept: " + accept + "\r\n" +
        "Sec-WebSocket-Protocol: chat\r\n\r\n");
      handshaken = true;
      buffer = buffer.slice(end + 4);
    }
    for (;;) {
      if (buffer.length < 2) return;
      const opcode = buffer[0] & 15;
      const masked = buffer[1] & 128;
      let length = buffer[1] & 127, offset = 2;
      if (length === 126) {
        if (buffer.length < 4) return;
        length = buffer.readUInt16BE(2); offset = 4;
      } else if (length === 127) {
        if (buffer.length < 10) return;
        length = Number(buffer.readBigUInt64BE(2)); offset = 10;
      }
      const maskOffset = offset;
      if (masked) offset += 4;
      if (buffer.length < offset + length) return;
      let payload = Buffer.from(buffer.slice(offset, offset + length));
      if (masked)
        for (let i = 0; i < payload.length; i++)
          payload[i] ^= buffer[maskOffset + (i % 4)];
      buffer = buffer.slice(offset + length);
      if (opcode === 8) {
        socket.write(Buffer.from([0x88, payload.length, ...payload]));
        socket.end();
        return;
      }
      if (opcode === 9) {
        socket.write(Buffer.concat(
          [Buffer.from([0x8a, payload.length]), payload]));
        continue;
      }
      const reply = Buffer.from("echo:" + payload.toString());
      socket.write(Buffer.concat(
        [Buffer.from([0x81, reply.length]), reply]));
    }
  });
});
server.listen(0, "127.0.0.1", () => {
  const port = server.address().port;
  const ws = new WebSocket("ws://127.0.0.1:" + port + "/chat", "chat");
  const events = [];
  ws.addEventListener("open", () => {
    events.push("open:" + ws.readyState + ":" + ws.protocol);
    ws.send("hello");
  });
  ws.addEventListener("message", (event) => {
    events.push("message:" + event.data);
    ws.close(1000, "done");
  });
  ws.addEventListener("error", () => events.push("error"));
  ws.addEventListener("close", (event) => {
    events.push("close:" + event.code + ":" + event.reason + ":" +
      event.wasClean + ":" + ws.readyState);
    console.log("events", JSON.stringify(events));
    server.close();
  });
});
