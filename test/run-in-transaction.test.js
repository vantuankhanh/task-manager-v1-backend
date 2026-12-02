const {describe, it, beforeEach} = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

// Put a fake module into the require cache so the code under test loads it instead of the real one
const stubSourceModule = (relativePath, fakeExports) => {
  const filename = require.resolve(path.join(__dirname, "../src", relativePath));
  const fakeModule = new Module(filename);
  fakeModule.filename = filename;
  fakeModule.loaded = true;
  fakeModule.exports = fakeExports;
  require.cache[filename] = fakeModule;
};

// Stubbed pool that hands out one recording client. A statement listed in failingStatements throws when it is sent
const fakePool = {
  statements: [],
  releaseCalls: [],
  connectCalls: 0,
  failingStatements: {},
  reset() {
    this.statements = [];
    this.releaseCalls = [];
    this.connectCalls = 0;
    this.failingStatements = {};
  },
  async connect() {
    fakePool.connectCalls += 1;
    return {
      query: async (statement) => {
        fakePool.statements.push(statement);
        if (fakePool.failingStatements[statement]) {
          throw fakePool.failingStatements[statement];
        }
        return {rows: [], rowCount: 0};
      },
      release: (connectionBroken) => {
        fakePool.releaseCalls.push(connectionBroken);
      },
    };
  },
};

stubSourceModule("connection/database.connection.js", fakePool);

const RunInTransaction = require("../src/utils/runInTransaction");

beforeEach(() => fakePool.reset());

describe("RunInTransaction", () => {
  it("commits and returns what the work returns, on one connection that is released healthy", async () => {
    const result = await RunInTransaction(async (client) => {
      await client.query("WORK STATEMENT");
      return {answer: 42};
    });
    assert.deepEqual(result, {answer: 42});
    assert.deepEqual(fakePool.statements, ["BEGIN", "WORK STATEMENT", "COMMIT"]);
    assert.equal(fakePool.connectCalls, 1);
    assert.deepEqual(fakePool.releaseCalls, [false]);
  });

  it("rolls back, throws the work's error again and releases the connection healthy when the work throws", async () => {
    const workError = new Error("work failed");
    await assert.rejects(
      RunInTransaction(async () => {
        throw workError;
      }),
      (thrown) => thrown === workError,
    );
    assert.deepEqual(fakePool.statements, ["BEGIN", "ROLLBACK"]);
    assert.deepEqual(fakePool.releaseCalls, [false]);
  });

  it("throws the original error and closes the connection when the ROLLBACK also fails", async () => {
    const workError = new Error("work failed");
    fakePool.failingStatements.ROLLBACK = new Error("rollback failed");
    await assert.rejects(
      RunInTransaction(async () => {
        throw workError;
      }),
      (thrown) => thrown === workError,
    );
    assert.deepEqual(fakePool.statements, ["BEGIN", "ROLLBACK"]);
    assert.deepEqual(fakePool.releaseCalls, [true]);
  });

  it("rolls back, throws the error again and releases the connection when the COMMIT fails", async () => {
    const commitError = new Error("commit failed");
    fakePool.failingStatements.COMMIT = commitError;
    await assert.rejects(RunInTransaction(async () => "done"), (thrown) => thrown === commitError);
    assert.deepEqual(fakePool.statements, ["BEGIN", "COMMIT", "ROLLBACK"]);
    assert.deepEqual(fakePool.releaseCalls, [false]);
  });

  it("throws the error again and releases the connection when BEGIN fails, without running the work", async () => {
    const beginError = new Error("begin failed");
    fakePool.failingStatements.BEGIN = beginError;
    let workRan = false;
    await assert.rejects(
      RunInTransaction(async () => {
        workRan = true;
      }),
      (thrown) => thrown === beginError,
    );
    assert.equal(workRan, false);
    assert.equal(fakePool.releaseCalls.length, 1);
  });
});
