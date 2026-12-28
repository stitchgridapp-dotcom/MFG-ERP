'use strict';

const { prisma } = require('../../../config/prisma');
const { audit, clean, fail, isHrAdmin, resolveEmployeeForUser } = require('../hr.helpers');

// --- Performance & Records ---

async function listReviews(auth, query = {}) {
  const where = {};
  if (!isHrAdmin(auth)) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return [];
    where.employeeId = emp.id;
  } else if (query.employeeId) {
    where.employeeId = String(query.employeeId);
  }

  return clean(
    await prisma.performanceReview.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        reviewer: { select: { id: true, fullName: true } }
      },
      orderBy: { createdAt: 'desc' }
    })
  );
}

async function createReview(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const reviewer = await resolveEmployeeForUser(auth.userId, tx);
    if (!reviewer) throw fail('Reviewer must have a linked employee profile.', 422);

    const row = await tx.performanceReview.create({
      data: { ...input, reviewerId: reviewer.id },
      include: { employee: true, reviewer: true }
    });
    await audit(tx, auth.userId, 'CREATE', 'PerformanceReview', row.id, null, { employeeId: row.employeeId, rating: row.rating }, req);
    return clean(row);
  });
}

async function listGoals(auth, query = {}) {
  const where = {};
  if (!isHrAdmin(auth)) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return [];
    where.employeeId = emp.id;
  } else if (query.employeeId) {
    where.employeeId = String(query.employeeId);
  }

  return clean(
    await prisma.performanceGoal.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        updates: { orderBy: { createdAt: 'desc' }, take: 5 }
      },
      orderBy: { createdAt: 'desc' }
    })
  );
}

async function createGoal(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.performanceGoal.create({
      data: { ...input, createdById: auth.userId }
    });
    await audit(tx, auth.userId, 'CREATE', 'PerformanceGoal', row.id, null, input, req);
    return clean(row);
  });
}

async function updateGoalProgress(auth, goalId, input, req) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.performanceGoal.findUnique({ where: { id: goalId } });
    if (!goal) throw fail('Goal not found.', 404);

    const updated = await tx.performanceGoal.update({
      where: { id: goalId },
      data: {
        progressPct: input.progressPct,
        status: input.status || (input.progressPct >= 100 ? 'COMPLETED' : 'IN_PROGRESS')
      }
    });

    await tx.performanceGoalProgress.create({
      data: {
        goalId,
        progressPct: input.progressPct,
        notes: input.notes || null,
        actorId: auth.userId
      }
    });

    await audit(tx, auth.userId, 'UPDATE', 'PerformanceGoal', goalId, { progressPct: goal.progressPct }, { progressPct: input.progressPct }, req);
    return clean(updated);
  });
}

async function listTraining(query = {}) {
  const where = query.employeeId ? { employeeId: String(query.employeeId) } : {};
  return clean(
    await prisma.trainingRecord.findMany({
      where,
      include: { employee: { select: { id: true, employeeCode: true, fullName: true } } },
      orderBy: { createdAt: 'desc' }
    })
  );
}

async function createTraining(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.trainingRecord.create({ data: input });
    await audit(tx, auth.userId, 'CREATE', 'TrainingRecord', row.id, null, input, req);
    return clean(row);
  });
}

async function listWarnings() {
  return clean(
    await prisma.employeeWarning.findMany({
      include: { employee: { select: { id: true, employeeCode: true, fullName: true } } },
      orderBy: { issuedAt: 'desc' }
    })
  );
}

async function createWarning(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.employeeWarning.create({
      data: { ...input, issuedById: auth.userId }
    });
    await audit(tx, auth.userId, 'CREATE', 'EmployeeWarning', row.id, null, input, req);
    return clean(row);
  });
}

async function listRewards() {
  return clean(
    await prisma.employeeReward.findMany({
      include: { employee: { select: { id: true, employeeCode: true, fullName: true } } },
      orderBy: { awardedAt: 'desc' }
    })
  );
}

async function createReward(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.employeeReward.create({
      data: { ...input, awardedById: auth.userId }
    });
    await audit(tx, auth.userId, 'CREATE', 'EmployeeReward', row.id, null, input, req);
    return clean(row);
  });
}

// --- Exit Management ---

async function listResignations(auth, query = {}) {
  const where = {};
  if (query.status) where.status = String(query.status);
  if (!isHrAdmin(auth)) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return [];
    where.employeeId = emp.id;
  }

  return clean(
    await prisma.resignationRequest.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } }
          }
        },
        assetClearances: true,
        settlement: true
      },
      orderBy: { createdAt: 'desc' }
    })
  );
}

