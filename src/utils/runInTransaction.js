const db = require("../connection/database.connection");

// Runs work(client) between BEGIN and COMMIT on one pooled connection, so all its statements see and lock the same
// rows (QueryDatabase takes a new connection for every statement and cannot do that). Any error rolls the whole work
// back and is thrown again for the caller to log. The connection always goes back to the pool, and is closed instead
// when even the ROLLBACK failed, since its state is then unknown
const RunInTransaction = async (work) => {
  const client = await db.connect();
  let connectionBroken = false;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      connectionBroken = true;
    }
    throw error;
  } finally {
    client.release(connectionBroken);
  }
};

module.exports = RunInTransaction;
