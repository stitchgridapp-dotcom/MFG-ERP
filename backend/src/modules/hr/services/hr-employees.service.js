'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { prisma } = require('../../../config/prisma');
const { env } = require('../../../config/env');
const { supabaseAdmin } = require('../../../config/supabase');
const { createSignedDownloadUrl } = require('../../../services/storage.service');
const { createInvitation, revokeInvitation } = require('../../auth/auth-actions.service');
const {
  audit,
  buildPaginationMeta,
  clean,
  fail,
  isHrAdmin,
  notifyUser,
  parsePagination
} = require('../hr.helpers');

const SORTABLE_FIELDS = new Set(['createdAt', 'fullName', 'employeeCode', 'joinDate', 'status']);

async function listEmployees(auth, query = {}) {
  const { page, pageSize, skip } = parsePagination(query);
  const where = {};

  if (query.search) {
    const q = String(query.search).trim();
    where.OR = [
      { fullName: { contains: q, mode: 'insensitive' } },
      { employeeCode: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } }
    ];
  }
  if (query.departmentId) where.departmentId = String(query.departmentId);
  if (query.designationId) where.designationId = String(query.designationId);
  if (query.status) where.status = String(query.status);

  const sortBy = SORTABLE_FIELDS.has(query.sortBy) ? query.sortBy : 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

  const [items, total] = await prisma.$transaction([
    prisma.employee.findMany({
      where,
      include: {
        department: { select: { id: true, code: true, name: true } },
        designationRef: { select: { id: true, code: true, title: true } },
        reportsTo: { select: { id: true, fullName: true, employeeCode: true } },
        user: { select: { id: true, email: true, status: true } }
      },
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: pageSize
    }),
    prisma.employee.count({ where })
  ]);

  return {
    items: clean(items),
    pagination: buildPaginationMeta(page, pageSize, total)
  };
}

async function getEmployeeProfile(auth, employeeId) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      department: true,
      designationRef: true,
      reportsTo: { select: { id: true, fullName: true, employeeCode: true, designation: true } },
      directReports: { select: { id: true, fullName: true, employeeCode: true, designation: true } },
      user: {
        select: {
          id: true,
          email: true,
          status: true,
          lastLoginAt: true,
          userRoles: { select: { role: { select: { id: true, name: true } } } }
        }
      },
      emergencyContacts: true,
      employmentHistory: { orderBy: { effectiveDate: 'desc' } },
      leaveBalances: { include: { leaveType: true } },
      leaveRequests: { include: { leaveType: true }, orderBy: { createdAt: 'desc' }, take: 15 },
      documents: { include: { category: true }, orderBy: { createdAt: 'desc' } },
      performanceReviews: { orderBy: { createdAt: 'desc' }, take: 10 },
      performanceGoals: { orderBy: { createdAt: 'desc' }, take: 10 },
      warnings: { orderBy: { issuedAt: 'desc' } },
      rewards: { orderBy: { awardedAt: 'desc' } }
    }
  });

  if (!employee) throw fail('Employee not found.', 404);

  const isSelf = employee.userId === auth.userId;
  const canViewSalary =
    auth.permissions.includes('*') || auth.permissions.includes('hr.employees.salary.view');

  if (!isHrAdmin(auth) && !isSelf) {
    // Non-HR users can only inspect their own full profile unless permitted
    throw fail('Insufficient permission to view this employee profile.', 403);
  }

  let salaryAssignment = null;
  if (canViewSalary) {
    salaryAssignment = await prisma.employeeSalaryAssignment.findFirst({
      where: { employeeId, isCurrent: true },
      include: { salaryStructure: true }
    });
  }

  const uploaderIds = [...new Set((employee.documents || []).map((d) => d.uploadedById).filter(Boolean))];
  const uploaders = uploaderIds.length
    ? await prisma.user.findMany({
        where: { id: { in: uploaderIds } },
        select: {
          id: true,
          fullName: true,
          userRoles: { select: { role: { select: { name: true } } } },
          employee: { select: { designation: true } }
        }
      })
    : [];
  const uploaderMap = new Map(uploaders.map((u) => [u.id, u]));

  const hydratedDocuments = await Promise.all(
    (employee.documents || []).map(async (doc) => {
      const up = uploaderMap.get(doc.uploadedById);
      const rawRole = up?.employee?.designation || up?.userRoles?.[0]?.role?.name || 'Employee';
      const uploadedByRole = String(rawRole)
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());

      let thumbnailUrl = null;
      if (doc.storagePath && /^image\/(png|jpeg|jpg|webp)$/i.test(String(doc.mimeType || ''))) {
        try {
          const signed = await createSignedDownloadUrl(doc.storagePath, 300);
          thumbnailUrl = signed.signedUrl || null;
        } catch {
          thumbnailUrl = null;
        }
      }

      return {
        ...doc,
        uploadedByName: up?.fullName || employee.fullName,
        uploadedByRole,
        thumbnailUrl
      };
    })
  );

  return clean({ ...employee, documents: hydratedDocuments, currentSalary: salaryAssignment });
}

