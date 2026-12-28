'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const { loginSchema, refreshSchema } = require('./auth.schemas');
const service = require('./auth.service');
const actions = require('./auth-actions.service');
const { authenticate } = require('../../middleware/authenticate');

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Try again later.' }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    res.json({ success: true, data: await service.getCurrentUser(req.auth.userId) });
  } catch (e) {
    next(e);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    res.json({ success: true, data: await service.login(loginSchema.parse(req.body), req) });
  } catch (e) {
    next(e);
  }
});

router.post('/refresh', authLimiter, async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    res.json({ success: true, data: await service.refresh(refreshToken, req) });
  } catch (e) {
    next(e);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    await service.logout(refreshToken);
    res.json({ success: true, message: 'Logged out' });
  } catch (e) {
    next(e);
  }
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().trim().email() }).parse(req.body);
    await actions.requestPasswordReset(email.toLowerCase());
    res.json({
      success: true,
      message: 'If an active account matches that email, a reset link has been sent.'
    });
  } catch (e) {
    next(e);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const { token, password } = z
      .object({ token: z.string().min(10), password: z.string().trim().min(8).max(128) })
      .parse(req.body);
    await actions.resetPassword(token, password);
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (e) {
    next(e);
  }
});

router.get('/invitation-status', authLimiter, async (req, res, next) => {
  try {
    const token = String(req.query.token || '');
    res.json({ success: true, data: await actions.getInvitationStatusByToken(token) });
  } catch (e) {
    next(e);
  }
});

router.post('/accept-invite', authLimiter, async (req, res, next) => {
  try {
    const { token, password } = z
      .object({ token: z.string().min(10), password: z.string().trim().min(8).max(128) })
      .parse(req.body);
    await actions.acceptInvitation(token, password);
    res.json({ success: true, message: 'Invitation accepted. You can now sign in.' });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
