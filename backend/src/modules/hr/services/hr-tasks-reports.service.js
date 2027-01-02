'use strict';

const { prisma } = require('../../../config/prisma');
const { emitToModule, emitToUser } = require('../../realtime/socket');
const {
  audit,
  clean,
  fail,
  isHrAdmin,
  notifyUser,
  resolveEmployeeForUser
} = require('../hr.helpers');

// --- Employee Daily Tasks ---

async function getTasksSummary(auth) {
  const manager = isHrAdmin(auth) || auth.permissions.includes('hr.tasks.manage');
  const where = manager ? {} : { OR: [{ assigneeId: auth.userId }, { createdById: auth.userId }] };
  const now = new Date();

  const [total, completed, inProgress, pending, overdue] = await Promise.all([
    prisma.dailyTask.count({ where }),
    prisma.dailyTask.count({ where: { ...where, status: 'DONE' } }),
    prisma.dailyTask.count({ where: { ...where, status: 'IN_PROGRESS' } }),
    prisma.dailyTask.count({ where: { ...where, status: 'TODO' } }),
    prisma.dailyTask.count({
      where: {
        ...where,
        status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] },
        dueAt: { lt: now }
      }
    })
  ]);

  return { total, completed, inProgress, pending, overdue };
}

async function listTasks(auth, query = {}) {
  const manager = isHrAdmin(auth) || auth.permissions.includes('hr.tasks.manage');
  const where = manager ? {} : { OR: [{ assigneeId: auth.userId }, { createdById: auth.userId }] };

  if (query.employeeId) {
    if (!manager) throw fail('Only HR or task managers can view another employee task list.', 403);
    const employee = await prisma.employee.findUnique({ where: { id: String(query.employeeId) }, select: { userId: true } });
    if (!employee) throw fail('Employee not found.', 404);
    if (!employee.userId) return [];
    where.assigneeId = employee.userId;
  }
  if (query.status) where.status = String(query.status);
  if (query.priority) where.priority = String(query.priority);
  if (query.departmentId) where.departmentId = String(query.departmentId);

  const rows = await prisma.dailyTask.findMany({
    where,
    include: {
      assignee: {
        select: {
          id: true,
          fullName: true,
          email: true,
          employee: { select: { id: true, employeeCode: true } }
        }
      },
      department: { select: { id: true, name: true, code: true } },
      _count: { select: { comments: true, attachments: true } }
    },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
    take: 500
  });

  return clean(rows);
}

async function getTaskDetail(auth, taskId) {
  const task = await prisma.dailyTask.findUnique({
    where: { id: taskId },
    include: {
      assignee: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true } },
      department: true,
      comments: { orderBy: { createdAt: 'asc' } },
      attachments: { orderBy: { createdAt: 'desc' } },
      activities: { orderBy: { createdAt: 'desc' } }
    }
  });
  if (!task) throw fail('Task not found.', 404);
  const manager = isHrAdmin(auth) || auth.permissions.includes('hr.tasks.manage');
  if (!manager && task.assigneeId !== auth.userId && task.createdById !== auth.userId) {
    throw fail('Insufficient permission to view this task.', 403);
  }
  return clean(task);
}

async function createTask(auth, input, req) {
  const created = await prisma.$transaction(async (tx) => {
    const task = await tx.dailyTask.create({
      data: { ...input, createdById: auth.userId },
      include: { assignee: true, department: true }
    });
    await tx.taskActivity.create({
      data: { taskId: task.id, actorId: auth.userId, action: 'CREATED', details: { title: task.title } }
    });
    if (task.assigneeId !== auth.userId) {
      await notifyUser(tx, task.assigneeId, 'TASK_ASSIGNED', 'New task assigned', task.title, { taskId: task.id });
    }
    await audit(tx, auth.userId, 'CREATE', 'DailyTask', task.id, null, { title: task.title }, req);
    return clean(task);
  });
  if (created.assigneeId) {
    emitToUser(created.assigneeId, 'hr:task:changed', { action: 'CREATED', taskId: created.id, title: created.title });
    if (created.assigneeId !== auth.userId) {
      emitToUser(created.assigneeId, 'notification:new', { type: 'TASK_ASSIGNED', title: 'New task assigned', message: created.title });
    }
  }
  emitToModule('hr', 'hr:task:changed', { action: 'CREATED', taskId: created.id });
  return created;
}

