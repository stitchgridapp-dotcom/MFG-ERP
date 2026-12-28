'use strict';

const bcrypt = require('bcrypt');
const { prisma } = require('../../../config/prisma');
const { env } = require('../../../config/env');
const { supabaseAdmin } = require('../../../config/supabase');
const { audit, clean, fail } = require('../hr.helpers');

const DEFAULT_PREFS = {
  emailNotifications: true,
  inAppNotifications: true,
  leaveAlerts: true,
  recruitmentAlerts: true,
  language: 'en',
  theme: 'light',
  compactView: false
};

const passwordStrong = (value) =>
  typeof value === 'string' && value.trim().length >= 8 && value.length <= 128;

async function getMyAccount(auth) {
  const prefKey = `user_prefs:${auth.userId}`;
  const [user, prefRow] = await Promise.all([
    prisma.user.findUnique({
      where: { id: auth.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        status: true,
        supabaseAuthId: true,
        userRoles: {
          include: {
            role: { select: { id: true, name: true } }
          }
        },
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
            phone: true,
            designation: true,
            designationRef: { select: { id: true, title: true } },
            department: { select: { id: true, code: true, name: true } },
            joinDate: true,
            status: true
          }
        }
      }
    }),
    prisma.hrSetting.findUnique({ where: { key: prefKey } })
  ]);

  if (!user) throw fail('Account profile not found.', 404);

  const preferences = {
    ...DEFAULT_PREFS,
    ...(prefRow?.value && typeof prefRow.value === 'object' ? prefRow.value : {})
  };

  return clean({
    ...user,
    roles: user.userRoles,
    verified: Boolean(user.supabaseAuthId) || user.status === 'ACTIVE',
    preferences
  });
}

async function updateMyAccount(auth, input, req) {
  const prefKey = `user_prefs:${auth.userId}`;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: auth.userId },
      include: { employee: true }
    });
    if (!existing) throw fail('Account profile not found.', 404);

    if (input.fullName !== undefined) {
      await tx.user.update({
        where: { id: auth.userId },
        data: { fullName: input.fullName }
      });
    }

    if (existing.employee) {
      const empPatch = {};
      if (input.fullName !== undefined) empPatch.fullName = input.fullName;
      if (input.phone !== undefined) empPatch.phone = input.phone || null;
      if (Object.keys(empPatch).length > 0) {
        await tx.employee.update({
          where: { id: existing.employee.id },
          data: empPatch
        });
      }
    }

    if (input.preferences && typeof input.preferences === 'object') {
      const prevPref = await tx.hrSetting.findUnique({ where: { key: prefKey } });
      const merged = {
        ...DEFAULT_PREFS,
        ...(prevPref?.value && typeof prevPref.value === 'object' ? prevPref.value : {}),
        ...input.preferences
      };
      await tx.hrSetting.upsert({
        where: { key: prefKey },
        update: { value: merged, updatedById: auth.userId },
        create: { key: prefKey, value: merged, updatedById: auth.userId }
      });
    }

    await audit(tx, auth.userId, 'UPDATE', 'UserAccount', auth.userId, null, { fields: Object.keys(input) }, req);
    return getMyAccount(auth);
  });
}

async function changeMyPassword(auth, input, req) {
  if (!passwordStrong(input.newPassword)) {
    throw fail(
      'New password must be 14–128 characters and include uppercase, lowercase, number, and symbol.',
      422
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { id: true, email: true, passwordHash: true, supabaseAuthId: true }
  });
  if (!user) throw fail('Account not found.', 404);

  if (user.passwordHash) {
    const matches = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!matches) throw fail('Current password is incorrect.', 401);
  }

  const newHash = await bcrypt.hash(input.newPassword, env.BCRYPT_ROUNDS);

  if (user.supabaseAuthId && supabaseAdmin) {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(user.supabaseAuthId, {
      password: input.newPassword
    });
    if (error) throw fail('Unable to update Supabase Auth password.', 502);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: auth.userId },
      data: { passwordHash: newHash }
    });
    await audit(tx, auth.userId, 'PASSWORD_CHANGE', 'User', auth.userId, null, { selfService: true }, req);
  });

  return { message: 'Password updated successfully.' };
}

module.exports = {
  getMyAccount,
  updateMyAccount,
  changeMyPassword
};
