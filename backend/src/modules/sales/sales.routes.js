'use strict';

const express = require('express');
const { authenticate } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const s = require('./sales.schemas');
const service = require('./sales.service');
const storage = require('../../services/storage.service');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Sales-department employees may view their own scoped dashboard without
// receiving broader sales.read/write permissions for the rest of the module.
const requireSalesDashboardAccess = (req, res, next) => {
  const permissions = req.auth?.permissions || [];
  const hasDashboardPermission = permissions.includes('*') ||
    permissions.includes('sales.dashboard.view') || permissions.includes('sales.read');
  if (hasDashboardPermission || req.auth?.departmentCode === 'SALES') return next();
  return res.status(403).json({ success: false, message: 'Insufficient permission' });
};

router.use(authenticate);

// --- Sales Dashboard APIs ---
router.get(
  '/dashboard/summary',
  requireSalesDashboardAccess,
  wrap(async (req, res) => {
    res.json({ success: true, data: await service.getSalesDashboardSummary(req.auth, req.query) });
  })
);
router.get(
  '/dashboard/clients',
  requireSalesDashboardAccess,
  wrap(async (req, res) => {
    res.json({ success: true, data: await service.getClientStats(req.auth) });
  })
);
router.get(
  '/dashboard/projects',
  requireSalesDashboardAccess,
  wrap(async (req, res) => {
    res.json({ success: true, data: await service.getProjectStats(req.auth) });
  })
);
router.get(
  '/dashboard/orders',
  requireSalesDashboardAccess,
  wrap(async (req, res) => {
    res.json({ success: true, data: await service.getOrderStats(req.auth) });
  })
);
router.get(
  '/dashboard/follow-ups',
  requireSalesDashboardAccess,
  wrap(async (req, res) => {
    res.json({ success: true, data: await service.listDashboardFollowUps(req.auth, req.query) });
  })
);

const requireSalesRead = (req, res, next) => {
  const permissions = req.auth?.permissions || [];
  if (
    permissions.includes('*') ||
    permissions.includes('sales.read') ||
    permissions.includes('sales.dashboard.view') ||
    req.auth?.departmentCode === 'SALES'
  ) {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Insufficient permission' });
};

const requireSalesWrite = (req, res, next) => {
  const permissions = req.auth?.permissions || [];
  if (
    permissions.includes('*') ||
    permissions.includes('sales.write') ||
    req.auth?.departmentCode === 'SALES'
  ) {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Insufficient permission' });
};

// --- Clients, Projects, Follow-ups, Orders & Notifications ---
router.get('/clients', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.listClients(req.auth) });
}));
router.post('/clients', requireSalesWrite, wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createClient(req.auth.userId, s.clientCreate.parse(req.body), req) });
}));
router.get('/clients/:id', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.getClientById(req.auth, s.id.parse(req.params.id)) });
}));
router.patch('/clients/:id', requireSalesWrite, wrap(async (req, res) => {
  res.json({ success: true, data: await service.updateClient(req.auth.userId, s.id.parse(req.params.id), s.clientUpdate.parse(req.body), req, req.auth) });
}));
router.delete('/clients/:id', requireSalesWrite, wrap(async (req, res) => {
  res.json({ success: true, data: await service.deleteClient(req.auth.userId, s.id.parse(req.params.id), req, req.auth) });
}));
router.post('/clients/:id/projects', requireSalesWrite, wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createProjectForClient(req.auth.userId, s.id.parse(req.params.id), s.clientProjectInput.parse(req.body), req, req.auth) });
}));
router.post('/clients/:id/payments', requireSalesWrite, wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await service.recordClientPayment(req.auth.userId, s.id.parse(req.params.id), s.clientPaymentInput.parse(req.body), req, req.auth) });
}));
router.get('/projects', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.listProjects(req.auth) });
}));
router.patch('/projects/:id', requireSalesWrite, wrap(async (req, res) => {
  res.json({ success: true, data: await service.updateProject(req.auth.userId, s.id.parse(req.params.id), s.clientProjectInput.parse(req.body), req, req.auth) });
}));
router.get('/projects/next-code', requireSalesRead, wrap(async (_req, res) => {
  res.json({ success: true, data: { projectCode: await service.getNextProjectCode() } });
}));
router.post('/uploads/signed-url', requireSalesWrite, wrap(async (req, res) => {
  const input = s.signedUploadSchema.parse(req.body);
  res.json({ success: true, data: await storage.createSignedUploadUrl(input) });
}));
router.post('/uploads/download-url', requireSalesRead, wrap(async (req, res) => {
  const input = s.signedDownloadSchema.parse(req.body);
  res.json({ success: true, data: await storage.createSignedDownloadUrl(input.storagePath) });
}));
router.get('/follow-ups', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.listFollowUps(req.auth) });
}));
router.patch('/follow-ups/:id', requireSalesWrite, wrap(async (req, res) => {
  res.json({ success: true, data: await service.updateFollowUpStatus(req.auth.userId, s.id.parse(req.params.id), s.followUpUpdate.parse(req.body), req, req.auth) });
}));
router.get('/orders-directory', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.listOrdersDirectory(req.auth) });
}));
router.get('/projects/:id', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.getProjectDetails(req.auth, s.id.parse(req.params.id)) });
}));
router.patch('/projects/:id/stages/:stageKey', requireSalesWrite, wrap(async (req, res) => {
  res.json({
    success: true,
    data: await service.updateProjectStage(
      req.auth.userId,
      s.id.parse(req.params.id),
      s.stageKeySchema.parse(req.params.stageKey),
      s.projectStageUpdate.parse(req.body),
      req,
      req.auth
    )
  });
}));
router.get('/orders', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.listOrders(req.auth) });
}));
router.get('/orders/:id', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.getOrderDetails(req.auth, s.id.parse(req.params.id)) });
}));
router.post('/orders', requireSalesWrite, wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createOrder(req.auth.userId, s.orderCreate.parse(req.body), req) });
}));
router.patch('/orders/:id', requireSalesWrite, wrap(async (req, res) => {
  res.json({ success: true, data: await service.updateOrder(req.auth.userId, s.id.parse(req.params.id), s.orderUpdate.parse(req.body), req) });
}));
router.get('/notifications', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.listNotifications(req.auth.userId) });
}));
router.patch('/notifications/read-all', requireSalesRead, wrap(async (req, res) => {
  res.json({ success: true, data: await service.markAllNotificationsRead(req.auth.userId) });
}));

