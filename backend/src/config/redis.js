'use strict';

const IORedis = require('ioredis');
const { env } = require('./env');
const { logger } = require('./logger');

const isProd = env.NODE_ENV === 'production';
let loggedUnavailable = false;
let redisUnavailable = false;

const redis = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  lazyConnect: true,
  enableOfflineQueue: isProd,
  retryStrategy(times) {
    if (!isProd && times > 2) {
      redisUnavailable = true;
      return null;
    }
    return Math.min(times * 250, 5000);
  }
});

redis.on('ready', () => {
  redisUnavailable = false;
  loggedUnavailable = false;
});

redis.on('error', (err) => {
  if (!isProd) {
    if (!loggedUnavailable) {
      loggedUnavailable = true;
      logger.warn({ err: err.message }, 'Redis unavailable in local environment; continuing without Redis');
    }
    return;
  }
  logger.error({ err }, 'Redis connection error');
});

async function connectRedis() {
  if (!isProd && redisUnavailable) {
    throw new Error('Redis unavailable in local environment');
  }
  if (redis.status === 'ready') return redis;
  if (redis.status === 'wait') {
    await redis.connect();
    return redis;
  }
  if (redis.status === 'end') {
    throw new Error('Redis connection closed');
  }
  await new Promise((resolve, reject) => {
    const ready = () => {
      cleanup();
      resolve();
    };
    const error = (err) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      redis.off('ready', ready);
      redis.off('error', error);
    };
    redis.once('ready', ready);
    redis.once('error', error);
  });
  return redis;
}

async function closeRedis() {
  if (redis.status === 'ready' || redis.status === 'connect') {
    await redis.quit().catch(() => redis.disconnect());
  } else if (redis.status !== 'wait' && redis.status !== 'end') {
    redis.disconnect();
  }
}

module.exports = { redis, connectRedis, closeRedis };
