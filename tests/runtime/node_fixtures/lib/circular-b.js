exports.bValue = "b";
const a = require("./circular-a.js");
exports.readA = function () { return a.aValue; };
