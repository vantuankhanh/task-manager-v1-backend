const escape = require("escape-html");
const RunInTransaction = require("../../utils/runInTransaction");
const logger = require("../../loggers/loggers.config");
const {ROLE_ADMIN} = require("../../middlewares/authorize");
const {validate: validateUuid} = require("uuid");

const DeleteUser = async (req, res, next) => {
  try {
    const id = await escape(req.body.id);

    // Check có truyền vào id hay không
    if (!id || id == undefined) {
      res.status(400);
      return {code: 400, message: "Missing id"};
    }
    // Kiểm tra xem id đúng định dạng uuid ko (một id duy nhất, không nhận danh sách)
    if (validateUuid(id) == false) {
      res.status(400);
      return {code: 400, message: "Wrong format uuid"};
    }

    // The check and the delete run in one transaction (board item 8.8 of VTK IAM). The target row and every admin
    // row are locked first, so two admins deleting each other at the same moment cannot both pass the check: the
    // second request waits for the first, then no longer sees the deleted admin and refuses
    const outcome = await RunInTransaction(async (client) => {
      // ORDER BY id takes the locks in the same order in every request, so concurrent deletes wait instead of
      // deadlocking
      const lockedRows = await client.query(
        `SELECT (id = $1) AS is_target, role FROM "user" WHERE id = $1 OR role = $2 ORDER BY id FOR UPDATE`,
        [id, ROLE_ADMIN],
      );
      const targetRows = lockedRows.rows.filter((row) => row.is_target);
      if (targetRows.length === 0) {
        return {code: 400, message: "User not found"};
      }

      // The last admin cannot be deleted, by themselves or by anyone else (nobody could manage users afterwards).
      // Counted as "admins left after this delete", so it also holds if the id matches more than one row
      const deletesAdmin = targetRows.some((row) => Number(row.role) === ROLE_ADMIN);
      const adminsLeft = lockedRows.rows.filter((row) => !row.is_target && Number(row.role) === ROLE_ADMIN).length;
      if (deletesAdmin && adminsLeft < 1) {
        return {code: 400, message: "Cannot remove the last admin"};
      }

      await client.query(`DELETE FROM "user" WHERE id = $1`, [id]);
      return {code: 200, message: "Delete user success"};
    });
    res.status(outcome.code);
    return outcome;
  } catch (error) {
    logger.error(error);
    res.status(500);
    return {code: 500, message: "Internal Server Error"};
  }
};

module.exports = DeleteUser;
