'use strict';

const { z } = require('zod');

const uuid = z.string().uuid();
const optStr = (max = 500) => z.string().trim().max(max).nullable().optional();

const employeeCreateSchema = z.object({
  employeeCode: z.string().trim().min(2).max(40).optional(),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().nullable().optional(),
  phone: optStr(30),
  designation: optStr(120),
  designationId: uuid.nullable().optional(),
  departmentId: uuid,
  reportsToId: uuid.nullable().optional(),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN']).default('FULL_TIME'),
  dateOfBirth: z.coerce.date().nullable().optional(),
  gender: optStr(30),
  address: optStr(500),
  permanentAddress: optStr(500),
  workLocation: optStr(120),
  joinDate: z.coerce.date().nullable().optional(),
  status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE']).default('ACTIVE'),
  emergencyContact: z
    .object({
      name: z.string().trim().min(2).max(120),
      relationship: z.string().trim().min(2).max(60),
      phone: z.string().trim().min(5).max(30),
      altPhone: optStr(30)
    })
    .nullable()
    .optional(),
  salary: z
    .object({
      basicSalary: z.number().nonnegative(),
      allowances: z.number().nonnegative().default(0),
      incentives: z.number().nonnegative().default(0),
      bonuses: z.number().nonnegative().default(0),
      deductions: z.number().nonnegative().default(0),
      salaryStructureId: uuid.nullable().optional()
    })
    .nullable()
    .optional(),
  setupAccount: z.boolean().default(false),
  sendInvitation: z.boolean().default(false),
  initialPassword: z.string().min(8).max(128).optional(),
  roleIds: z.array(uuid).optional().default([])
});

const employeeUpdateSchema = employeeCreateSchema
  .omit({ employeeCode: true, setupAccount: true, sendInvitation: true, initialPassword: true, roleIds: true })
  .partial();

const departmentCreateSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(100),
  description: optStr(500),
  managerEmployeeId: uuid.nullable().optional(),
  isActive: z.boolean().default(true)
});

const departmentUpdateSchema = departmentCreateSchema.partial();

const designationCreateSchema = z.object({
  code: z.string().trim().min(2).max(40).toUpperCase(),
  title: z.string().trim().min(2).max(120),
  departmentId: uuid.nullable().optional(),
  level: z.number().int().min(1).max(20).default(1),
  description: optStr(500),
  isActive: z.boolean().default(true)
});

const designationUpdateSchema = designationCreateSchema.partial();

const leaveTypeCreateSchema = z.object({
  code: z.string().trim().min(2).max(30).toUpperCase(),
  name: z.string().trim().min(2).max(80),
  description: optStr(300),
  defaultAnnualDays: z.number().min(0).max(365).default(12),
  requiresDocument: z.boolean().default(false),
  isPaid: z.boolean().default(true),
  isActive: z.boolean().default(true)
});

const leaveTypeUpdateSchema = leaveTypeCreateSchema.partial();

const leaveRequestCreateSchema = z.object({
  employeeId: uuid.optional(),
  leaveTypeId: uuid,
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  reason: z.string().trim().min(3).max(2000),
  documentPath: optStr(500)
});

const leaveDecisionSchema = z.object({
  remarks: optStr(1000)
});

const salaryComponentSchema = z.object({
  code: z.string().trim().min(2).max(40).toUpperCase(),
  name: z.string().trim().min(2).max(100),
  componentType: z.enum(['EARNING', 'DEDUCTION']),
  calculationType: z.enum(['FIXED', 'PERCENTAGE']).default('FIXED'),
  defaultValue: z.number().nonnegative().default(0),
  isStatutory: z.boolean().default(false),
  isActive: z.boolean().default(true)
});

const salaryStructureSchema = z.object({
  code: z.string().trim().min(2).max(40).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  description: optStr(500),
  components: z
    .array(
      z.object({
        componentCode: z.string().trim().min(1),
        label: z.string().trim().min(1),
        type: z.enum(['EARNING', 'DEDUCTION']),
        amount: z.number().nonnegative()
      })
    )
    .default([]),
  isActive: z.boolean().default(true)
});

const payrollPeriodSchema = z.object({
  code: z.string().trim().min(2).max(30).toUpperCase(),
  label: z.string().trim().min(2).max(80),
  periodStart: z.coerce.date(),
  periodEnd: z.coerce.date()
});

const payrollRunCreateSchema = z.object({
  payrollPeriodId: uuid,
  notes: optStr(1000)
});

const jobOpeningSchema = z.object({
  jobCode: z.string().trim().min(2).max(40).toUpperCase(),
  title: z.string().trim().min(2).max(120),
  departmentId: uuid,
  designation: optStr(120),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN']).default('FULL_TIME'),
  openingsCount: z.number().int().min(1).max(200).default(1),
  location: optStr(120),
  description: optStr(4000),
  status: z.enum(['OPEN', 'PAUSED', 'CLOSED']).default('OPEN')
});