async function updateTask(auth, taskId, input, req) {
  const manager = isHrAdmin(auth) || auth.permissions.includes('hr.tasks.manage');
  const updated = await prisma.$transaction(async (tx) => {
    const before = await tx.dailyTask.findUnique({ where: { id: taskId } });
    if (!before) throw fail('Task not found.', 404);
    if (!manager && before.assigneeId !== auth.userId && before.createdById !== auth.userId) {
      throw fail('Insufficient permission to update this task.', 403);
    }

    const data = { ...input };
    if (input.status === 'DONE') data.completedAt = new Date();
    else if (input.status) data.completedAt = null;

    const after = await tx.dailyTask.update({ where: { id: taskId }, data });
    await tx.taskActivity.create({
      data: {
        taskId,
        actorId: auth.userId,
        action: 'UPDATED',
        details: { fromStatus: before.status, toStatus: after.status }
      }
    });
    if (after.assigneeId && after.assigneeId !== auth.userId && before.status !== after.status) {
      await notifyUser(
        tx,
        after.assigneeId,
        'TASK_UPDATED',
        'Task status updated',
        `${after.title} moved to ${after.status}`,
        { taskId }
      );
    }
    await audit(tx, auth.userId, 'UPDATE', 'DailyTask', taskId, { status: before.status }, { status: after.status }, req);
    return clean(after);
  });
  if (updated.assigneeId) {
    emitToUser(updated.assigneeId, 'hr:task:changed', { action: 'UPDATED', taskId: updated.id, status: updated.status });
  }
  emitToModule('hr', 'hr:task:changed', { action: 'UPDATED', taskId: updated.id, status: updated.status });
  return updated;
}

async function addTaskComment(auth, taskId, body) {
  const task = await prisma.dailyTask.findUnique({ where: { id: taskId }, select: { id: true, assigneeId: true, createdById: true, title: true } });
  if (!task) throw fail('Task not found.', 404);
  const manager = isHrAdmin(auth) || auth.permissions.includes('hr.tasks.manage');
  if (!manager && task.assigneeId !== auth.userId && task.createdById !== auth.userId) {
    throw fail('Insufficient permission to comment on this task.', 403);
  }
  const comment = await prisma.taskComment.create({
    data: { taskId, authorId: auth.userId, body }
  });
  await prisma.taskActivity.create({
    data: { taskId, actorId: auth.userId, action: 'COMMENTED' }
  });
  return clean(comment);
}

// --- Daily Work Reports & Reviews ---

