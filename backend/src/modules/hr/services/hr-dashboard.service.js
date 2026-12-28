'use strict';

const { prisma } = require('../../../config/prisma');
const { clean } = require('../hr.helpers');

async function getDashboardSummary() {
  const [
    totalEmployees,
    activeEmployees,
    pendingLeaves,
    openTasks
  ] = await Promise.all([
    prisma.employee.count(),
    prisma.employee.count({ where: { status: 'ACTIVE' } }),
    prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
    prisma.dailyTask.count({ where: { status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } } })
  ]);

  return {
    totalEmployees,
    activeEmployees,
    pendingLeaves,
    openTasks
  };
}

async function getDepartmentDistribution() {
  const departments = await prisma.department.findMany({
    where: { isActive: true },
    select: {
      id: true,
      code: true,
      name: true,
      _count: { select: { employees: true } }
    },
    orderBy: { name: 'asc' }
  });

  return departments.map((d) => ({
    id: d.id,
    code: d.code,
    name: d.name,
    employeeCount: d._count.employees
  }));
}

async function getRecentActivities() {
  const logs = await prisma.auditLog.findMany({
    where: {
      entityType: {
        in: [
          'Employee',
          'LeaveRequest',
          'PayrollRun',
          'CandidateApplication',
          'EmployeeDocument',
          'ResignationRequest',
          'DailyTask',
          'DailyReport'
        ]
      }
    },
    include: { actor: { select: { id: true, fullName: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 15
  });

  return clean(logs);
}

async function getUpcomingEvents() {
  const now = new Date();
  const currentMonth = now.getUTCMonth() + 1;
  const employees = await prisma.employee.findMany({
    where: { status: 'ACTIVE', dateOfBirth: { not: null } },
    select: {
      id: true,
      fullName: true,
      employeeCode: true,
      dateOfBirth: true,
      department: { select: { name: true } }
    }
  });

  const upcomingBirthdays = employees
    .filter((e) => e.dateOfBirth && e.dateOfBirth.getUTCMonth() + 1 === currentMonth)
    .map((e) => ({
      id: e.id,
      type: 'BIRTHDAY',
      title: `${e.fullName}'s Birthday`,
      date: e.dateOfBirth,
      department: e.department?.name || null
    }));

  const interviews = await prisma.interview.findMany({
    where: { scheduledAt: { gte: now }, status: 'SCHEDULED' },
    include: {
      application: {
        include: {
          candidate: { select: { fullName: true } },
          jobOpening: { select: { title: true } }
        }
      }
    },
    orderBy: { scheduledAt: 'asc' },
    take: 10
  });

  const interviewEvents = interviews.map((i) => ({
    id: i.id,
    type: 'INTERVIEW',
    title: `Interview: ${i.application.candidate.fullName} (${i.application.jobOpening.title})`,
    date: i.scheduledAt,
    mode: i.mode
  }));

  return [...upcomingBirthdays, ...interviewEvents].slice(0, 12);
}

async function getWorkforceTrends(monthsParam = 6) {
  const months = Number(monthsParam) === 12 ? 12 : 6;
  const now = new Date();
  const employees = await prisma.employee.findMany({
    select: { joinDate: true, createdAt: true, status: true }
  });

  const series = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const endOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0, 23, 59, 59));
    const label = endOfMonth.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    const joinedByMonth = employees.filter((e) => {
      const d = e.joinDate || e.createdAt;
      return d <= endOfMonth;
    });
    const total = joinedByMonth.length;
    const active = joinedByMonth.filter((e) => e.status === 'ACTIVE').length;
    series.push({ label, total, active });
  }
  return series;
}

module.exports = {
  getDashboardSummary,
  getDepartmentDistribution,
  getRecentActivities,
  getUpcomingEvents,
  getWorkforceTrends
};
