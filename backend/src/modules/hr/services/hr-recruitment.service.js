'use strict';

const { prisma } = require('../../../config/prisma');
const { audit, clean, fail } = require('../hr.helpers');

const VALID_STAGE_TRANSITIONS = {
  APPLIED: new Set(['SHORTLISTED', 'INTERVIEW', 'REJECTED']),
  SHORTLISTED: new Set(['INTERVIEW', 'SELECTED', 'REJECTED']),
  INTERVIEW: new Set(['SELECTED', 'REJECTED']),
  SELECTED: new Set(['OFFERED', 'HIRED', 'REJECTED']),
  OFFERED: new Set(['HIRED', 'REJECTED']),
  HIRED: new Set([]),
  REJECTED: new Set(['SHORTLISTED'])
};

async function listJobs(query = {}) {
  const where = {};
  if (query.status) where.status = String(query.status);
  if (query.departmentId) where.departmentId = String(query.departmentId);
  if (query.search && String(query.search).trim()) {
    const q = String(query.search).trim();
    where.OR = [
      { jobCode: { contains: q, mode: 'insensitive' } },
      { title: { contains: q, mode: 'insensitive' } }
    ];
  }

  const rows = await prisma.jobOpening.findMany({
    where,
    include: {
      department: { select: { id: true, code: true, name: true } },
      _count: { select: { applications: true } }
    },
    orderBy: { createdAt: 'desc' }
  });
  return clean(rows);
}

async function getJobDetail(jobId) {
  const job = await prisma.jobOpening.findUnique({
    where: { id: jobId },
    include: {
      department: { select: { id: true, code: true, name: true } },
      applications: {
        include: {
          candidate: true,
          interviews: {
            include: { feedbacks: { orderBy: { createdAt: 'desc' } } },
            orderBy: { scheduledAt: 'desc' }
          },
          offers: { orderBy: { createdAt: 'desc' } },
          stageHistory: { orderBy: { createdAt: 'desc' } }
        },
        orderBy: { appliedAt: 'desc' }
      }
    }
  });
  if (!job) throw fail('Job opening not found.', 404);

  const applications = job.applications || [];
  const counts = {
    totalApplicants: applications.length,
    shortlisted: applications.filter((a) => a.stage === 'SHORTLISTED').length,
    interviewed: applications.filter((a) => (a.interviews && a.interviews.length > 0) || a.stage === 'INTERVIEW').length,
    offersSent: applications.reduce((sum, a) => sum + (a.offers ? a.offers.length : 0), 0)
  };

  return clean({ ...job, counts });
}

async function getApplicationDetail(applicationId) {
  const app = await prisma.candidateApplication.findUnique({
    where: { id: applicationId },
    include: {
      candidate: true,
      jobOpening: { include: { department: { select: { id: true, code: true, name: true } } } },
      interviews: {
        include: { feedbacks: { orderBy: { createdAt: 'desc' } } },
        orderBy: { scheduledAt: 'desc' }
      },
      offers: { orderBy: { createdAt: 'desc' } },
      stageHistory: { orderBy: { createdAt: 'desc' } }
    }
  });
  if (!app) throw fail('Candidate application not found.', 404);
  return clean(app);
}

async function createJob(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.jobOpening.create({
      data: { ...input, createdById: auth.userId },
      include: { department: true }
    });
    await audit(tx, auth.userId, 'CREATE', 'JobOpening', row.id, null, { jobCode: row.jobCode, title: row.title }, req);
    return clean(row);
  });
}

async function updateJob(auth, jobId, input, req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.jobOpening.findUnique({ where: { id: jobId } });
    if (!before) throw fail('Job opening not found.', 404);
    const after = await tx.jobOpening.update({ where: { id: jobId }, data: input });
    await audit(tx, auth.userId, 'UPDATE', 'JobOpening', jobId, before, after, req);
    return clean(after);
  });
}

async function listCandidates(query = {}) {
  const where = {};
  if (query.stage) where.stage = String(query.stage);
  if (query.jobOpeningId) where.jobOpeningId = String(query.jobOpeningId);

  const rows = await prisma.candidateApplication.findMany({
    where,
    include: {
      candidate: true,
      jobOpening: { include: { department: { select: { id: true, name: true } } } },
      interviews: { orderBy: { scheduledAt: 'desc' } },
      offers: { orderBy: { createdAt: 'desc' } }
    },
    orderBy: { appliedAt: 'desc' }
  });
  return clean(rows);
}

async function createCandidateApplication(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.jobOpening.findUnique({ where: { id: input.jobOpeningId } });
    if (!job || job.status !== 'OPEN') throw fail('Open job posting not found.', 422);

    const candidate = await tx.candidate.upsert({
      where: { email: input.email.toLowerCase() },
      update: {
        fullName: input.fullName,
        phone: input.phone || undefined,
        skills: input.skills || undefined,
        experienceYrs: input.experienceYrs ?? undefined
      },
      create: {
        fullName: input.fullName,
        email: input.email.toLowerCase(),
        phone: input.phone || null,
        source: input.source || null,
        skills: input.skills || null,
        experienceYrs: input.experienceYrs ?? null
      }
    });

    const application = await tx.candidateApplication.create({
      data: {
        jobOpeningId: job.id,
        candidateId: candidate.id,
        stage: 'APPLIED'
      },
      include: { candidate: true, jobOpening: true }
    });

    await tx.recruitmentStageHistory.create({
      data: {
        applicationId: application.id,
        fromStage: null,
        toStage: 'APPLIED',
        changedById: auth.userId,
        notes: 'Initial application created'
      }
    });

    await audit(tx, auth.userId, 'CREATE', 'CandidateApplication', application.id, null, { candidateId: candidate.id }, req);
    return clean(application);
  });
}