async function createEmployee(auth, input, req) {
  // 1. Pre-transaction read-only checks & CPU-heavy password hashing so we never
  //    hold a PostgreSQL/PgBouncer interactive transaction open during bcrypt or lookups.
  const normalizedEmail = input.email ? input.email.toLowerCase() : null;
  if (input.setupAccount && !normalizedEmail) {
    throw fail('Work email is required to create a login account.', 422);
  }

  const [dept, designationRow, existingUser, existingEmp, defaultEmployeeRole] = await Promise.all([
    prisma.department.findFirst({
      where: { id: input.departmentId, isActive: true }
    }),
    input.designationId
      ? prisma.designation.findUnique({ where: { id: input.designationId } })
      : Promise.resolve(null),
    normalizedEmail
      ? prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } })
      : Promise.resolve(null),
    normalizedEmail
      ? prisma.employee.findFirst({ where: { email: normalizedEmail }, select: { id: true } })
      : Promise.resolve(null),
    input.setupAccount && !(input.roleIds && input.roleIds.length)
      ? prisma.role.findFirst({ where: { name: 'EMPLOYEE' }, select: { id: true } })
      : Promise.resolve(null)
  ]);

  if (!dept) throw fail('Active department not found.', 422);
  if (input.designationId && !designationRow) throw fail('Selected designation not found.', 422);
  if (existingUser && input.setupAccount) throw fail('A user account with this email already exists.', 409);
  if (existingEmp) throw fail('An employee with this email already exists.', 409);

  let passwordHash = null;
  let roleIdsToAssign = input.roleIds || [];
  if (input.setupAccount) {
    const rawPwd = input.initialPassword || crypto.randomBytes(24).toString('base64url');
    passwordHash = await bcrypt.hash(rawPwd, env.BCRYPT_ROUNDS);
    if (roleIdsToAssign.length === 0 && defaultEmployeeRole) {
      roleIdsToAssign = [defaultEmployeeRole.id];
    }
  }

  // 2. Atomic, fast interactive transaction using a single `tx` client
  const created = await prisma.$transaction(
    async (tx) => {
      let employeeCode = String(input.employeeCode || '').trim();
      if (!employeeCode) {
        const existingCodes = await tx.employee.findMany({
          where: { employeeCode: { startsWith: 'EMP-' } },
          select: { employeeCode: true }
        });
        const highestNumber = existingCodes.reduce((highest, row) => {
          const match = /^EMP-(\d+)$/i.exec(row.employeeCode || '');
          return match ? Math.max(highest, Number(match[1])) : highest;
        }, 100);
        employeeCode = `EMP-${highestNumber + 1}`;
      } else {
        const existingCode = await tx.employee.findUnique({
          where: { employeeCode },
          select: { id: true }
        });
        if (existingCode) throw fail('Employee ID already exists. Please retry employee creation.', 409);
      }

      let userId = null;
      if (input.setupAccount) {
        const user = await tx.user.create({
          data: {
            email: normalizedEmail,
            fullName: input.fullName,
            phone: input.phone || null,
            passwordHash,
            status: 'INVITED'
          }
        });
        userId = user.id;

        if (roleIdsToAssign.length) {
          await tx.userRole.createMany({
            data: roleIdsToAssign.map((roleId) => ({ userId, roleId })),
            skipDuplicates: true
          });
        }
      }

      const employee = await tx.employee.create({
        data: {
          employeeCode,
          fullName: input.fullName,
          email: normalizedEmail,
          phone: input.phone || null,
          designation: input.designation || designationRow?.title || null,
          designationId: input.designationId || null,
          departmentId: input.departmentId,
          reportsToId: input.reportsToId || null,
          employmentType: input.employmentType,
          dateOfBirth: input.dateOfBirth || null,
          gender: input.gender || null,
          address: input.address || null,
          permanentAddress: input.permanentAddress || null,
          workLocation: input.workLocation || null,
          joinDate: input.joinDate || new Date(),
          status: input.status,
          userId
        },
        include: { department: true, designationRef: true, user: { select: { id: true, email: true, status: true } } }
      });

      const followUpWrites = [
        tx.employeeEmploymentHistory.create({
          data: {
            employeeId: employee.id,
            eventType: 'JOINED',
            departmentName: dept.name,
            designation: input.designation || designationRow?.title || null,
            effectiveDate: input.joinDate || new Date(),
            notes: 'Initial employee onboarding',
            recordedById: auth.userId
          }
        }),
        audit(
          tx,
          auth.userId,
          'CREATE',
          'Employee',
          employee.id,
          null,
          { employeeCode: employee.employeeCode, fullName: employee.fullName, departmentId: employee.departmentId },
          req
        )
      ];

      if (input.emergencyContact) {
        followUpWrites.push(
          tx.employeeEmergencyContact.create({
            data: {
              employeeId: employee.id,
              ...input.emergencyContact
            }
          })
        );
      }

      if (input.salary) {
        const s = input.salary;
        const gross = Number(s.basicSalary) + Number(s.allowances) + Number(s.incentives) + Number(s.bonuses);
        const net = Math.max(0, gross - Number(s.deductions));
        followUpWrites.push(
          tx.employeeSalaryAssignment.create({
            data: {
              employeeId: employee.id,
              salaryStructureId: s.salaryStructureId || null,
              basicSalary: s.basicSalary,
              allowances: s.allowances,
              incentives: s.incentives,
              bonuses: s.bonuses,
              deductions: s.deductions,
              grossSalary: gross,
              netSalary: net,
              effectiveFrom: input.joinDate || new Date(),
              isCurrent: true,
              createdById: auth.userId
            }
          })
        );
      }

      if (userId) {
        followUpWrites.push(
          notifyUser(
            tx,
            auth.userId,
            'NEW_EMPLOYEE',
            'New employee added',
            `${employee.fullName} (${employee.employeeCode}) joined ${dept.name}.`,
            { employeeId: employee.id }
          )
        );
      }

      await Promise.all(followUpWrites);
      return employee;
    },
    { maxWait: 5000, timeout: 15000 }
  );

  let invitationSent = false;
  let invitationError = null;
  if (created.userId && input.sendInvitation) {
    try {
      await createInvitation(created.userId);
      invitationSent = true;
    } catch (err) {
      invitationError = err.message || 'Unable to send invitation email.';
    }
  }

  return clean({ ...created, invitationSent, invitationError });
}

