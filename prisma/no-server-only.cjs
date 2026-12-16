// Lets the demo-data script import the app's services, which are marked "server-only".
const Module = require("node:module");
const path = require("node:path");
const original = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === "server-only" ? path.join(__dirname, "../node_modules/server-only/empty.js") : original.call(this, request, ...rest);
};
