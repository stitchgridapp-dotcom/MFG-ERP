'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { prisma } = require('../../config/prisma');
const { env } = require('../../config/env');
const { sendTransactionalEmail } = require('../../services/email.service');
const { supabaseAdmin } = require('../../config/supabase');

const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const makeToken = () => crypto.randomBytes(32).toString('base64url');
const passwordValid = value => typeof value === 'string' && value.trim().length >= 8 && value.length <= 128;
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

function buildInvitationLink(token) {
  const base = env.INVITATION_BASE_URL || `${env.FRONTEND_URL.replace(/\/+$/, '')}/accept-invite`;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}token=${encodeURIComponent(token)}`;
}

async function issueActionToken(userId, purpose, ttlMs) {
  const raw = makeToken();
  await prisma.$transaction(async tx => {
    await tx.authActionToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() }
    });
    await tx.authActionToken.create({
      data: { userId, purpose, tokenHash: hash(raw), expiresAt: new Date(Date.now() + ttlMs) }
    });
  });
  return raw;
}

async function requestPasswordReset(email) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Always return the same public response to prevent account enumeration.
  if (!user || user.status !== 'ACTIVE') return;
  const token = await issueActionToken(user.id, 'PASSWORD_RESET', 30 * 60 * 1000);
  const link = `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(token)}`;
  await sendTransactionalEmail({
    to: user.email,
    toName: user.fullName,
    subject: 'Reset your MFG ERP password',
    activationLink: link,
    expiryHours: 1,
    text: `A password reset was requested for your MFG ERP account. This link expires in 30 minutes: ${link}\nIf you did not request this, ignore this email.`
  });
}

async function findSupabaseUserByEmail(email) {
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw fail('Unable to verify the Supabase Auth identity.', 502);
    const users = data?.users || [];
    const match = users.find(user => String(user.email || '').toLowerCase() === email.toLowerCase());
    if (match) return match;
    if (users.length < 100) return null;
  }
  throw fail('Supabase Auth user lookup reached its safety limit.', 503);
}

async function completeAction(token, purpose, password, activate = false) {
  if (!passwordValid(password)) throw fail('Password must be at least 8 characters.', 422);
  const record = await prisma.authActionToken.findUnique({ where: { tokenHash: hash(token) }, include: { user: true } });
  if (!record || record.purpose !== purpose || record.usedAt || record.expiresAt <= new Date()) {
    throw fail('This link is invalid, expired or has already been used.', 410);
  }
  if (activate && record.user.status !== 'INVITED') throw fail('This invitation is no longer valid.', 410);
  if (!activate && record.user.status !== 'ACTIVE') throw fail('This account is not active.', 403);
  if (!supabaseAdmin) throw fail('Supabase Admin credentials are not configured.', 503);

  // Atomically claim the one-time token before changing the Supabase password.
  const claimed = await prisma.authActionToken.updateMany({
    where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() }
  });
  if (claimed.count !== 1) throw fail('This link has already been used or expired.', 410);

  try {
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    let supabaseAuthId = record.user.supabaseAuthId;
    if (!supabaseAuthId) {
      const existingIdentity = await findSupabaseUserByEmail(record.user.email);
      if (existingIdentity?.user_metadata?.erp_user_id && existingIdentity.user_metadata.erp_user_id !== record.user.id) {
        throw fail('This email is already linked to another ERP account.', 409);
      }
      if (existingIdentity) {
        supabaseAuthId = existingIdentity.id;
      } else {
        const { data, error } = await supabaseAdmin.auth.admin.createUser({
          email: record.user.email,
          password,
          email_confirm: true,
          user_metadata: { full_name: record.user.fullName, erp_user_id: record.user.id }
        });
        if (error || !data?.user?.id) throw fail('Unable to create the Supabase Auth identity.', 502);
        supabaseAuthId = data.user.id;
      }
    }

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(supabaseAuthId, {
      password,
      email_confirm: true,
      user_metadata: { full_name: record.user.fullName, erp_user_id: record.user.id }
    });
    if (updateError) throw fail('Unable to update the Supabase Auth identity.', 502);

    await prisma.$transaction(async tx => {
      await tx.user.update({
        where: { id: record.userId },
        data: activate ? { passwordHash, status: 'ACTIVE', supabaseAuthId } : { passwordHash, supabaseAuthId }
      });
      await tx.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
      await tx.auditLog.create({
        data: {
          actorUserId: record.userId,
          action: 'UPDATE',
          entityType: 'User',
          entityId: record.userId,
          after: { event: activate ? 'INVITATION_ACCEPTED' : 'PASSWORD_RESET' }
        }
      });
    });
  } catch (error) {
    // Permit a retry if Supabase or the ERP database operation failed.
    await prisma.authActionToken.updateMany({
      where: { id: record.id, usedAt: { not: null } },
      data: { usedAt: null }
    }).catch(() => {});
    throw error;
  }
}

async function acceptInvitation(token, password) {
  return completeAction(token, 'EMPLOYEE_INVITATION', password, true);
}

async function resetPassword(token, password) {
  return completeAction(token, 'PASSWORD_RESET', password, false);
}

async function createInvitation(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== 'INVITED') throw fail('Invited employee account not found.', 404);
  const expiryHours = env.INVITATION_EXPIRY_HOURS || 48;
  const ttlMs = expiryHours * 60 * 60 * 1000;
  const token = await issueActionToken(user.id, 'EMPLOYEE_INVITATION', ttlMs);
  const link = buildInvitationLink(token);
  await sendTransactionalEmail({
    to: user.email,
    toName: user.fullName,
    activationLink: link,
    expiryHours,
    templateParams: {
      to_email: user.email,
      to_name: user.fullName,
      activation_link: link,
      expiry_hours: expiryHours
    }
  });
}

async function getInvitationStatusByToken(token) {
  if (!token || typeof token !== 'string' || token.trim().length < 10) {
    return { valid: false, status: 'INVALID', message: 'Invalid invitation link.' };
  }
  const record = await prisma.authActionToken.findUnique({
    where: { tokenHash: hash(token.trim()) },
    include: { user: { select: { id: true, fullName: true, email: true, status: true } } }
  });
  if (!record || record.purpose !== 'EMPLOYEE_INVITATION') {
    return { valid: false, status: 'INVALID', message: 'This invitation link is invalid.' };
  }
  if (record.usedAt) {
    if (record.user?.status === 'ACTIVE') {
      return {
        valid: false,
        status: 'ACCEPTED',
        fullName: record.user.fullName,
        email: record.user.email,
        message: 'This invitation has already been accepted. Please sign in.'
      };
    }
    return {
      valid: false,
      status: 'REVOKED',
      fullName: record.user?.fullName,
      email: record.user?.email,
      message: 'This invitation was revoked or superseded by a newer invitation.'
    };
  }
  if (record.expiresAt <= new Date()) {
    return {
      valid: false,
      status: 'EXPIRED',
      fullName: record.user?.fullName,
      email: record.user?.email,
      expiresAt: record.expiresAt,
      message: 'This invitation link has expired. Ask HR to resend your invitation.'
    };
  }
  if (record.user?.status !== 'INVITED') {
    return {
      valid: false,
      status: 'ACCEPTED',
      fullName: record.user?.fullName,
      email: record.user?.email,
      message: 'This account is already active. Please sign in.'
    };
  }
  return {
    valid: true,
    status: 'PENDING',
    fullName: record.user.fullName,
    email: record.user.email,
    expiresAt: record.expiresAt
  };
}

async function revokeInvitation(userId, actorUserId) {
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.authActionToken.updateMany({
      where: { userId, purpose: 'EMPLOYEE_INVITATION', usedAt: null },
      data: { usedAt: new Date() }
    });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: 'UPDATE',
        entityType: 'User',
        entityId: userId,
        after: { event: 'INVITATION_REVOKED', revokedCount: updated.count }
      }
    });
    return updated.count;
  });
  return { revokedCount: result };
}

module.exports = {
  requestPasswordReset,
  resetPassword,
  acceptInvitation,
  createInvitation,
  getInvitationStatusByToken,
  revokeInvitation
};