async function updateEmployee(auth, employeeId, input, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.employee.findUnique({ where: { id: employeeId } });
    if (!before) throw fail('Employee not found.', 404);

    const { emergencyContact, salary, ...profileFields } = input;

    const after = await tx.employee.update({
      where: { id: employeeId },
      data: profileFields,
      include: { department: true, designationRef: true }
    });

    // Track field-level profile changes
    const trackedFields = ['fullName', 'email', 'phone', 'designation', 'departmentId', 'status'];
    for (const field of trackedFields) {
      if (profileFields[field] !== undefined && String(before[field] || '') !== String(after[field] || '')) {
        await tx.employeeProfileChange.create({
          data: {
            employeeId,
            fieldName: field,
            oldValue: before[field] ? String(before[field]) : null,
            newValue: after[field] ? String(after[field]) : null,
            changedById: auth.userId
          }
        });
      }
    }

    if (emergencyContact) {
      await tx.employeeEmergencyContact.deleteMany({ where: { employeeId } });
      await tx.employeeEmergencyContact.create({
        data: { employeeId, ...emergencyContact }
      });
    }

    if (salary) {
      const gross = Number(salary.basicSalary) + Number(salary.allowances) + Number(salary.incentives) + Number(salary.bonuses);
      const net = Math.max(0, gross - Number(salary.deductions));
      await tx.employeeSalaryAssignment.updateMany({
        where: { employeeId, isCurrent: true },
        data: { isCurrent: false, effectiveTo: new Date() }
      });
      await tx.employeeSalaryAssignment.create({
        data: {
          employeeId,
          salaryStructureId: salary.salaryStructureId || null,
          basicSalary: salary.basicSalary,
          allowances: salary.allowances,
          incentives: salary.incentives,
          bonuses: salary.bonuses,
          deductions: salary.deductions,
          grossSalary: gross,
          netSalary: net,
          effectiveFrom: new Date(),
          isCurrent: true,
          createdById: auth.userId
        }
      });
    }

    await audit(
      tx,
      auth.userId,
      'UPDATE',
      'Employee',
      employeeId,
      { fullName: before.fullName, status: before.status, departmentId: before.departmentId },
      { fullName: after.fullName, status: after.status, departmentId: after.departmentId },
      req
    );

    return clean(after);
  });
}

