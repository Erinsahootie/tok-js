// MessagePort hasRef; BroadcastChannel ref/unref exist but
// are non-enumerable.
console.log(Object.keys(MessagePort.prototype).sort().join(","));
console.log(Object.keys(BroadcastChannel.prototype).sort().join(","),
  typeof BroadcastChannel.prototype.ref,
  typeof BroadcastChannel.prototype.unref);
var mc = new MessageChannel();
console.log(typeof mc.port1.hasRef, mc.port1.hasRef());
mc.port1.unref();
console.log(mc.port1.hasRef());
mc.port1.close(); mc.port2.close();
var bc = new BroadcastChannel("tok-test-210");
console.log(bc.name, typeof bc.postMessage);
bc.close();
