'use strict';

const { prisma } = require('../../../config/prisma');
const { audit, clean, fail, isHrAdmin, resolveEmployeeForUser } = require('../hr.helpers');

async function getPayrollSummary() {
  const [structures, periods, latestRun, payslipsCount] = await Promise.all([
    prisma.salaryStructure.count({ where: { isActive: true } }),
    prisma.payrollPeriod.count(),
    prisma.payrollRun.findFirst({
      include: { payrollPeriod: true },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.payslip.count()
  ]);

  return clean({
    activeStructures: structures,
    periodsCount: periods,
    latestRun,
    payslipsCount
  });
}

async function listComponents() {
  return clean(await prisma.salaryComponent.findMany({ orderBy: { name: 'asc' } }));
}

async function createComponent(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.salaryComponent.create({ data: input });
    await audit(tx, auth.userId, 'CREATE', 'SalaryComponent', row.id, null, input, req);
    return clean(row);
  });
}

async function listStructures() {
  return clean(await prisma.salaryStructure.findMany({ orderBy: { name: 'asc' } }));
}

async function createStructure(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.salaryStructure.create({ data: input });
    await audit(tx, auth.userId, 'CREATE', 'SalaryStructure', row.id, null, input, req);
    return clean(row);
  });
}

async function updateStructure(auth, id, input, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.salaryStructure.findUnique({ where: { id } });
    if (!before) throw fail('Salary structure not found.', 404);
    const after = await tx.salaryStructure.update({ where: { id }, data: input });
    await audit(tx, auth.userId, 'UPDATE', 'SalaryStructure', id, before, after, req);
    return clean(after);
  });
}

async function listPeriods() {
  return clean(await prisma.payrollPeriod.findMany({ orderBy: { periodStart: 'desc' } }));
}

async function createPeriod(auth, input, req) {
  if (input.periodEnd < input.periodStart) throw fail('Period end cannot precede start.', 422);
  return prisma.$transaction(async (tx) => {
    const row = await tx.payrollPeriod.create({ data: input });
    await audit(tx, auth.userId, 'CREATE', 'PayrollPeriod', row.id, null, input, req);
    return clean(row);
  });
}

async function createAndPrepareRun(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const period = await tx.payrollPeriod.findUnique({ where: { id: input.payrollPeriodId } });
    if (!period) throw fail('Payroll period not found.', 404);
    if (period.status === 'CLOSED') throw fail('Closed payroll period cannot be re-run.', 409);

    const assignments = await tx.employeeSalaryAssignment.findMany({
      where: { isCurrent: true, employee: { status: { in: ['ACTIVE', 'ON_LEAVE'] } } },
      include: { employee: true }
    });

    if (!assignments.length) {
      throw fail('No active employee salary assignments found to prepare payroll.', 422);
    }

    const run = await tx.payrollRun.create({
      data: {
        payrollPeriodId: period.id,
        status: 'PREPARED',
        preparedById: auth.userId,
        notes: input.notes || null
      }
    });

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;

    for (const a of assignments) {
      const existing = await tx.payrollRecord.findUnique({
        where: {
          employeeId_payrollPeriodId: {
            employeeId: a.employeeId,
            payrollPeriodId: period.id
          }
        }
      });
      if (existing) {
        throw fail(`Duplicate payroll record for employee ${a.employee.employeeCode} in this period.`, 409);
      }

      const gross = Number(a.grossSalary);
      const ded = Number(a.deductions);
      const net = Number(a.netSalary);
      totalGross += gross;
      totalDeductions += ded;
      totalNet += net;

      await tx.payrollRecord.create({
        data: {
          payrollRunId: run.id,
          payrollPeriodId: period.id,
          employeeId: a.employeeId,
          basicSalary: a.basicSalary,
          allowances: a.allowances,
          incentives: a.incentives,
          bonuses: a.bonuses,
          deductions: a.deductions,
          grossSalary: a.grossSalary,
          netSalary: a.netSalary,
          paymentStatus: 'PENDING_ACCOUNTS'
        }
      });
    }

    const updatedRun = await tx.payrollRun.update({
      where: { id: run.id },
      data: { totalGross, totalDeductions, totalNet },
      include: { payrollPeriod: true, records: { include: { employee: true } } }
    });

    await audit(tx, auth.userId, 'CREATE', 'PayrollRun', run.id, null, { totalNet, count: assignments.length }, req);
    return clean(updatedRun);
  });
}

async function finalizeRun(auth, runId, req) {
  return prisma.$transaction(async (tx) => {
    const run = await tx.payrollRun.findUnique({
      where: { id: runId },
      include: { payrollPeriod: true, records: { include: { employee: true } } }
    });
    if (!run) throw fail('Payroll run not found.', 404);
    if (run.status === 'FINALIZED') throw fail('Payroll run is already finalized.', 409);

    const finalized = await tx.payrollRun.update({
      where: { id: runId },
      data: { status: 'FINALIZED', finalizedById: auth.userId, finalizedAt: new Date() }
    });

    await tx.payrollPeriod.update({
      where: { id: run.payrollPeriodId },
      data: { status: 'LOCKED' }
    });

    for (const rec of run.records) {
      const slipNumber = `SLP-${run.payrollPeriod.code}-${rec.employee.employeeCode}`;
      await tx.payslip.upsert({
        where: { payrollRecordId: rec.id },
        update: {},
        create: {
          payrollRecordId: rec.id,
          employeeId: rec.employeeId,
          slipNumber
        }
      });
    }

    await audit(tx, auth.userId, 'APPROVE', 'PayrollRun', runId, { status: run.status }, { status: 'FINALIZED' }, req);
    return clean(finalized);
  });
}

async function getRunDetail(runId) {
  const run = await prisma.payrollRun.findUnique({
    where: { id: runId },
    include: {
      payrollPeriod: true,
      records: {
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } }
            }
          },
          payslip: true
        }
      }
    }
  });
  if (!run) throw fail('Payroll run not found.', 404);
  return clean(run);
}

async function listPayslips(auth, query = {}) {
  const where = {};
  if (!isHrAdmin(auth) && !auth.permissions.includes('hr.payroll.view')) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return [];
    where.employeeId = emp.id;
  } else if (query.employeeId) {
    where.employeeId = String(query.employeeId);
  }

  const rows = await prisma.payslip.findMany({
    where,
    include: {
      employee: { select: { id: true, employeeCode: true, fullName: true } },
      payrollRecord: { include: { payrollPeriod: true } }
    },
    orderBy: { issuedAt: 'desc' },
    take: 200
  });
  return clean(rows);
}

async function listPayrollHistory() {
  const runs = await prisma.payrollRun.findMany({
    include: {
      payrollPeriod: true,
      _count: { select: { records: true } }
    },
    orderBy: { createdAt: 'desc' },
    take: 100
  });
  return clean(runs);
}

module.exports = {
  getPayrollSummary,
  listComponents,
  createComponent,
  listStructures,
  createStructure,
  updateStructure,
  listPeriods,
  createPeriod,
  createAndPrepareRun,
  finalizeRun,
  getRunDetail,
  listPayslips,
  listPayrollHistory
};