function resolveDateCutoff(range) {
  const key = String(range || '30d').toLowerCase();
  if (key === 'all') return null;
  const days = key === '7d' ? 7 : key === '90d' ? 90 : 30;
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

async function getWorkHistory(auth, employeeId, query = {}) {
  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      department: { select: { id: true, code: true, name: true } },
      designationRef: { select: { id: true, title: true } }
    }
  });
  if (!emp) throw fail('Employee not found.', 404);
  if (auth && !isHrAdmin(auth) && emp.userId !== auth.userId) {
    throw fail('Insufficient permission to view another employee work history.', 403);
  }

  const rangeKey = ['7d', '30d', '90d', 'all'].includes(String(query.range || '').toLowerCase())
    ? String(query.range).toLowerCase()
    : '30d';
  const cutoff = resolveDateCutoff(rangeKey);
  const now = new Date();

  const [employmentHistory, rawClients, dailyTasks] = await Promise.all([
    prisma.employeeEmploymentHistory.findMany({
      where: { employeeId },
      orderBy: { effectiveDate: 'desc' }
    }),
    emp.userId
      ? prisma.client.findMany({
          where: {
            isActive: true,
            ...(cutoff ? { createdAt: { gte: cutoff } } : {}),
            OR: [
              { assignedToId: emp.userId },
              { projects: { some: { OR: [{ assignedToId: emp.userId }, { createdById: emp.userId }] } } }
            ]
          },
          include: {
            projects: {
              where: { status: { not: 'CANCELLED' } },
              include: {
                stages: { orderBy: { sortOrder: 'asc' } },
                orders: {
                  where: { status: { not: 'CANCELLED' } },
                  orderBy: { createdAt: 'asc' }
                }
              },
              orderBy: { createdAt: 'desc' }
            },
            followUps: {
              orderBy: { scheduledAt: 'desc' },
              take: 15
            }
          },
          orderBy: { createdAt: 'desc' }
        })
      : Promise.resolve([]),
    emp.userId
      ? prisma.dailyTask.findMany({
          where: {
            assigneeId: emp.userId,
            status: { not: 'CANCELLED' },
            ...(cutoff ? { createdAt: { gte: cutoff } } : {})
          },
          orderBy: { createdAt: 'desc' }
        })
      : Promise.resolve([])
  ]);

  let totalProjects = 0;
  let totalOrders = 0;
  let totalStageTasks = 0;
  let completedStageTasks = 0;
  let pendingStageTasks = 0;
  let inProgressStageTasks = 0;
  let overdueProjects = 0;

  const formattedClients = rawClients.map((client) => {
    const clientCode = `MC-CL-${String(client.id).slice(0, 4).toUpperCase()}`;
    const updates = [];

    const formattedProjects = (client.projects || []).map((proj) => {
      const stages = proj.stages || [];
      const orders = proj.orders || [];
      totalProjects += 1;
      totalOrders += orders.length;

      const stageCount = stages.length;
      const compCount = stages.filter((s) => s.status === 'COMPLETED').length;
      const progCount = stages.filter((s) => s.status === 'IN_PROGRESS').length;
      const pendCount = stageCount - compCount;

      const pctSum = stages.reduce((sum, s) => {
        if (s.status === 'COMPLETED') return sum + 100;
        if (s.status === 'IN_PROGRESS') return sum + Math.max(1, Math.min(99, Number(s.progressPercent || 50)));
        return sum;
      }, 0);
      const progressPercent =
        proj.status === 'COMPLETED'
          ? 100
          : stageCount > 0
          ? Math.round(pctSum / stageCount)
          : 0;

      const allCompleted = (stageCount > 0 && compCount === stageCount) || proj.status === 'COMPLETED';
      const anyActive = progCount > 0 || compCount > 0;
      const derivedStatus = allCompleted ? 'Completed' : anyActive ? 'In Progress' : 'Pending';
      const currentStage = allCompleted
        ? 'Completed'
        : stages.find((s) => s.status === 'IN_PROGRESS')?.stageLabel ||
          stages.find((s) => s.status === 'PENDING')?.stageLabel ||
          'Pending';

      const isOverdue = Boolean(proj.deliveryDate && new Date(proj.deliveryDate) < now && !allCompleted);
      if (isOverdue) overdueProjects += 1;

      totalStageTasks += stageCount;
      completedStageTasks += compCount;
      inProgressStageTasks += progCount;
      pendingStageTasks += pendCount;

      stages.forEach((st) => {
        if (st.status !== 'PENDING') {
          updates.push({
            id: `stage-${st.id}`,
            date: st.completedAt || st.updatedAt || proj.updatedAt,
            title: `${proj.projectCode} · ${st.stageLabel}`,
            status: st.status === 'COMPLETED' ? 'Completed' : 'In Progress'
          });
        }
      });

      return {
        id: proj.id,
        projectCode: proj.projectCode,
        name: proj.name,
        category: proj.category || null,
        status: derivedStatus,
        progressPercent,
        currentStage,
        startDate: proj.createdAt,
        dueDate: proj.deliveryDate || orders[0]?.expectedDelivery || null,
        isOverdue,
        ordersCount: orders.length,
        orderNumbers: orders.map((o) => o.orderNumber),
        tasksCount: stageCount,
        completedCount: compCount,
        pendingCount: pendCount,
        inProgressCount: progCount,
        stages: stages.map((st) => ({
          id: st.id,
          stageKey: st.stageKey,
          stageLabel: st.stageLabel,
          sortOrder: st.sortOrder,
          status: st.status,
          progressPercent: st.progressPercent,
          completedAt: st.completedAt,
          notes: st.notes
        }))
      };
    });

    (client.followUps || []).forEach((fu) => {
      updates.push({
        id: `fu-${fu.id}`,
        date: fu.scheduledAt || fu.createdAt,
        title: fu.purpose,
        status: fu.status === 'COMPLETED' ? 'Completed' : 'Pending'
      });
    });

    updates.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    const cTasks = formattedProjects.reduce((s, p) => s + p.tasksCount, 0);
    const cCompleted = formattedProjects.reduce((s, p) => s + p.completedCount, 0);
    const cPending = formattedProjects.reduce((s, p) => s + p.pendingCount, 0);
    const cInProgress = formattedProjects.reduce((s, p) => s + p.inProgressCount, 0);
    const cOverdue = formattedProjects.filter((p) => p.isOverdue).length;
    const cOrders = formattedProjects.reduce((s, p) => s + p.ordersCount, 0);
    const cProgress =
      formattedProjects.length > 0
        ? Math.round(formattedProjects.reduce((s, p) => s + p.progressPercent, 0) / formattedProjects.length)
        : client.workflowStatus === 'COMPLETED'
        ? 100
        : 0;
    const cStatus =
      formattedProjects.length > 0 && formattedProjects.every((p) => p.status === 'Completed')
        ? 'Completed'
        : formattedProjects.some((p) => p.status === 'In Progress' || p.status === 'Completed')
        ? 'In Progress'
        : 'Pending';

    return {
      id: client.id,
      clientCode,
      name: client.name,
      contactPerson: client.contactPerson || client.name,
      status: cStatus,
      projectsCount: formattedProjects.length,
      ordersCount: cOrders,
      totalTasks: cTasks,
      completedTasks: cCompleted,
      pendingTasks: cPending,
      inProgressTasks: cInProgress,
      overdueCount: cOverdue,
      progressPercent: cProgress,
      projects: formattedProjects,
      recentUpdates: updates.slice(0, 8)
    };
  });

  const dtCompleted = dailyTasks.filter((t) => t.status === 'DONE').length;
  const dtOpen = dailyTasks.filter((t) => ['TODO', 'IN_PROGRESS', 'BLOCKED'].includes(t.status)).length;
  const dtOverdue = dailyTasks.filter(
    (t) => ['TODO', 'IN_PROGRESS', 'BLOCKED'].includes(t.status) && t.dueAt && new Date(t.dueAt) < now
  ).length;

  const searchTerm = String(query.search || '').trim().toLowerCase();
  const statusFilter = String(query.status || 'ALL').toUpperCase();
  const filteredClients = formattedClients.filter((c) => {
    const matchesSearch =
      !searchTerm ||
      c.name.toLowerCase().includes(searchTerm) ||
      c.clientCode.toLowerCase().includes(searchTerm);
    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'COMPLETED' && c.status === 'Completed') ||
      (statusFilter === 'IN_PROGRESS' && c.status === 'In Progress') ||
      (statusFilter === 'PENDING' && c.status === 'Pending');
    return matchesSearch && matchesStatus;
  });

  return clean({
    employee: {
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      designation: emp.designationRef?.title || emp.designation || 'Employee',
      departmentName: emp.department?.name || '—',
      departmentCode: emp.department?.code || '—',
      userId: emp.userId
    },
    range: rangeKey,
    summary: {
      totalClients: formattedClients.length,
      totalProjects,
      totalOrders,
      totalTasks: totalStageTasks + dailyTasks.length,
      completed: completedStageTasks + dtCompleted,
      pending: pendingStageTasks + dtOpen,
      inProgress: inProgressStageTasks,
      overdue: overdueProjects + dtOverdue
    },
    clients: filteredClients,
    employmentHistory
  });
}

