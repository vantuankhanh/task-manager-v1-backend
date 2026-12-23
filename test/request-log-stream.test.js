"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const path = require("path");

const STREAM_MODULE_PATH = path.join(__dirname, "../src/loggers/requestLogStream.js");

// Replaces process.stdout.write the way PM2 does in cluster mode, logs one line and reports on stderr what the
// replacement received. A child process is used because the test runner itself needs the real stdout
const CHILD_SCRIPT = `
  let capturedText = "";
  process.stdout.write = (chunk, encoding, done) => {
    capturedText += String(chunk);
    const callback = typeof encoding === "function" ? encoding : done;
    if (callback) callback();
    return true;
  };
  const pino = require("pino");
  const {CreateRequestLogStream} = require(${JSON.stringify(STREAM_MODULE_PATH)});
  pino(CreateRequestLogStream()).info("request line of the test");
  setTimeout(() => process.stderr.write(JSON.stringify(capturedText)), 200);
`;

describe("request log stream", () => {
  it("writes through process.stdout.write, which PM2 captures, and not straight to file descriptor 1", () => {
    const child = spawnSync(process.execPath, ["-e", CHILD_SCRIPT], {
      cwd: path.join(__dirname, ".."),
      encoding: "utf8",
    });

    assert.equal(child.status, 0, child.stderr);
    assert.match(JSON.parse(child.stderr), /request line of the test/);
    assert.ok(!child.stdout.includes("request line of the test"));
  });
});