async function listWorkReports(auth, query = {}) {
  const canReview = isHrAdmin(auth) || auth.permissions.includes('hr.tasks.review') || auth.permissions.includes('hr.tasks.manage');
  const where = {};
  if (query.employeeId && !canReview) throw fail('Only HR or task managers can view another employee daily reports.', 403);
  if (!canReview) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return [];
    where.employeeId = emp.id;
  } else if (query.employeeId) {
    where.employeeId = String(query.employeeId);
  }

  const employeeFilter = {};
  if (query.departmentId) {
    employeeFilter.departmentId = String(query.departmentId);
  } else if (query.departmentIds) {
    const ids = String(query.departmentIds)
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    if (ids.length) employeeFilter.departmentId = { in: ids };
  }
  if (query.search && String(query.search).trim()) {
    const q = String(query.search).trim();
    employeeFilter.OR = [
      { fullName: { contains: q, mode: 'insensitive' } },
      { employeeCode: { contains: q, mode: 'insensitive' } }
    ];
  }
  if (Object.keys(employeeFilter).length > 0) {
    where.employee = employeeFilter;
  }

  if (query.date) {
    const d = new Date(`${String(query.date).slice(0, 10)}T00:00:00.000Z`);
    const next = new Date(d);
    next.setUTCDate(next.getUTCDate() + 1);
    where.reportDate = { gte: d, lt: next };
  } else if (query.from || query.to) {
    where.reportDate = {};
    if (query.from) where.reportDate.gte = new Date(`${String(query.from).slice(0, 10)}T00:00:00.000Z`);
    if (query.to) {
      const end = new Date(`${String(query.to).slice(0, 10)}T00:00:00.000Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      where.reportDate.lt = end;
    }
  }

  const sortOrder = String(query.sort || '').toLowerCase() === 'oldest' ? 'asc' : 'desc';

  return clean(
    await prisma.dailyReport.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            designation: true,
            designationRef: { select: { id: true, title: true } },
            department: { select: { id: true, code: true, name: true } }
          }
        },
        items: true,
        reviews: { orderBy: { createdAt: 'desc' } }
      },
      orderBy: [{ reportDate: sortOrder }, { updatedAt: sortOrder }],
      take: 250
    })
  );
}

async function getWorkReportDetail(auth, reportId) {
  const report = await prisma.dailyReport.findUnique({
    where: { id: reportId },
    include: {
      employee: {
        select: {
          id: true,
          userId: true,
          employeeCode: true,
          fullName: true,
          email: true,
          designation: true,
          designationRef: { select: { id: true, title: true } },
          department: { select: { id: true, code: true, name: true } }
        }
      },
      items: true,
      reviews: {
        include: { reviewer: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'desc' }
      }
    }
  });
  if (!report) throw fail('Work report not found.', 404);
  const canReview = isHrAdmin(auth) || auth.permissions.includes('hr.tasks.review') || auth.permissions.includes('hr.tasks.manage');
  if (!canReview && report.employee?.userId !== auth.userId) {
    throw fail('Insufficient permission to view this daily work entry.', 403);
  }
  return clean(report);
}

async function submitWorkReport(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const emp = await resolveEmployeeForUser(auth.userId, tx);
    if (!emp) throw fail('Linked employee profile not found.', 422);

    const report = await tx.dailyReport.upsert({
      where: {
        employeeId_reportDate: {
          employeeId: emp.id,
          reportDate: input.reportDate
        }
      },
      create: {
        employeeId: emp.id,
        reportDate: input.reportDate,
        summary: input.summary,
        blockers: null,
        hours: null,
        status: 'SUBMITTED',
        items: input.items?.length ? { create: input.items } : undefined
      },
      update: {
        summary: input.summary,
        blockers: null,
        hours: null,
        status: 'SUBMITTED',
        items: input.items?.length ? { deleteMany: {}, create: input.items } : undefined
      },
      include: { items: true, employee: true }
    });

    await audit(tx, auth.userId, 'CREATE', 'DailyReport', report.id, null, { reportDate: input.reportDate }, req);
    return clean(report);
  });
}

async function reviewWorkReport(auth, reportId, status, remarks, req) {
  const { review, employeeUserId } = await prisma.$transaction(async (tx) => {
    const report = await tx.dailyReport.findUnique({
      where: { id: reportId },
      include: { employee: true }
    });
    if (!report) throw fail('Work report not found.', 404);

    const rev = await tx.taskReview.create({
      data: {
        reportId,
        reviewerId: auth.userId,
        status,
        remarks: remarks || null
      }
    });

    await tx.dailyReport.update({
      where: { id: reportId },
      data: { status }
    });

    await notifyUser(
      tx,
      report.employee.userId,
      'WORK_REPORT_REVIEWED',
      status === 'REVIEWED' ? 'Daily report reviewed' : 'Update requested on daily report',
      remarks || `Your daily report was marked ${status}.`,
      { reportId }
    );

    await audit(tx, auth.userId, 'UPDATE', 'DailyReport', reportId, { status: report.status }, { status }, req);
    return { review: clean(rev), employeeUserId: report.employee.userId };
  });
  if (employeeUserId) {
    emitToUser(employeeUserId, 'hr:work-report:reviewed', { reportId, status });
    emitToUser(employeeUserId, 'notification:new', {
      type: 'WORK_REPORT_REVIEWED',
      title: status === 'REVIEWED' ? 'Daily report reviewed' : 'Update requested on daily report'
    });
  }
  emitToModule('hr', 'hr:work-report:reviewed', { reportId, status });
  return review;
}

// --- Reports & Settings ---

async function getHrReport(kind, query = {}) {
  if (kind === 'employee-strength') {
    const [total, active, onLeave, inactive] = await Promise.all([
      prisma.employee.count(),
      prisma.employee.count({ where: { status: 'ACTIVE' } }),
      prisma.employee.count({ where: { status: 'ON_LEAVE' } }),
      prisma.employee.count({ where: { status: 'INACTIVE' } })
    ]);
    return { total, active, onLeave, inactive };
  }

  if (kind === 'department-wise') {
    return clean(
      await prisma.department.findMany({
        select: { id: true, code: true, name: true, _count: { select: { employees: true } } },
        orderBy: { name: 'asc' }
      })
    );
  }

  if (kind === 'leaves') {
    return clean(
      await prisma.leaveRequest.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { totalDays: true }
      })
    );
  }

  if (kind === 'payroll-summary') {
    return clean(
      await prisma.payrollRun.findMany({
        include: { payrollPeriod: true },
        orderBy: { createdAt: 'desc' },
        take: 24
      })
    );
  }

  return clean(await prisma.employee.findMany({ include: { department: true }, take: 200 }));
}

async function listNotifications(auth) {
  const [items, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: 'desc' },
      take: 50
    }),
    prisma.notification.count({ where: { userId: auth.userId, readAt: null } })
  ]);
  return { items: clean(items), unreadCount };
}

async function markAllNotificationsRead(auth) {
  await prisma.notification.updateMany({
    where: { userId: auth.userId, readAt: null },
    data: { readAt: new Date() }
  });
  return { message: 'All notifications marked as read.' };
}

async function listSettings() {
  const [leavePolicies, docCategories, hrSettings] = await Promise.all([
    prisma.leavePolicy.findMany({ include: { rules: { include: { leaveType: true } } } }),
    prisma.documentCategory.findMany({ orderBy: { name: 'asc' } }),
    prisma.hrSetting.findMany({ orderBy: { key: 'asc' } })
  ]);
  return clean({ leavePolicies, docCategories, hrSettings });
}

async function upsertSetting(auth, key, value, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.hrSetting.upsert({
      where: { key },
      update: { value, updatedById: auth.userId },
      create: { key, value, updatedById: auth.userId }
    });
    await audit(tx, auth.userId, 'UPDATE', 'HrSetting', row.id, null, { key }, req);
    return clean(row);
  });
}

module.exports = {
  getTasksSummary,
  listTasks,
  getTaskDetail,
  createTask,
  updateTask,
  addTaskComment,
  listWorkReports,
  getWorkReportDetail,
  submitWorkReport,
  reviewWorkReport,
  getHrReport,
  listNotifications,
  markAllNotificationsRead,
  listSettings,
  upsertSetting,
  listSalesDailyWorkLogsForHr,
  getSalesDailyWorkLogDetailForHr
};

async function listSalesDailyWorkLogsForHr(auth, query = {}) {
  const canViewAll =
    isHrAdmin(auth) ||
    auth.permissions.includes('hr.tasks.view') ||
    auth.permissions.includes('hr.tasks.review') ||
    auth.permissions.includes('hr.tasks.manage');
  if (!canViewAll) {
    throw fail('Insufficient permission to view Sales daily work logs.', 403);
  }

  const rawPage = Number(query.page);
  const rawSize = Number(query.pageSize);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isSafeInteger(rawSize) && rawSize > 0 ? Math.min(rawSize, 250) : 100;

  const where = {};
  if (query.employeeId) where.employeeId = String(query.employeeId);

  if (query.date) {
    where.workDate = new Date(`${String(query.date).slice(0, 10)}T00:00:00.000Z`);
  } else if (query.from || query.to) {
    where.workDate = {};
    if (query.from) where.workDate.gte = new Date(`${String(query.from).slice(0, 10)}T00:00:00.000Z`);
    if (query.to) where.workDate.lte = new Date(`${String(query.to).slice(0, 10)}T00:00:00.000Z`);
  }

  if (query.search && String(query.search).trim()) {
    const q = String(query.search).trim();
    where.OR = [
      { description: { contains: q, mode: 'insensitive' } },
      { employee: { fullName: { contains: q, mode: 'insensitive' } } },
      { employee: { employeeCode: { contains: q, mode: 'insensitive' } } }
    ];
  }

  const sortOrder = String(query.sort || '').toLowerCase() === 'oldest' ? 'asc' : 'desc';

  const [items, total] = await prisma.$transaction([
    prisma.salesDailyWorkLog.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            designation: true,
            designationRef: { select: { id: true, title: true } },
            department: { select: { id: true, code: true, name: true } }
          }
        }
      },
      orderBy: [{ workDate: sortOrder }, { createdAt: sortOrder }],
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.salesDailyWorkLog.count({ where })
  ]);

  return clean({
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    }
  });
}

async function getSalesDailyWorkLogDetailForHr(auth, id) {
  const canViewAll =
    isHrAdmin(auth) ||
    auth.permissions.includes('hr.tasks.view') ||
    auth.permissions.includes('hr.tasks.review') ||
    auth.permissions.includes('hr.tasks.manage');
  if (!canViewAll) {
    throw fail('Insufficient permission to view Sales daily work log.', 403);
  }

  const log = await prisma.salesDailyWorkLog.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          email: true,
          designation: true,
          designationRef: { select: { id: true, title: true } },
          department: { select: { id: true, code: true, name: true } }
        }
      }
    }
  });
  if (!log) throw fail('Sales daily work log not found.', 404);
  return clean(log);
}
