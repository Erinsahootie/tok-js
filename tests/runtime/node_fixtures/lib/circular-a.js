exports.aValue = "a";
const b = require("./circular-b.js");
exports.bValue = b.bValue;
exports.fromB = b.readA();
