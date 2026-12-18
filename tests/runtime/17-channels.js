// MessageChannel / BroadcastChannel
const channel = new MessageChannel();
console.log(channel.port1 instanceof MessagePort,
  channel.port2 instanceof MessagePort);
channel.port2.onmessage = (e) => {
  console.log("port2 got", e.data, e instanceof MessageEvent);
  channel.port2.postMessage({ reply: [1, 2] });
};
channel.port1.onmessage = (e) => {
  console.log("port1 got", e.data.reply.join("-"));
  channel.port1.close();
  channel.port2.close();
};
channel.port1.postMessage("hello ports");

const bc1 = new BroadcastChannel("room");
const bc2 = new BroadcastChannel("room");
const bc3 = new BroadcastChannel("other");
bc1.onmessage = () => console.log("sender-should-not-receive");
bc3.onmessage = () => console.log("other-room-should-not-receive");
bc2.onmessage = (e) => {
  console.log("bc2 got", e.data.text, bc2.name);
  bc1.close();
  bc2.close();
  bc3.close();
};
bc1.postMessage({ text: "broadcast" });
console.log(bc1 instanceof BroadcastChannel);
