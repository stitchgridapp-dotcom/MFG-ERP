'use strict';

const { prisma } = require('../../config/prisma');

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = (v) =>
  JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)));

function parsePagination(query = {}) {
  const rawPage = Number(query.page);
  const rawSize = Number(query.pageSize);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 100000) : 1;
  const pageSize = Number.isSafeInteger(rawSize) && rawSize > 0 ? Math.min(rawSize, 100) : 25;
  return { page, pageSize, skip: (page - 1) * pageSize };
}

function buildPaginationMeta(page, pageSize, total) {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize))
  };
}

function requireAnyPermission(...codes) {
  return (req, res, next) => {
    if (!req.auth) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const perms = req.auth.permissions || [];
    if (perms.includes('*') || codes.some((c) => perms.includes(c))) {
      return next();
    }
    return res.status(403).json({ success: false, message: 'Insufficient permission' });
  };
}

async function audit(tx, actorUserId, action, entityType, entityId, before, after, req) {
  return tx.auditLog.create({
    data: {
      actorUserId,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      before: before ? clean(before) : undefined,
      after: after ? clean(after) : undefined,
      ipAddress: req?.ip || null,
      userAgent: req ? String(req.get('user-agent') || '').slice(0, 500) || null : null
    }
  });
}

async function notifyUser(tx, userId, type, title, message, data = null) {
  if (!userId) return null;
  return tx.notification.create({
    data: { userId, type, title, message, data }
  });
}

async function resolveEmployeeForUser(userId, db = prisma) {
  return db.employee.findUnique({
    where: { userId },
    include: { department: { select: { id: true, code: true, name: true } } }
  });
}

function isHrAdmin(auth) {
  const p = auth?.permissions || [];
  return p.includes('*') || p.includes('hr.employees.manage') || p.includes('hr.write');
}

module.exports = {
  fail,
  wrap,
  clean,
  parsePagination,
  buildPaginationMeta,
  requireAnyPermission,
  audit,
  notifyUser,
  resolveEmployeeForUser,
  isHrAdmin
};