async function getResignationDetail(id) {
  const row = await prisma.resignationRequest.findUnique({
    where: { id },
    include: {
      employee: { include: { department: true } },
      exitInterview: true,
      assetClearances: true,
      settlement: true,
      exitHistory: { orderBy: { createdAt: 'desc' } }
    }
  });
  if (!row) throw fail('Resignation request not found.', 404);
  return clean(row);
}

async function submitResignation(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    let employeeId = input.employeeId;
    if (!isHrAdmin(auth) || !employeeId) {
      const emp = await resolveEmployeeForUser(auth.userId, tx);
      if (!emp) throw fail('Linked employee profile not found.', 422);
      employeeId = emp.id;
    }

    const row = await tx.resignationRequest.create({
      data: {
        employeeId,
        resignationDate: input.resignationDate,
        requestedLastDay: input.requestedLastDay,
        reason: input.reason,
        status: 'SUBMITTED'
      }
    });

    await tx.employeeExitHistory.create({
      data: {
        resignationId: row.id,
        employeeId,
        action: 'RESIGNATION_SUBMITTED',
        actorId: auth.userId,
        notes: input.reason
      }
    });

    await audit(tx, auth.userId, 'CREATE', 'ResignationRequest', row.id, null, { employeeId }, req);
    return clean(row);
  });
}

async function approveResignation(auth, id, body, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.resignationRequest.findUnique({ where: { id } });
    if (!before) throw fail('Resignation request not found.', 404);

    const updated = await tx.resignationRequest.update({
      where: { id },
      data: {
        status: body.status || 'NOTICE_PERIOD',
        approvedLastDay: body.approvedLastDay ? new Date(body.approvedLastDay) : before.requestedLastDay,
        hrRemarks: body.hrRemarks || before.hrRemarks
      }
    });

    await tx.employeeExitHistory.create({
      data: {
        resignationId: id,
        employeeId: before.employeeId,
        action: `STATUS_${updated.status}`,
        actorId: auth.userId,
        notes: body.hrRemarks || null
      }
    });

    await audit(tx, auth.userId, 'APPROVE', 'ResignationRequest', id, { status: before.status }, { status: updated.status }, req);
    return clean(updated);
  });
}

async function recordAssetClearance(auth, resignationId, input, req) {
  return prisma.$transaction(async (tx) => {
    const res = await tx.resignationRequest.findUnique({ where: { id: resignationId } });
    if (!res) throw fail('Resignation request not found.', 404);

    const item = await tx.assetClearance.create({
      data: {
        resignationId,
        ...input,
        clearedById: auth.userId,
        clearedAt: new Date()
      }
    });

    await tx.employeeExitHistory.create({
      data: {
        resignationId,
        employeeId: res.employeeId,
        action: 'ASSET_CLEARANCE_RECORDED',
        actorId: auth.userId,
        notes: `${input.assetName} (${input.status})`
      }
    });

    await audit(tx, auth.userId, 'CREATE', 'AssetClearance', item.id, null, input, req);
    return clean(item);
  });
}

async function updateSettlementCoordination(auth, resignationId, body, req) {
  return prisma.$transaction(async (tx) => {
    const res = await tx.resignationRequest.findUnique({ where: { id: resignationId } });
    if (!res) throw fail('Resignation request not found.', 404);

    const record = await tx.finalSettlementRecord.upsert({
      where: { resignationId },
      update: {
        status: body.status || 'PENDING_ACCOUNTS',
        notes: body.notes || null,
        updatedById: auth.userId
      },
      create: {
        resignationId,
        status: body.status || 'PENDING_ACCOUNTS',
        notes: body.notes || null,
        updatedById: auth.userId
      }
    });

    await tx.employeeExitHistory.create({
      data: {
        resignationId,
        employeeId: res.employeeId,
        action: `SETTLEMENT_${record.status}`,
        actorId: auth.userId,
        notes: body.notes || null
      }
    });

    await audit(tx, auth.userId, 'UPDATE', 'FinalSettlementRecord', record.id, null, record, req);
    return clean(record);
  });
}

async function listFormerEmployees() {
  return clean(
    await prisma.employee.findMany({
      where: { status: 'INACTIVE' },
      include: {
        department: { select: { name: true } },
        resignations: { orderBy: { createdAt: 'desc' }, take: 1 }
      },
      orderBy: { updatedAt: 'desc' }
    })
  );
}

module.exports = {
  listReviews,
  createReview,
  listGoals,
  createGoal,
  updateGoalProgress,
  listTraining,
  createTraining,
  listWarnings,
  createWarning,
  listRewards,
  createReward,
  listResignations,
  getResignationDetail,
  submitResignation,
  approveResignation,
  recordAssetClearance,
  updateSettlementCoordination,
  listFormerEmployees
};
