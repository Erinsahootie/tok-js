// Round 145 (Node net): TCP server/client loopback, echo,
// half-close, address/remote info, BlockList/SocketAddress.
const net = require("net");
function t(label, f) {
  try { console.log(label, JSON.stringify(f())); }
  catch (e) { console.log(label, "ERR", e.name, e.message); }
}
t("shape", () => [typeof net.createServer, typeof net.connect,
  typeof net.Socket, typeof net.Server]);
t("blocklist", () => {
  const list = new net.BlockList();
  list.addAddress("127.0.0.1");
  return [list.check("127.0.0.1"), list.check("10.0.0.1")];
});
t("socketaddress", () => {
  const addr = new net.SocketAddress(
    { address: "127.0.0.1", port: 8080, family: "ipv4" });
  return [addr.address, addr.port, addr.family];
});
const server = net.createServer((socket) => {
  socket.on("data", (data) => socket.write("echo:" + data));
  socket.on("end", () => socket.end());
});
server.listen(0, "127.0.0.1", () => {
  const port = server.address().port;
  const socket = net.connect(port, "127.0.0.1");
  const events = [];
  socket.setEncoding("utf8");
  socket.on("connect", () => {
    events.push("connect:" + socket.remoteAddress + ":" +
      (socket.remotePort === port) + ":" + socket.localFamily);
    socket.write("hi");
  });
  socket.on("data", (data) => {
    events.push("data:" + data);
    socket.end();
  });
  socket.on("end", () => events.push("end"));
  socket.on("close", (hadError) => {
    events.push("close:" + hadError);
    console.log("events", JSON.stringify(events));
    server.close();
  });
});
