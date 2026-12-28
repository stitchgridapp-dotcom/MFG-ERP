'use strict';
const express = require('express');
const { prisma } = require('../config/prisma');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    let database = 'not_checked';
    if (process.env.DATABASE_URL) {
      await prisma.$queryRaw`SELECT 1`;
      database = 'connected';
    }
    res.status(200).json({
      success: true,
      service: 'meldima-api',
      status: 'healthy',
      database,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    error.statusCode = 503;
    next(error);
  }
});
module.exports = router;