const candidateCreateSchema = z.object({
  jobOpeningId: uuid,
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: optStr(30),
  source: optStr(80),
  skills: optStr(500),
  experienceYrs: z.number().min(0).max(60).nullable().optional()
});

const stageUpdateSchema = z.object({
  stage: z.enum(['APPLIED', 'SHORTLISTED', 'INTERVIEW', 'SELECTED', 'OFFERED', 'HIRED', 'REJECTED']),
  notes: optStr(1000)
});

const interviewCreateSchema = z.object({
  applicationId: uuid,
  scheduledAt: z.coerce.date(),
  mode: z.enum(['IN_PERSON', 'VIDEO', 'PHONE']).default('IN_PERSON'),
  interviewerId: uuid.nullable().optional(),
  location: optStr(200)
});

const interviewFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  recommendation: z.enum(['STRONG_YES', 'YES', 'HOLD', 'NO']),
  comments: optStr(2000)
});

const offerCreateSchema = z.object({
  offeredSalary: z.number().positive(),
  joiningDate: z.coerce.date()
});

const documentUploadUrlSchema = z.object({
  employeeId: uuid,
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive()
});

const documentCreateSchema = z.object({
  employeeId: uuid,
  categoryId: uuid,
  title: z.string().trim().min(2).max(160),
  storagePath: z.string().trim().min(5).max(500),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive(),
  expiresAt: z.coerce.date().nullable().optional()
});

const performanceReviewSchema = z.object({
  employeeId: uuid,
  reviewPeriod: z.string().trim().min(2).max(60),
  rating: z.number().int().min(1).max(5),
  comments: optStr(2000),
  status: z.enum(['DRAFT', 'SUBMITTED', 'ACKNOWLEDGED']).default('SUBMITTED')
});

const performanceGoalSchema = z.object({
  employeeId: uuid,
  title: z.string().trim().min(2).max(200),
  targetValue: optStr(200),
  dueDate: z.coerce.date().nullable().optional()
});

const goalProgressSchema = z.object({
  progressPct: z.number().int().min(0).max(100),
  notes: optStr(1000),
  status: z.enum(['IN_PROGRESS', 'COMPLETED', 'AT_RISK']).optional()
});

const trainingRecordSchema = z.object({
  employeeId: uuid,
  programName: z.string().trim().min(2).max(160),
  trainerName: optStr(120),
  completedAt: z.coerce.date().nullable().optional(),
  status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED']).default('SCHEDULED'),
  notes: optStr(1000)
});

const warningCreateSchema = z.object({
  employeeId: uuid,
  title: z.string().trim().min(2).max(160),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('LOW'),
  description: z.string().trim().min(3).max(2000)
});

const rewardCreateSchema = z.object({
  employeeId: uuid,
  title: z.string().trim().min(2).max(160),
  description: optStr(1000)
});

const resignationCreateSchema = z.object({
  employeeId: uuid.optional(),
  resignationDate: z.coerce.date(),
  requestedLastDay: z.coerce.date(),
  reason: z.string().trim().min(3).max(2000)
});

const assetClearanceSchema = z.object({
  assetName: z.string().trim().min(2).max(120),
  assetTag: optStr(60),
  status: z.enum(['PENDING', 'RETURNED', 'DAMAGED']).default('RETURNED'),
  notes: optStr(500)
});

const hrTaskCreateSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: optStr(3000),
  departmentId: uuid.nullable().optional(),
  assigneeId: uuid,
  dueAt: z.coerce.date().nullable().optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL')
});

const hrTaskUpdateSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: optStr(3000),
  status: z.enum(['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'CANCELLED']).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  dueAt: z.coerce.date().nullable().optional()
});

const workReportCreateSchema = z.object({
  reportDate: z.coerce.date(),
  summary: z.string().trim().min(2).max(4000),
  items: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        status: z.enum(['COMPLETED', 'PENDING']).default('COMPLETED'),
        notes: optStr(500)
      })
    )
    .optional()
    .default([])
});

module.exports = {
  uuid,
  employeeCreateSchema,
  employeeUpdateSchema,
  departmentCreateSchema,
  departmentUpdateSchema,
  designationCreateSchema,
  designationUpdateSchema,
  leaveTypeCreateSchema,
  leaveTypeUpdateSchema,
  leaveRequestCreateSchema,
  leaveDecisionSchema,
  salaryComponentSchema,
  salaryStructureSchema,
  payrollPeriodSchema,
  payrollRunCreateSchema,
  jobOpeningSchema,
  candidateCreateSchema,
  stageUpdateSchema,
  interviewCreateSchema,
  interviewFeedbackSchema,
  offerCreateSchema,
  documentUploadUrlSchema,
  documentCreateSchema,
  performanceReviewSchema,
  performanceGoalSchema,
  goalProgressSchema,
  trainingRecordSchema,
  warningCreateSchema,
  rewardCreateSchema,
  resignationCreateSchema,
  assetClearanceSchema,
  hrTaskCreateSchema,
  hrTaskUpdateSchema,
  workReportCreateSchema
};
