'use strict';

const { prisma } = require('../../../config/prisma');
const { audit, clean, fail } = require('../hr.helpers');

async function listDepartments() {
  const rows = await prisma.department.findMany({
    include: {
      _count: { select: { employees: true, designations: true } }
    },
    orderBy: { name: 'asc' }
  });
  return clean(rows);
}

async function getDepartmentDetail(departmentId) {
  const dept = await prisma.department.findUnique({
    where: { id: departmentId },
    include: {
      employees: {
        include: { designationRef: true },
        orderBy: { fullName: 'asc' }
      },
      designations: { orderBy: { level: 'asc' } }
    }
  });
  if (!dept) throw fail('Department not found.', 404);
  return clean(dept);
}

async function createDepartment(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const dept = await tx.department.create({ data: input });
    await audit(tx, auth.userId, 'CREATE', 'Department', dept.id, null, input, req);
    return clean(dept);
  });
}

async function updateDepartment(auth, departmentId, input, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.department.findUnique({ where: { id: departmentId } });
    if (!before) throw fail('Department not found.', 404);
    const after = await tx.department.update({ where: { id: departmentId }, data: input });
    await audit(tx, auth.userId, 'UPDATE', 'Department', departmentId, before, after, req);
    return clean(after);
  });
}

async function listDesignations() {
  const rows = await prisma.designation.findMany({
    include: {
      department: { select: { id: true, code: true, name: true } },
      _count: { select: { employees: true } }
    },
    orderBy: [{ level: 'asc' }, { title: 'asc' }]
  });
  return clean(rows);
}

async function createDesignation(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.designation.create({
      data: input,
      include: { department: { select: { id: true, name: true } } }
    });
    await audit(tx, auth.userId, 'CREATE', 'Designation', row.id, null, input, req);
    return clean(row);
  });
}

async function updateDesignation(auth, designationId, input, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.designation.findUnique({ where: { id: designationId } });
    if (!before) throw fail('Designation not found.', 404);
    const after = await tx.designation.update({ where: { id: designationId }, data: input });
    await audit(tx, auth.userId, 'UPDATE', 'Designation', designationId, before, after, req);
    return clean(after);
  });
}

async function deactivateDesignation(auth, designationId, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.designation.findUnique({ where: { id: designationId } });
    if (!before) throw fail('Designation not found.', 404);
    const after = await tx.designation.update({
      where: { id: designationId },
      data: { isActive: false }
    });
    await audit(tx, auth.userId, 'UPDATE', 'Designation', designationId, { isActive: before.isActive }, { isActive: false }, req);
    return clean(after);
  });
}

async function getReportingStructure() {
  const employees = await prisma.employee.findMany({
    where: { status: 'ACTIVE' },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      designation: true,
      reportsToId: true,
      department: { select: { id: true, name: true, code: true } }
    },
    orderBy: { fullName: 'asc' }
  });
  return clean(employees);
}

module.exports = {
  listDepartments,
  getDepartmentDetail,
  createDepartment,
  updateDepartment,
  listDesignations,
  createDesignation,
  updateDesignation,
  deactivateDesignation,
  getReportingStructure
};
