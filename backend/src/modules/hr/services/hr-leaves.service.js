'use strict';

const { prisma } = require('../../../config/prisma');
const { emitToModule, emitToUser } = require('../../realtime/socket');
const {
  audit,
  buildPaginationMeta,
  clean,
  fail,
  isHrAdmin,
  notifyUser,
  parsePagination,
  resolveEmployeeForUser
} = require('../hr.helpers');

function countInclusiveDays(start, end) {
  const ms = new Date(end).setUTCHours(0, 0, 0, 0) - new Date(start).setUTCHours(0, 0, 0, 0);
  return Math.floor(ms / 86400000) + 1;
}

async function listLeaveTypes() {
  return clean(await prisma.leaveType.findMany({ orderBy: { name: 'asc' } }));
}

async function createLeaveType(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.leaveType.create({ data: input });
    await audit(tx, auth.userId, 'CREATE', 'LeaveType', row.id, null, input, req);
    return clean(row);
  });
}

async function updateLeaveType(auth, leaveTypeId, input, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.leaveType.findUnique({ where: { id: leaveTypeId } });
    if (!before) throw fail('Leave type not found.', 404);
    const after = await tx.leaveType.update({ where: { id: leaveTypeId }, data: input });
    await audit(tx, auth.userId, 'UPDATE', 'LeaveType', leaveTypeId, before, after, req);
    return clean(after);
  });
}

async function listLeaveRequests(auth, query = {}) {
  const { page, pageSize, skip } = parsePagination(query);
  const where = {};

  if (query.status) where.status = String(query.status);
  if (query.employeeId) where.employeeId = String(query.employeeId);
  if (query.departmentIds) {
    const ids = String(query.departmentIds).split(',').map((s) => s.trim()).filter(Boolean);
    if (ids.length) where.employee = { ...(where.employee || {}), departmentId: { in: ids } };
  } else if (query.departmentId) {
    where.employee = { ...(where.employee || {}), departmentId: String(query.departmentId) };
  }
  if (query.leaveTypeId) where.leaveTypeId = String(query.leaveTypeId);
  if (query.from && query.to) {
    where.startDate = { lte: new Date(query.to) };
    where.endDate = { gte: new Date(query.from) };
  } else if (query.from) {
    where.endDate = { gte: new Date(query.from) };
  } else if (query.to) {
    where.startDate = { lte: new Date(query.to) };
  }
  if (query.search) {
    const search = String(query.search).trim();
    where.employee = {
      ...(where.employee || {}),
      OR: [
        { fullName: { contains: search, mode: 'insensitive' } },
        { employeeCode: { contains: search, mode: 'insensitive' } }
      ]
    };
  }
  if (!isHrAdmin(auth)) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return { items: [], pagination: buildPaginationMeta(page, pageSize, 0) };
    where.employeeId = emp.id;
  }

  const [items, total] = await prisma.$transaction([
    prisma.leaveRequest.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { id: true, name: true } }
          }
        },
        leaveType: true,
        approvals: { orderBy: { createdAt: 'desc' } }
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: pageSize
    }),
    prisma.leaveRequest.count({ where })
  ]);

  return { items: clean(items), pagination: buildPaginationMeta(page, pageSize, total) };
}

async function getLeaveDetail(auth, leaveId) {
  const row = await prisma.leaveRequest.findUnique({
    where: { id: leaveId },
    include: {
      employee: {
        include: {
          department: true,
          leaveRequests: {
            where: { id: { not: leaveId } },
            include: { leaveType: true },
            orderBy: { createdAt: 'desc' },
            take: 10
          }
        }
      },
      leaveType: true,
      approvals: { orderBy: { createdAt: 'desc' } }
    }
  });
  if (!row) throw fail('Leave request not found.', 404);
  if (!isHrAdmin(auth) && row.employee.userId !== auth.userId) {
    throw fail('Insufficient permission to view this leave request.', 403);
  }
  return clean(row);
}