async function updateApplicationStage(auth, applicationId, input, req) {
  return prisma.$transaction(async (tx) => {
    const app = await tx.candidateApplication.findUnique({ where: { id: applicationId } });
    if (!app) throw fail('Candidate application not found.', 404);

    if (app.stage === input.stage) return clean(app);
    const allowed = VALID_STAGE_TRANSITIONS[app.stage] || new Set();
    if (!allowed.has(input.stage)) {
      throw fail(`Invalid recruitment stage transition from ${app.stage} to ${input.stage}.`, 422);
    }

    const updated = await tx.candidateApplication.update({
      where: { id: applicationId },
      data: { stage: input.stage }
    });

    await tx.recruitmentStageHistory.create({
      data: {
        applicationId,
        fromStage: app.stage,
        toStage: input.stage,
        changedById: auth.userId,
        notes: input.notes || null
      }
    });

    await audit(tx, auth.userId, 'UPDATE', 'CandidateApplication', applicationId, { stage: app.stage }, { stage: input.stage }, req);
    return clean(updated);
  });
}

async function scheduleInterview(auth, input, req) {
  return prisma.$transaction(async (tx) => {
    const app = await tx.candidateApplication.findUnique({ where: { id: input.applicationId } });
    if (!app) throw fail('Application not found.', 404);

    const interview = await tx.interview.create({ data: input });
    if (['APPLIED', 'SHORTLISTED'].includes(app.stage)) {
      await tx.candidateApplication.update({
        where: { id: app.id },
        data: { stage: 'INTERVIEW' }
      });
      await tx.recruitmentStageHistory.create({
        data: {
          applicationId: app.id,
          fromStage: app.stage,
          toStage: 'INTERVIEW',
          changedById: auth.userId,
          notes: 'Interview scheduled'
        }
      });
    }

    await audit(tx, auth.userId, 'CREATE', 'Interview', interview.id, null, { applicationId: app.id }, req);
    return clean(interview);
  });
}

async function submitInterviewFeedback(auth, interviewId, input, req) {
  return prisma.$transaction(async (tx) => {
    const interview = await tx.interview.findUnique({ where: { id: interviewId } });
    if (!interview) throw fail('Interview not found.', 404);

    const fb = await tx.interviewFeedback.create({
      data: {
        interviewId,
        reviewerId: auth.userId,
        ...input
      }
    });

    await tx.interview.update({
      where: { id: interviewId },
      data: { status: 'COMPLETED' }
    });

    await audit(tx, auth.userId, 'CREATE', 'InterviewFeedback', fb.id, null, input, req);
    return clean(fb);
  });
}

async function issueOffer(auth, applicationId, input, req) {
  return prisma.$transaction(async (tx) => {
    const app = await tx.candidateApplication.findUnique({ where: { id: applicationId } });
    if (!app) throw fail('Application not found.', 404);

    const offer = await tx.jobOffer.create({
      data: {
        applicationId,
        offeredSalary: input.offeredSalary,
        joiningDate: input.joiningDate,
        issuedById: auth.userId
      }
    });

    await tx.candidateApplication.update({
      where: { id: applicationId },
      data: { stage: 'OFFERED' }
    });

    await tx.recruitmentStageHistory.create({
      data: {
        applicationId,
        fromStage: app.stage,
        toStage: 'OFFERED',
        changedById: auth.userId,
        notes: 'Job offer issued'
      }
    });

    await audit(tx, auth.userId, 'CREATE', 'JobOffer', offer.id, null, input, req);
    return clean(offer);
  });
}

async function convertToEmployee(auth, applicationId, input, req) {
  return prisma.$transaction(async (tx) => {
    const app = await tx.candidateApplication.findUnique({
      where: { id: applicationId },
      include: { candidate: true, jobOpening: true }
    });
    if (!app) throw fail('Application not found.', 404);
    if (app.convertedEmployeeId) throw fail('Candidate is already converted to an employee.', 409);

    const code = input.employeeCode || `EMP-${Date.now().toString().slice(-6)}`;
    const employee = await tx.employee.create({
      data: {
        employeeCode: code,
        fullName: app.candidate.fullName,
        email: app.candidate.email,
        phone: app.candidate.phone,
        designation: app.jobOpening.designation || app.jobOpening.title,
        departmentId: app.jobOpening.departmentId,
        employmentType: app.jobOpening.employmentType,
        joinDate: input.joinDate ? new Date(input.joinDate) : new Date(),
        status: 'ACTIVE'
      }
    });

    await tx.candidateApplication.update({
      where: { id: applicationId },
      data: { stage: 'HIRED', convertedEmployeeId: employee.id }
    });

    await tx.recruitmentStageHistory.create({
      data: {
        applicationId,
        fromStage: app.stage,
        toStage: 'HIRED',
        changedById: auth.userId,
        notes: `Converted to Employee ${employee.employeeCode}`
      }
    });

    await audit(tx, auth.userId, 'CREATE', 'Employee', employee.id, null, { sourceApplicationId: applicationId }, req);
    return clean(employee);
  });
}

module.exports = {
  listJobs,
  getJobDetail,
  createJob,
  updateJob,
  listCandidates,
  getApplicationDetail,
  createCandidateApplication,
  updateApplicationStage,
  scheduleInterview,
  submitInterviewFeedback,
  issueOffer,
  convertToEmployee
};