// --- Sales Daily Work Logs ---
router.get('/daily-work-logs/reminders', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.getMyDailyWorkLogReminders(req.auth) });
}));
router.post('/daily-work-logs', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createDailyWorkLog(req.auth, s.dailyWorkLogCreate.parse(req.body), req) });
}));
router.get('/daily-work-logs', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.listMyDailyWorkLogs(req.auth, req.query) });
}));
router.get('/daily-work-logs/:id', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.getMyDailyWorkLogById(req.auth, s.id.parse(req.params.id)) });
}));
router.patch('/daily-work-logs/:id', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.updateMyDailyWorkLog(req.auth, s.id.parse(req.params.id), s.dailyWorkLogUpdate.parse(req.body), req) });
}));
router.delete('/daily-work-logs/:id', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.deleteMyDailyWorkLog(req.auth, s.id.parse(req.params.id), req) });
}));

// --- Sales Profile & Account Security ---
router.get('/profile', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.getSalesProfile(req.auth) });
}));
router.patch('/profile', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.updateSalesProfile(req.auth, s.profileUpdate.parse(req.body), req) });
}));
router.post('/profile/change-password', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.changeSalesPassword(req.auth, s.profileChangePassword.parse(req.body), req) });
}));
router.post('/profile/revoke-sessions', requireSalesDashboardAccess, wrap(async (req, res) => {
  res.json({ success: true, data: await service.revokeSalesOtherSessions(req.auth, req) });
}));
router.post('/profile/avatar-upload-url', requireSalesDashboardAccess, wrap(async (req, res) => {
  const input = s.signedUploadSchema.parse({ ...req.body, folder: 'sales-avatars' });
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(String(input.mimeType || '').toLowerCase())) {
    const err = new Error('Profile photo must be JPG, PNG, or WEBP.');
    err.statusCode = 422;
    throw err;
  }
  if (Number(input.sizeBytes) > 2 * 1024 * 1024) {
    const err = new Error('Profile photo must be 2 MB or smaller.');
    err.statusCode = 422;
    throw err;
  }
  res.json({ success: true, data: await storage.createSignedUploadUrl(input) });
}));

module.exports = router;
