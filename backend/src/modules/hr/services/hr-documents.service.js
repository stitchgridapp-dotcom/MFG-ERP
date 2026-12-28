'use strict';

const { prisma } = require('../../../config/prisma');
const { createSignedUploadUrl, createSignedDownloadUrl, deleteStoredFile } = require('../../../services/storage.service');
const { audit, clean, fail, isHrAdmin, resolveEmployeeForUser } = require('../hr.helpers');

async function listCategories() {
  const defaults = [
    ['EMPLOYEE_PHOTO', 'Employee Photo'],
    ['AADHAAR_CARD', 'Aadhaar Card'],
    ['PAN_CARD', 'PAN Card'],
    ['EDUCATION_CERTIFICATE', 'Education Certificate'],
    ['EXPERIENCE_LETTER', 'Experience Letter'],
    ['RESUME_CV', 'Resume / CV'],
    ['SKILL_CERTIFICATE', 'Skill Certificate']
  ];
  await Promise.all(defaults.map(([code, name]) => prisma.documentCategory.upsert({
    where: { code }, create: { code, name, isRequired: false, hasExpiry: false }, update: { name, isActive: true }
  })));
  return clean(await prisma.documentCategory.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }));
}

async function createCategory(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.documentCategory.create({ data: input });
    await audit(tx, auth.userId, 'CREATE', 'DocumentCategory', row.id, null, input, req);
    return clean(row);
  });
}

async function listDocuments(auth, query = {}) {
  const where = {};
  if (!isHrAdmin(auth)) {
    const emp = await resolveEmployeeForUser(auth.userId);
    if (!emp) return [];
    where.employeeId = emp.id;
  } else if (query.employeeId) {
    where.employeeId = String(query.employeeId);
  }
  if (query.categoryId) where.categoryId = String(query.categoryId);

  const rows = await prisma.employeeDocument.findMany({
    where,
    include: {
      employee: { select: { id: true, employeeCode: true, fullName: true } },
      category: true
    },
    orderBy: { createdAt: 'desc' },
    take: 300
  });
  return clean(rows);
}

async function requestUploadUrl(auth, input) {
  const emp = await prisma.employee.findUnique({ where: { id: input.employeeId } });
  if (!emp) throw fail('Employee not found.', 404);
  if (!isHrAdmin(auth) && emp.userId !== auth.userId) {
    throw fail('Insufficient permission to upload documents for this employee.', 403);
  }

  return createSignedUploadUrl({
    folder: `employees/${emp.id}`,
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes
  });
}

async function createDocument(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const doc = await tx.employeeDocument.create({
      data: {
        ...input,
        sizeBytes: BigInt(input.sizeBytes),
        uploadedById: auth.userId
      },
      include: { employee: true, category: true }
    });

    await tx.documentAccessLog.create({
      data: { documentId: doc.id, actorId: auth.userId, action: 'UPLOAD' }
    });

    await audit(tx, auth.userId, 'CREATE', 'EmployeeDocument', doc.id, null, { title: doc.title, employeeId: doc.employeeId }, req);
    return clean(doc);
  });
}

async function getSignedDownload(auth, documentId) {
  const doc = await prisma.employeeDocument.findUnique({
    where: { id: documentId },
    include: { employee: true }
  });
  if (!doc) throw fail('Document not found.', 404);

  if (!isHrAdmin(auth) && doc.employee.userId !== auth.userId) {
    throw fail('Insufficient permission to access this document.', 403);
  }

  const signed = await createSignedDownloadUrl(doc.storagePath, 120);
  await prisma.documentAccessLog.create({
    data: { documentId: doc.id, actorId: auth.userId, action: 'DOWNLOAD' }
  });

  return { ...signed, title: doc.title, mimeType: doc.mimeType };
}

async function deleteDocument(auth, documentId, req) {
  const doc = await prisma.employeeDocument.findUnique({ where: { id: documentId }, include: { employee: true } });
  if (!doc) throw fail('Document not found.', 404);
  if (!isHrAdmin(auth) && doc.employee.userId !== auth.userId) {
    throw fail('Insufficient permission to remove this document.', 403);
  }
  await deleteStoredFile(doc.storagePath);
  await prisma.$transaction(async (tx) => {
    await tx.employeeDocument.delete({ where: { id: documentId } });
    await audit(tx, auth.userId, 'DELETE', 'EmployeeDocument', documentId, { title: doc.title, employeeId: doc.employeeId }, null, req);
  });
  return { id: documentId, deleted: true };
}

async function listMissingDocuments() {
  const [requiredCats, employees] = await Promise.all([
    prisma.documentCategory.findMany({ where: { isRequired: true, isActive: true } }),
    prisma.employee.findMany({
      where: { status: 'ACTIVE' },
      include: {
        department: { select: { name: true } },
        documents: { select: { categoryId: true } }
      }
    })
  ]);

  const missing = [];
  for (const emp of employees) {
    const owned = new Set(emp.documents.map((d) => d.categoryId));
    const missingCats = requiredCats.filter((c) => !owned.has(c.id));
    if (missingCats.length > 0) {
      missing.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        department: emp.department?.name || null,
        missingCategories: missingCats.map((c) => ({ id: c.id, name: c.name }))
      });
    }
  }
  return missing;
}

async function listExpiringDocuments(days = 45) {
  const now = new Date();
  const limit = new Date(now.getTime() + Number(days) * 86400000);
  const rows = await prisma.employeeDocument.findMany({
    where: { expiresAt: { not: null, lte: limit } },
    include: {
      employee: { select: { id: true, employeeCode: true, fullName: true } },
      category: true
    },
    orderBy: { expiresAt: 'asc' }
  });
  return clean(rows);
}

module.exports = {
  listCategories,
  createCategory,
  listDocuments,
  requestUploadUrl,
  createDocument,
  getSignedDownload,
  deleteDocument,
  listMissingDocuments,
  listExpiringDocuments
};