async function submitLeaveRequest(auth, input, req) {
  if (input.endDate < input.startDate) {
    throw fail('End date cannot be earlier than start date.', 422);
  }
  const totalDays = countInclusiveDays(input.startDate, input.endDate);
  if (totalDays <= 0) throw fail('Invalid leave duration.', 422);

  return prisma.$transaction(async (tx) => {
    let targetEmployeeId = input.employeeId;
    if (!isHrAdmin(auth) || !targetEmployeeId) {
      const emp = await resolveEmployeeForUser(auth.userId, tx);
      if (!emp) throw fail('No linked employee profile found for your account.', 422);
      targetEmployeeId = emp.id;
    }

    const leaveType = await tx.leaveType.findFirst({
      where: { id: input.leaveTypeId, isActive: true }
    });
    if (!leaveType) throw fail('Active leave type not found.', 422);

    const overlap = await tx.leaveRequest.findFirst({
      where: {
        employeeId: targetEmployeeId,
        status: { in: ['PENDING', 'APPROVED', 'INFO_REQUESTED'] },
        startDate: { lte: input.endDate },
        endDate: { gte: input.startDate }
      }
    });
    if (overlap) throw fail('Overlapping leave request already exists for these dates.', 409);

    const year = input.startDate.getUTCFullYear();
    let balance = await tx.employeeLeaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_year: {
          employeeId: targetEmployeeId,
          leaveTypeId: input.leaveTypeId,
          year
        }
      }
    });

    if (!balance) {
      balance = await tx.employeeLeaveBalance.create({
        data: {
          employeeId: targetEmployeeId,
          leaveTypeId: input.leaveTypeId,
          year,
          allocated: leaveType.defaultAnnualDays,
          used: 0,
          pending: 0,
          available: leaveType.defaultAnnualDays
        }
      });
    }

    if (Number(balance.available) < totalDays) {
      throw fail(`Insufficient leave balance. Available: ${balance.available} days.`, 422);
    }

    const request = await tx.leaveRequest.create({
      data: {
        employeeId: targetEmployeeId,
        leaveTypeId: input.leaveTypeId,
        startDate: input.startDate,
        endDate: input.endDate,
        totalDays,
        reason: input.reason,
        documentPath: input.documentPath || null,
        status: 'PENDING'
      },
      include: { employee: true, leaveType: true }
    });

    await tx.employeeLeaveBalance.update({
      where: { id: balance.id },
      data: {
        pending: { increment: totalDays },
        available: { decrement: totalDays }
      }
    });

    await audit(tx, auth.userId, 'CREATE', 'LeaveRequest', request.id, null, { totalDays, leaveTypeId: input.leaveTypeId }, req);
    return clean(request);
  });
}

