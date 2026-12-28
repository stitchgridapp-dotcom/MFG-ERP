'use strict';

const { Queue } = require('bullmq');
const { redis } = require('../../config/redis');
const { logger } = require('../../config/logger');

const defaults = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 2000 },
  removeOnComplete: { age: 86400, count: 1000 },
  removeOnFail: { age: 604800, count: 5000 }
};

function createQueue(name) {
  const queue = new Queue(name, { connection: redis, defaultJobOptions: defaults });
  queue.on('error', (err) => {
    logger.warn({ queue: name, err: err.message }, 'BullMQ queue error');
  });
  return queue;
}

const emailQueue = createQueue('email');
const pdfQueue = createQueue('pdf');
const reportQueue = createQueue('report-export');
const reminderQueue = createQueue('scheduled-reminders');

module.exports = { emailQueue, pdfQueue, reportQueue, reminderQueue };
