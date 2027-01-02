'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const { prisma } = require('../../../config/prisma');
const { env } = require('../../../config/env');
const { supabaseAdmin } = require('../../../config/supabase');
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

  return clean({ ...employee, currentSalary: salaryAssignment });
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

async function getWorkHistory(auth, employeeId) {
  const emp = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, userId: true } });
  if (!emp) throw fail('Employee not found.', 404);
  if (auth && !isHrAdmin(auth) && emp.userId !== auth.userId) {
    throw fail('Insufficient permission to view another employee work history.', 403);
  }
  const rows = await prisma.employeeEmploymentHistory.findMany({
    where: { employeeId },
    orderBy: { effectiveDate: 'desc' }
  });
  return clean(rows);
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