async function decideLeaveRequest(auth, leaveId, decision, remarks, req) {
  const { updated, employeeUserId, leaveTypeName, days } = await prisma.$transaction(async (tx) => {
    const reqRow = await tx.leaveRequest.findUnique({
      where: { id: leaveId },
      include: { employee: true, leaveType: true }
    });
    if (!reqRow) throw fail('Leave request not found.', 404);
    if (!['PENDING', 'INFO_REQUESTED'].includes(reqRow.status)) {
      throw fail('Only pending or info-requested leave requests can be updated.', 409);
    }

    const year = reqRow.startDate.getUTCFullYear();
    const balance = await tx.employeeLeaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_year: {
          employeeId: reqRow.employeeId,
          leaveTypeId: reqRow.leaveTypeId,
          year
        }
      }
    });

    const d = Number(reqRow.totalDays);

    if (decision === 'APPROVED') {
      if (balance) {
        await tx.employeeLeaveBalance.update({
          where: { id: balance.id },
          data: {
            pending: { decrement: d },
            used: { increment: d }
          }
        });
      }
      await tx.leaveBalanceTransaction.create({
        data: {
          employeeId: reqRow.employeeId,
          leaveTypeId: reqRow.leaveTypeId,
          year,
          type: 'DEBIT',
          days: d,
          reason: `Leave approved (${reqRow.leaveType.name})`,
          referenceId: reqRow.id,
          createdById: auth.userId
        }
      });
    } else if (decision === 'REJECTED') {
      if (balance) {
        await tx.employeeLeaveBalance.update({
          where: { id: balance.id },
          data: {
            pending: { decrement: d },
            available: { increment: d }
          }
        });
      }
    }

    const upd = await tx.leaveRequest.update({
      where: { id: leaveId },
      data: {
        status: decision,
        hrRemarks: remarks || reqRow.hrRemarks
      }
    });

    await tx.leaveApproval.create({
      data: {
        leaveRequestId: leaveId,
        reviewerId: auth.userId,
        decision,
        remarks: remarks || null
      }
    });

    await notifyUser(
      tx,
      reqRow.employee.userId,
      `LEAVE_${decision}`,
      `Leave request ${decision.toLowerCase().replace('_', ' ')}`,
      `Your ${reqRow.leaveType.name} request (${d} days) was updated to ${decision}.`,
      { leaveRequestId: leaveId }
    );

    await audit(
      tx,
      auth.userId,
      decision === 'APPROVED' ? 'APPROVE' : decision === 'REJECTED' ? 'REJECT' : 'UPDATE',
      'LeaveRequest',
      leaveId,
      { status: reqRow.status },
      { status: decision },
      req
    );

    return {
      updated: clean(upd),
      employeeUserId: reqRow.employee.userId,
      leaveTypeName: reqRow.leaveType.name,
      days: d
    };
  });
  if (employeeUserId) {
    emitToUser(employeeUserId, 'hr:leave:changed', { leaveId, status: decision });
    emitToUser(employeeUserId, 'notification:new', {
      type: `LEAVE_${decision}`,
      title: `Leave request ${decision.toLowerCase().replace('_', ' ')}`,
      message: `${leaveTypeName} (${days} days)`
    });
  }
  emitToModule('hr', 'hr:leave:changed', { leaveId, status: decision });
  return updated;
}

async function getLeaveSummary(auth) {
  const where = {};
  if (!isHrAdmin(auth)) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return { total: 0, pending: 0, approved: 0, rejected: 0 };
    where.employeeId = emp.id;
  }
  const [total, pending, approved, rejected] = await Promise.all([
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.count({ where: { ...where, status: 'PENDING' } }),
    prisma.leaveRequest.count({ where: { ...where, status: 'APPROVED' } }),
    prisma.leaveRequest.count({ where: { ...where, status: 'REJECTED' } })
  ]);
  return { total, pending, approved, rejected };
}

async function listLeaveBalances(auth, query = {}) {
  const year = Number(query.year) || new Date().getUTCFullYear();
  const where = { year };
  if (!isHrAdmin(auth)) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return [];
    where.employeeId = emp.id;
  } else if (query.employeeId) {
    where.employeeId = String(query.employeeId);
  }

  const rows = await prisma.employeeLeaveBalance.findMany({
    where,
    include: {
      employee: { select: { id: true, employeeCode: true, fullName: true } },
      leaveType: true
    },
    orderBy: [{ employee: { fullName: 'asc' } }]
  });
  return clean(rows);
}

async function exportLeaveRequests(auth, query = {}) {
  const { items } = await listLeaveRequests(auth, { ...query, page: 1, pageSize: 5000 });
  return items;
}

module.exports = {
  listLeaveTypes,
  createLeaveType,
  updateLeaveType,
  listLeaveRequests,
  exportLeaveRequests,
  getLeaveSummary,
  getLeaveDetail,
  submitLeaveRequest,
  decideLeaveRequest,
  listLeaveBalances
};
