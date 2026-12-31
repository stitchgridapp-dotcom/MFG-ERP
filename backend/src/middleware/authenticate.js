'use strict';

const { supabaseAuth } = require('../config/supabase');
const { prisma } = require('../config/prisma');
const { verifyAccessToken } = require('../services/token.service');

const userWithAccess = {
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

function accessFromUser(user) {
  const roles = user.userRoles.map(item => item.role.name);
  const permissions = [...new Set(
    user.userRoles.flatMap(item => item.role.permissions.map(row => row.permission.code))
  )];
  return {
    userId: user.id,
    roles,
    permissions,
    departmentCode: user.employee?.department?.code || null
  };
}

async function authenticateSupabaseToken(token) {
  const { data, error } = await supabaseAuth.auth.getUser(token);
  if (error || !data?.user?.id) return null;

  const profile = await prisma.user.findUnique({
    where: { supabaseAuthId: data.user.id },
    select: userWithAccess
  });

  if (!profile || profile.status !== 'ACTIVE') return null;
  return { ...accessFromUser(profile), authProvider: 'supabase', supabaseUserId: data.user.id };
}

async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer ([A-Za-z0-9._-]+)$/i);
  if (!match) return res.status(401).json({ success: false, message: 'Authentication required' });

  const token = match[1];

  try {
    // Supabase access tokens are verified against Supabase Auth first.
    // A valid Supabase identity must be linked to an ACTIVE ERP User profile.
    const supabaseIdentity = await authenticateSupabaseToken(token);
    if (supabaseIdentity) {
      req.auth = supabaseIdentity;
      return next();
    }
  } catch (error) {
    // Continue to legacy verification below for existing ERP sessions.
  }

  try {
    const claims = verifyAccessToken(token);
    if (claims.type !== 'access' || !claims.sub || !claims.sid) {
      return res.status(401).json({ success: false, message: 'Invalid access token' });
    }

    const session = await prisma.refreshSession.findFirst({
      where: { id: claims.sid, userId: claims.sub, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, user: { select: userWithAccess } }
    });

    if (!session || session.user.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, message: 'Session expired, revoked or disabled' });
    }

    req.auth = {
      ...accessFromUser(session.user),
      sessionId: claims.sid,
      authProvider: 'legacy'
    };
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired access token' });
  }
}

module.exports = { authenticate };