async function sendEmployeeInvitation(employeeId) {
  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: { user: true }
  });
  if (!emp) throw fail('Employee not found.', 404);
  if (!emp.userId || !emp.user) {
    throw fail('Employee does not have a linked user account.', 422);
  }
  if (emp.user.status === 'ACTIVE') {
    throw fail('This employee account is already active.', 409);
  }
  await createInvitation(emp.userId);
  return { message: 'Invitation email sent.' };
}

async function getEmployeeInvitationStatus(employeeId) {
  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: { user: { select: { id: true, email: true, status: true, lastLoginAt: true } } }
  });
  if (!emp) throw fail('Employee not found.', 404);
  if (!emp.userId || !emp.user) {
    return { status: 'NONE', hasAccount: false, history: [] };
  }

  const tokens = await prisma.authActionToken.findMany({
    where: { userId: emp.userId, purpose: 'EMPLOYEE_INVITATION' },
    select: { id: true, createdAt: true, expiresAt: true, usedAt: true },
    orderBy: { createdAt: 'desc' },
    take: 10
  });

  const latest = tokens[0] || null;
  const now = new Date();
  let status = 'NONE';
  if (emp.user.status === 'ACTIVE') {
    status = 'ACCEPTED';
  } else if (latest) {
    if (!latest.usedAt && latest.expiresAt > now) status = 'PENDING';
    else if (!latest.usedAt && latest.expiresAt <= now) status = 'EXPIRED';
    else if (latest.usedAt) status = 'REVOKED';
  }

  const history = tokens.map((t) => {
    let itemStatus = 'PENDING';
    if (emp.user.status === 'ACTIVE' && t.usedAt) itemStatus = 'ACCEPTED';
    else if (t.usedAt) itemStatus = 'REVOKED';
    else if (t.expiresAt <= now) itemStatus = 'EXPIRED';
    return {
      id: t.id,
      sentAt: t.createdAt,
      expiresAt: t.expiresAt,
      usedAt: t.usedAt,
      status: itemStatus
    };
  });

  return clean({
    hasAccount: true,
    userStatus: emp.user.status,
    email: emp.user.email,
    status,
    lastSentAt: latest?.createdAt || null,
    expiresAt: latest?.expiresAt || null,
    history
  });
}

