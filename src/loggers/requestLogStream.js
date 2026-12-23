"use strict";
const pretty = require("pino-pretty");

// The stream of the pino logger of Fastify. The destination must be process.stdout: without it pino-pretty writes to
// file descriptor 1 directly, and PM2 in cluster mode only captures what goes through process.stdout.write, so the
// request lines ended up in the log of the PM2 daemon (pm2.log) instead of the log of this application
const CreateRequestLogStream = () => {
  return pretty({
    destination: process.stdout,
    colorize: true,
    translateTime: "SYS:yyyy-mm-dd HH:MM:ss",
    ignore: "pid,reqId,responseTime,req.remotePort,req.remoteAddress",
  });
};

module.exports = {CreateRequestLogStream};
