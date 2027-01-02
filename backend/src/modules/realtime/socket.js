'use strict';

const { Server } = require('socket.io');
const { verifyAccessToken } = require('../../services/token.service');
const { supabaseAuth } = require('../../config/supabase');
const { env } = require('../../config/env');
const { prisma } = require('../../config/prisma');

let ioInstance = null;

const userSelect = {
  id: true,
  status: true,
  employee: { select: { department: { select: { code: true } } } },
  userRoles: {
    select: {
      role: {
        select: {
          name: true,
          permissions: { select: { permission: { select: { code: true } } } }
        }
      }
    }
  }
};

function buildAuthContext(user, extra = {}) {
  const roles = user.userRoles.map((x) => x.role.name);
  const permissions = [...new Set(user.userRoles.flatMap((x) => x.role.permissions.map((p) => p.permission.code)))];
  return {
    userId: user.id,
    roles,
    permissions,
    departmentCode: user.employee?.department?.code || null,
    ...extra
  };
}

function attachSocket(server) {
  const io = new Server(server, {
    cors: {
      origin: env.SOCKET_CORS_ORIGINS.split(',').map((v) => v.trim()),
      credentials: true
    },
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: 1e6
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token || typeof token !== 'string') {
        return next(new Error('Authentication required'));
      }

      // 1. Try Supabase Auth token first
      try {
        const { data, error } = await supabaseAuth.auth.getUser(token);
        if (!error && data?.user?.id) {
          const profile = await prisma.user.findUnique({
            where: { supabaseAuthId: data.user.id },
            select: userSelect
          });
          if (!profile || profile.status !== 'ACTIVE') {
            return next(new Error('Active ERP user profile not found'));
          }
          socket.data.auth = buildAuthContext(profile, {
            authProvider: 'supabase',
            expiresAt: Date.now() + 3600 * 1000
          });
          return next();
        }
      } catch {
        // Fall back to legacy ERP access token verification below
      }

      // 2. Fallback to legacy ERP JWT + active RefreshSession
      const claims = verifyAccessToken(token);
      if (claims.type !== 'access' || !claims.sub || !claims.sid) {
        return next(new Error('Invalid token'));
      }

      const session = await prisma.refreshSession.findFirst({
        where: { id: claims.sid, userId: claims.sub, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { user: { select: userSelect } }
      });
      if (!session || session.user.status !== 'ACTIVE') {
        return next(new Error('Session revoked or disabled'));
      }

      socket.data.auth = buildAuthContext(session.user, {
        authProvider: 'legacy',
        sessionId: claims.sid,
        expiresAt: claims.exp * 1000
      });
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, sessionId, expiresAt, departmentCode, permissions, authProvider } = socket.data.auth;

    socket.join(`user:${userId}`);
    if (departmentCode) {
      socket.join(`dept:${String(departmentCode).toUpperCase()}`);
    }

    const canHr =
      permissions.includes('*') ||
      permissions.some((p) => p.startsWith('hr.') || p === 'employees.manage') ||
      String(departmentCode || '').toUpperCase() === 'HR';
    if (canHr) {
      socket.join('module:hr');
    }

    const canSales =
      permissions.includes('*') ||
      permissions.some((p) => p.startsWith('sales.')) ||
      String(departmentCode || '').toUpperCase() === 'SALES';
    if (canSales) {
      socket.join('module:sales');
    }

    let checking = false;
    const sessionTimer = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        if (authProvider === 'legacy' && sessionId) {
          const active = await prisma.refreshSession.findFirst({
            where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
            select: { user: { select: { status: true } } }
          });
          if (!active || active.user.status !== 'ACTIVE') socket.disconnect(true);
        } else {
          const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { status: true }
          });
          if (!user || user.status !== 'ACTIVE') socket.disconnect(true);
        }
      } catch {
        socket.disconnect(true);
      } finally {
        checking = false;
      }
    }, 30000);

    const expiryTimer = setTimeout(() => socket.disconnect(true), Math.max(0, expiresAt - Date.now()));
    socket.once('disconnect', () => {
      clearInterval(sessionTimer);
      clearTimeout(expiryTimer);
    });
  });

  ioInstance = io;
  return io;
}

function emitToUser(userId, event, payload = {}) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId}`).emit(event, { ...payload, timestamp: Date.now() });
}

function emitToModule(moduleName, event, payload = {}) {
  if (!ioInstance || !moduleName) return;
  ioInstance.to(`module:${moduleName}`).emit(event, { ...payload, timestamp: Date.now() });
}

function emitToDepartment(deptCode, event, payload = {}) {
  if (!ioInstance || !deptCode) return;
  ioInstance.to(`dept:${String(deptCode).toUpperCase()}`).emit(event, { ...payload, timestamp: Date.now() });
}

module.exports = {
  attachSocket,
  emitToUser,
  emitToModule,
  emitToDepartment,
  getIo: () => ioInstance
};
