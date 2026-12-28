'use strict';
const pino=require('pino');
const {env}=require('./env');
const logger=pino({level:env.LOG_LEVEL,redact:{paths:['req.headers.authorization','req.headers.cookie','*.password','*.passwordHash','*.token','*.refreshToken'],censor:'[REDACTED]'},base:{service:'meldima-api'}});
module.exports={logger};
