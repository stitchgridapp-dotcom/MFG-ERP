'use strict';

const http = require('node:http');
const { app } = require('./app');
const { env } = require('./config/env');
const { prisma } = require('./config/prisma');
const { connectRedis, closeRedis } = require('./config/redis');
const { logger } = require('./config/logger');
const { attachSocket } = require('./modules/realtime/socket');
const { startWorkers } = require('./modules/jobs/workers');

const server = http.createServer(app);
const io = attachSocket(server);
let workers = [];

server.listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT }, 'Meldima API listening');
  if (env.NODE_ENV !== 'test') {
    void connectRedis()
      .then(() => {
        workers = startWorkers();
        logger.info('BullMQ workers started');
      })
      .catch((err) => {
        if (env.NODE_ENV === 'production') {
          logger.error({ err }, 'Redis unavailable in production; workers not started');
        } else {
          logger.warn({ err: err.message }, 'Redis unavailable in local development; background workers disabled');
        }
      });
  }
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown');
  io.close();
  await Promise.allSettled(workers.map((w) => w.close()));
  server.close(async () => {
    await Promise.allSettled([prisma.$disconnect(), closeRedis()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (err) => {
  logger.fatal({ err }, 'Unhandled rejection');
  void shutdown('unhandledRejection');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  void shutdown('uncaughtException');
});
