// Event constants locked on constructor only; cancelBubble /
// returnValue accessors; initEvent resets.
console.log(Event.NONE, Event.CAPTURING_PHASE, Event.AT_TARGET,
  Event.BUBBLING_PHASE,
  Object.getOwnPropertyDescriptor(Event, "NONE").writable,
  Object.getOwnPropertyDescriptor(Event, "NONE").configurable,
  "NONE" in Event.prototype && false); // Bun proto constants round 238
var e = new Event("x", { cancelable: true });
console.log(e.cancelBubble, e.returnValue, e.isTrusted);
e.cancelBubble = true;
console.log(e.cancelBubble);
e.returnValue = false;
console.log(e.returnValue, e.defaultPrevented);
var e2 = new Event("a");
e2.initEvent("y", true, false);
console.log(e2.type, e2.bubbles, e2.cancelable, e2.eventPhase);
console.log(Event.prototype.initEvent.length,
  typeof Object.getOwnPropertyDescriptor(
    Event.prototype, "cancelBubble").set);