async function revokeEmployeeInvitation(auth, employeeId) {
  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: { user: { select: { id: true, status: true } } }
  });
  if (!emp || !emp.userId) throw fail('Employee does not have an invited user account.', 404);
  if (emp.user?.status === 'ACTIVE') throw fail('Cannot revoke an already active account.', 409);
  const res = await revokeInvitation(emp.userId, auth.userId);
  return { message: 'Invitation revoked.', ...res };
}

async function deactivateEmployee(auth, employeeId, req) {
  const result = await prisma.$transaction(async (tx) => {
    const emp = await tx.employee.findUnique({
      where: { id: employeeId },
      include: {
        department: { select: { name: true } },
        user: { select: { id: true, status: true, supabaseAuthId: true } }
      }
    });
    if (!emp) throw fail('Employee not found.', 404);
    if (emp.status === 'INACTIVE') throw fail('Employee is already inactive.', 409);

    const updated = await tx.employee.update({
      where: { id: employeeId },
      data: { status: 'INACTIVE' },
      include: { department: true, designationRef: true }
    });

    if (emp.userId) {
      await tx.user.update({
        where: { id: emp.userId },
        data: { status: 'DISABLED' }
      });
      await tx.refreshSession.updateMany({
        where: { userId: emp.userId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
      await tx.authActionToken.updateMany({
        where: { userId: emp.userId, usedAt: null },
        data: { usedAt: new Date() }
      });
    }

    await tx.employeeEmploymentHistory.create({
      data: {
        employeeId,
        eventType: 'DEACTIVATED',
        departmentName: emp.department?.name || null,
        designation: emp.designation || null,
        effectiveDate: new Date(),
        notes: 'Employee deactivated and login access revoked',
        recordedById: auth.userId
      }
    });

    await audit(
      tx,
      auth.userId,
      'UPDATE',
      'Employee',
      employeeId,
      { status: emp.status, userStatus: emp.user?.status || null },
      { event: 'DEACTIVATE', status: 'INACTIVE', userStatus: emp.userId ? 'DISABLED' : null },
      req
    );

    return { updated, supabaseAuthId: emp.user?.supabaseAuthId || null };
  });

  if (result.supabaseAuthId && supabaseAdmin) {
    await supabaseAdmin.auth.admin
      .updateUserById(result.supabaseAuthId, { ban_duration: '876000h' })
      .catch(() => {});
  }

  return clean(result.updated);
}

async function reactivateEmployee(auth, employeeId, req) {
  const result = await prisma.$transaction(async (tx) => {
    const emp = await tx.employee.findUnique({
      where: { id: employeeId },
      include: {
        department: { select: { name: true } },
        user: { select: { id: true, status: true, supabaseAuthId: true } }
      }
    });
    if (!emp) throw fail('Employee not found.', 404);
    if (emp.status === 'ACTIVE') throw fail('Employee is already active.', 409);

    const updated = await tx.employee.update({
      where: { id: employeeId },
      data: { status: 'ACTIVE' },
      include: { department: true, designationRef: true }
    });

    if (emp.userId && emp.user?.status === 'DISABLED') {
      await tx.user.update({
        where: { id: emp.userId },
        data: { status: 'ACTIVE' }
      });
    }

    await tx.employeeEmploymentHistory.create({
      data: {
        employeeId,
        eventType: 'REACTIVATED',
        departmentName: emp.department?.name || null,
        designation: emp.designation || null,
        effectiveDate: new Date(),
        notes: 'Employee reactivated',
        recordedById: auth.userId
      }
    });

    await audit(
      tx,
      auth.userId,
      'UPDATE',
      'Employee',
      employeeId,
      { status: emp.status, userStatus: emp.user?.status || null },
      { event: 'REACTIVATE', status: 'ACTIVE', userStatus: emp.userId ? 'ACTIVE' : null },
      req
    );

    return { updated, supabaseAuthId: emp.user?.supabaseAuthId || null };
  });

  if (result.supabaseAuthId && supabaseAdmin) {
    await supabaseAdmin.auth.admin
      .updateUserById(result.supabaseAuthId, { ban_duration: 'none' })
      .catch(() => {});
  }

  return clean(result.updated);
}

function canPermanentlyDeleteEmployee(auth) {
  const roles = auth?.roles || [];
  const perms = auth?.permissions || [];
  return (
    perms.includes('*') ||
    perms.includes('hr.employees.delete') ||
    roles.includes('OWNER') ||
    roles.includes('ADMIN')
  );
}

async function permanentlyDeleteEmployee(auth, employeeId, input = {}, req) {
  if (!canPermanentlyDeleteEmployee(auth)) {
    throw fail('Only the Owner or authorized administrators can permanently delete an employee.', 403);
  }

  const emp = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      user: { select: { id: true, email: true, supabaseAuthId: true } },
      _count: {
        select: {
          payroll: true,
          payrollRecords: true,
          payslips: true,
          salaryAssignments: true,
          documents: true,
          leaveRequests: true,
          leaveTransactions: true,
          productionRecords: true,
          inspections: true,
          karigarAssignments: true,
          dailyReports: true,
          performanceReviews: true,
          reviewedPerformance: true,
          performanceGoals: true,
          trainingRecords: true,
          warnings: true,
          rewards: true,
          feedbacks: true,
          resignations: true,
          exitHistory: true,
          directReports: true
        }
      }
    }
  });

  if (!emp) throw fail('Employee not found.', 404);

  const confirmCode = String(input.confirmEmployeeCode || '').trim().toUpperCase();
  const confirmName = String(input.confirmFullName || '').trim().toLowerCase();
  if (
    confirmCode !== String(emp.employeeCode || '').trim().toUpperCase() ||
    confirmName !== String(emp.fullName || '').trim().toLowerCase()
  ) {
    throw fail('Confirmation failed: Employee ID and Full Name must match exactly.', 422);
  }

  const c = emp._count;
  const blockers = [];
  const payrollCount = c.payroll + c.payrollRecords + c.payslips + c.salaryAssignments;
  if (payrollCount > 0) blockers.push(`Payroll/Salary (${payrollCount})`);
  if (c.documents > 0) blockers.push(`Documents (${c.documents})`);
  if (c.leaveRequests + c.leaveTransactions > 0) {
    blockers.push(`Leave Records (${c.leaveRequests + c.leaveTransactions})`);
  }
  if (c.productionRecords + c.inspections + c.karigarAssignments > 0) {
    blockers.push(`Production/Orders (${c.productionRecords + c.inspections + c.karigarAssignments})`);
  }
  if (c.dailyReports > 0) blockers.push(`Daily Reports (${c.dailyReports})`);
  const perfCount =
    c.performanceReviews +
    c.reviewedPerformance +
    c.performanceGoals +
    c.trainingRecords +
    c.warnings +
    c.rewards +
    c.feedbacks;
  if (perfCount > 0) blockers.push(`Performance/Records (${perfCount})`);
  if (c.resignations + c.exitHistory > 0) blockers.push(`Exit Records (${c.resignations + c.exitHistory})`);
  if (c.directReports > 0) blockers.push(`Direct Reports (${c.directReports})`);

  if (blockers.length > 0) {
    throw fail(
      `Cannot permanently delete ${emp.employeeCode}: dependent records exist in ${blockers.join(', ')}. Deactivate the employee instead to preserve historical records.`,
      409
    );
  }

  await prisma.$transaction(async (tx) => {
    await audit(
      tx,
      auth.userId,
      'DELETE',
      'Employee',
      emp.id,
      { event: 'PERMANENT_DELETE', employeeCode: emp.employeeCode, fullName: emp.fullName, email: emp.email, departmentId: emp.departmentId },
      null,
      req
    );

    await tx.employee.delete({ where: { id: employeeId } });

    if (emp.userId) {
      await tx.user.update({
        where: { id: emp.userId },
        data: { status: 'DISABLED' }
      });
      await tx.refreshSession.updateMany({
        where: { userId: emp.userId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
  });

  if (emp.user?.supabaseAuthId && supabaseAdmin) {
    await supabaseAdmin.auth.admin
      .updateUserById(emp.user.supabaseAuthId, { ban_duration: '876000h' })
      .catch(() => {});
  }

  return { message: `Employee ${emp.employeeCode} permanently deleted.` };
}

module.exports = {
  listEmployees,
  getEmployeeProfile,
  createEmployee,
  updateEmployee,
  getWorkHistory,
  sendEmployeeInvitation,
  getEmployeeInvitationStatus,
  revokeEmployeeInvitation,
  deactivateEmployee,
  reactivateEmployee,
  permanentlyDeleteEmployee
};
