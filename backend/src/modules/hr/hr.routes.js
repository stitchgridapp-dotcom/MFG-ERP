'use strict';

const express = require('express');
const { z } = require('zod');
const { authenticate } = require('../../middleware/authenticate');
const { requireAnyPermission, wrap } = require('./hr.helpers');
const s = require('./hr.schemas');

const dashboardSvc = require('./services/hr-dashboard.service');
const employeesSvc = require('./services/hr-employees.service');
const orgSvc = require('./services/hr-org.service');
const leavesSvc = require('./services/hr-leaves.service');
const payrollSvc = require('./services/hr-payroll.service');
const recruitmentSvc = require('./services/hr-recruitment.service');
const docsSvc = require('./services/hr-documents.service');
const perfExitSvc = require('./services/hr-performance-exit.service');
const tasksReportsSvc = require('./services/hr-tasks-reports.service');
const accountSvc = require('./services/hr-account.service');

const router = express.Router();
router.use(authenticate);

// --- Dashboard ---
router.get('/dashboard/summary', requireAnyPermission('hr.dashboard.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await dashboardSvc.getDashboardSummary() });
}));
router.get('/dashboard/department-distribution', requireAnyPermission('hr.dashboard.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await dashboardSvc.getDepartmentDistribution() });
}));
router.get('/dashboard/recent-activities', requireAnyPermission('hr.dashboard.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await dashboardSvc.getRecentActivities() });
}));
router.get('/dashboard/upcoming-events', requireAnyPermission('hr.dashboard.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await dashboardSvc.getUpcomingEvents() });
}));
router.get('/dashboard/workforce-trends', requireAnyPermission('hr.dashboard.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await dashboardSvc.getWorkforceTrends(req.query.months) });
}));

// --- Employees ---
router.get('/employees', requireAnyPermission('hr.employees.view', 'hr.employees.manage', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.listEmployees(req.auth, req.query) });
}));
router.post('/employees', requireAnyPermission('hr.employees.create', 'hr.employees.manage', 'employees.manage'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await employeesSvc.createEmployee(req.auth, s.employeeCreateSchema.parse(req.body), req) });
}));
router.get('/employees/:employeeId', requireAnyPermission('hr.employees.view', 'hr.employees.manage', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.getEmployeeProfile(req.auth, s.uuid.parse(req.params.employeeId)) });
}));
router.patch('/employees/:employeeId', requireAnyPermission('hr.employees.update', 'hr.employees.manage', 'employees.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.updateEmployee(req.auth, s.uuid.parse(req.params.employeeId), s.employeeUpdateSchema.parse(req.body), req) });
}));
router.get('/employees/:employeeId/work-history', requireAnyPermission('hr.employees.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.getWorkHistory(req.auth, s.uuid.parse(req.params.employeeId), req.query) });
}));
router.get('/employees/:employeeId/invitation', requireAnyPermission('hr.employees.view', 'hr.employees.manage', 'users.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.getEmployeeInvitationStatus(s.uuid.parse(req.params.employeeId)) });
}));
router.post('/employees/:employeeId/invitation', requireAnyPermission('hr.employees.manage', 'users.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.sendEmployeeInvitation(s.uuid.parse(req.params.employeeId)) });
}));
router.post('/employees/:employeeId/invitation/revoke', requireAnyPermission('hr.employees.manage', 'users.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.revokeEmployeeInvitation(req.auth, s.uuid.parse(req.params.employeeId)) });
}));
router.post('/employees/:employeeId/deactivate', requireAnyPermission('hr.employees.manage', 'hr.employees.update', 'employees.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.deactivateEmployee(req.auth, s.uuid.parse(req.params.employeeId), req) });
}));
router.post('/employees/:employeeId/reactivate', requireAnyPermission('hr.employees.manage', 'hr.employees.update', 'employees.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await employeesSvc.reactivateEmployee(req.auth, s.uuid.parse(req.params.employeeId), req) });
}));
router.delete('/employees/:employeeId', requireAnyPermission('hr.employees.delete', '*'), wrap(async (req, res) => {
  const body = z
    .object({
      confirmEmployeeCode: z.string().trim().min(1),
      confirmFullName: z.string().trim().min(1)
    })
    .parse(req.body || {});
  res.json({ success: true, data: await employeesSvc.permanentlyDeleteEmployee(req.auth, s.uuid.parse(req.params.employeeId), body, req) });
}));

// --- Departments & Designations ---
router.get('/departments', requireAnyPermission('hr.departments.manage', 'hr.employees.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await orgSvc.listDepartments() });
}));
router.post('/departments', requireAnyPermission('hr.departments.manage', 'departments.manage'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await orgSvc.createDepartment(req.auth, s.departmentCreateSchema.parse(req.body), req) });
}));
router.get('/departments/:departmentId', requireAnyPermission('hr.departments.manage', 'hr.employees.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await orgSvc.getDepartmentDetail(s.uuid.parse(req.params.departmentId)) });
}));
router.patch('/departments/:departmentId', requireAnyPermission('hr.departments.manage', 'departments.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await orgSvc.updateDepartment(req.auth, s.uuid.parse(req.params.departmentId), s.departmentUpdateSchema.parse(req.body), req) });
}));

router.get('/designations', requireAnyPermission('hr.designations.manage', 'hr.employees.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await orgSvc.listDesignations() });
}));
router.post('/designations', requireAnyPermission('hr.designations.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await orgSvc.createDesignation(req.auth, s.designationCreateSchema.parse(req.body), req) });
}));
router.patch('/designations/:designationId', requireAnyPermission('hr.designations.manage', 'hr.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await orgSvc.updateDesignation(req.auth, s.uuid.parse(req.params.designationId), s.designationUpdateSchema.parse(req.body), req) });
}));
router.delete('/designations/:designationId', requireAnyPermission('hr.designations.manage', 'hr.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await orgSvc.deactivateDesignation(req.auth, s.uuid.parse(req.params.designationId), req) });
}));
router.get('/reporting-structure', requireAnyPermission('hr.employees.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await orgSvc.getReportingStructure() });
}));

// --- Leaves ---
router.get('/leaves/types', requireAnyPermission('hr.leaves.view', 'hr.leaves.create', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await leavesSvc.listLeaveTypes() });
}));
router.post('/leaves/types', requireAnyPermission('hr.settings.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await leavesSvc.createLeaveType(req.auth, s.leaveTypeCreateSchema.parse(req.body), req) });
}));
router.patch('/leaves/types/:leaveTypeId', requireAnyPermission('hr.settings.manage', 'hr.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await leavesSvc.updateLeaveType(req.auth, s.uuid.parse(req.params.leaveTypeId), s.leaveTypeUpdateSchema.parse(req.body), req) });
}));
router.get('/leaves/balances', requireAnyPermission('hr.leaves.view', 'hr.leaves.create', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await leavesSvc.listLeaveBalances(req.auth, req.query) });
}));
router.get('/leaves/export', requireAnyPermission('hr.leaves.view', 'hr.leaves.create', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await leavesSvc.exportLeaveRequests(req.auth, req.query) });
}));
router.get('/leaves/summary', requireAnyPermission('hr.leaves.view', 'hr.leaves.create', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await leavesSvc.getLeaveSummary(req.auth) });
}));
router.get('/leaves', requireAnyPermission('hr.leaves.view', 'hr.leaves.create', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await leavesSvc.listLeaveRequests(req.auth, req.query) });
}));
router.post('/leaves', requireAnyPermission('hr.leaves.create', 'hr.leaves.view', 'hr.read'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await leavesSvc.submitLeaveRequest(req.auth, s.leaveRequestCreateSchema.parse(req.body), req) });
}));
router.get('/leaves/:leaveId', requireAnyPermission('hr.leaves.view', 'hr.leaves.create', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await leavesSvc.getLeaveDetail(req.auth, s.uuid.parse(req.params.leaveId)) });
}));
router.post('/leaves/:leaveId/approve', requireAnyPermission('hr.leaves.approve', 'hr.write'), wrap(async (req, res) => {
  const { remarks } = s.leaveDecisionSchema.parse(req.body || {});
  res.json({ success: true, data: await leavesSvc.decideLeaveRequest(req.auth, s.uuid.parse(req.params.leaveId), 'APPROVED', remarks, req) });
}));
router.post('/leaves/:leaveId/reject', requireAnyPermission('hr.leaves.reject', 'hr.write'), wrap(async (req, res) => {
  const { remarks } = s.leaveDecisionSchema.parse(req.body || {});
  res.json({ success: true, data: await leavesSvc.decideLeaveRequest(req.auth, s.uuid.parse(req.params.leaveId), 'REJECTED', remarks, req) });
}));
router.post('/leaves/:leaveId/request-information', requireAnyPermission('hr.leaves.approve', 'hr.write'), wrap(async (req, res) => {
  const { remarks } = s.leaveDecisionSchema.parse(req.body || {});
  res.json({ success: true, data: await leavesSvc.decideLeaveRequest(req.auth, s.uuid.parse(req.params.leaveId), 'INFO_REQUESTED', remarks, req) });
}));

// --- Payroll ---
router.get('/payroll/summary', requireAnyPermission('hr.payroll.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.getPayrollSummary() });
}));
router.get('/payroll/components', requireAnyPermission('hr.payroll.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.listComponents() });
}));
router.post('/payroll/components', requireAnyPermission('hr.payroll.prepare', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await payrollSvc.createComponent(req.auth, s.salaryComponentSchema.parse(req.body), req) });
}));
router.get('/payroll/salary-structures', requireAnyPermission('hr.payroll.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.listStructures() });
}));
router.post('/payroll/salary-structures', requireAnyPermission('hr.payroll.prepare', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await payrollSvc.createStructure(req.auth, s.salaryStructureSchema.parse(req.body), req) });
}));
router.patch('/payroll/salary-structures/:id', requireAnyPermission('hr.payroll.prepare', 'hr.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.updateStructure(req.auth, s.uuid.parse(req.params.id), s.salaryStructureSchema.partial().parse(req.body), req) });
}));
router.get('/payroll/periods', requireAnyPermission('hr.payroll.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.listPeriods() });
}));
router.post('/payroll/periods', requireAnyPermission('hr.payroll.prepare', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await payrollSvc.createPeriod(req.auth, s.payrollPeriodSchema.parse(req.body), req) });
}));
router.post('/payroll/runs', requireAnyPermission('hr.payroll.prepare', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await payrollSvc.createAndPrepareRun(req.auth, s.payrollRunCreateSchema.parse(req.body), req) });
}));
router.get('/payroll/runs/:runId', requireAnyPermission('hr.payroll.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.getRunDetail(s.uuid.parse(req.params.runId)) });
}));
router.post('/payroll/runs/:runId/finalize', requireAnyPermission('hr.payroll.finalize'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.finalizeRun(req.auth, s.uuid.parse(req.params.runId), req) });
}));
router.get('/payroll/payslips', requireAnyPermission('hr.payroll.view', 'hr.employees.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.listPayslips(req.auth, req.query) });
}));
router.get('/payroll/history', requireAnyPermission('hr.payroll.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await payrollSvc.listPayrollHistory() });
}));

// --- Recruitment ---
router.get('/recruitment/jobs', requireAnyPermission('hr.recruitment.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await recruitmentSvc.listJobs(req.query) });
}));
router.get('/recruitment/jobs/:jobId', requireAnyPermission('hr.recruitment.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await recruitmentSvc.getJobDetail(s.uuid.parse(req.params.jobId)) });
}));
router.post('/recruitment/jobs', requireAnyPermission('hr.recruitment.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await recruitmentSvc.createJob(req.auth, s.jobOpeningSchema.parse(req.body), req) });
}));
router.patch('/recruitment/jobs/:jobId', requireAnyPermission('hr.recruitment.manage', 'hr.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await recruitmentSvc.updateJob(req.auth, s.uuid.parse(req.params.jobId), s.jobOpeningSchema.partial().parse(req.body), req) });
}));
router.get('/recruitment/candidates', requireAnyPermission('hr.recruitment.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await recruitmentSvc.listCandidates(req.query) });
}));
router.get('/recruitment/applications/:applicationId', requireAnyPermission('hr.recruitment.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await recruitmentSvc.getApplicationDetail(s.uuid.parse(req.params.applicationId)) });
}));
router.post('/recruitment/candidates', requireAnyPermission('hr.recruitment.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await recruitmentSvc.createCandidateApplication(req.auth, s.candidateCreateSchema.parse(req.body), req) });
}));
router.patch('/recruitment/applications/:applicationId/stage', requireAnyPermission('hr.recruitment.manage', 'hr.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await recruitmentSvc.updateApplicationStage(req.auth, s.uuid.parse(req.params.applicationId), s.stageUpdateSchema.parse(req.body), req) });
}));
router.post('/recruitment/interviews', requireAnyPermission('hr.recruitment.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await recruitmentSvc.scheduleInterview(req.auth, s.interviewCreateSchema.parse(req.body), req) });
}));
router.post('/recruitment/interviews/:interviewId/feedback', requireAnyPermission('hr.recruitment.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await recruitmentSvc.submitInterviewFeedback(req.auth, s.uuid.parse(req.params.interviewId), s.interviewFeedbackSchema.parse(req.body), req) });
}));
router.post('/recruitment/applications/:applicationId/offers', requireAnyPermission('hr.recruitment.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await recruitmentSvc.issueOffer(req.auth, s.uuid.parse(req.params.applicationId), s.offerCreateSchema.parse(req.body), req) });
}));
router.post('/recruitment/applications/:applicationId/convert-to-employee', requireAnyPermission('hr.recruitment.manage', 'hr.employees.create'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await recruitmentSvc.convertToEmployee(req.auth, s.uuid.parse(req.params.applicationId), req.body || {}, req) });
}));

// --- Documents ---
router.get('/documents/categories', requireAnyPermission('hr.documents.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await docsSvc.listCategories() });
}));
router.post('/documents/categories', requireAnyPermission('hr.documents.manage', 'hr.settings.manage'), wrap(async (req, res) => {
  const body = z.object({ code: z.string().min(2), name: z.string().min(2), isRequired: z.boolean().default(false), hasExpiry: z.boolean().default(false) }).parse(req.body);
  res.status(201).json({ success: true, data: await docsSvc.createCategory(req.auth, body, req) });
}));
router.get('/documents/missing', requireAnyPermission('hr.documents.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await docsSvc.listMissingDocuments() });
}));
router.get('/documents/expiring', requireAnyPermission('hr.documents.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await docsSvc.listExpiringDocuments(req.query.days) });
}));
router.post('/documents/upload-url', requireAnyPermission('hr.documents.upload', 'hr.documents.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await docsSvc.requestUploadUrl(req.auth, s.documentUploadUrlSchema.parse(req.body)) });
}));
router.get('/documents', requireAnyPermission('hr.documents.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await docsSvc.listDocuments(req.auth, req.query) });
}));
router.post('/documents', requireAnyPermission('hr.documents.upload', 'hr.documents.manage'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await docsSvc.createDocument(req.auth, s.documentCreateSchema.parse(req.body), req) });
}));
router.get('/documents/:documentId/download-url', requireAnyPermission('hr.documents.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await docsSvc.getSignedDownload(req.auth, s.uuid.parse(req.params.documentId)) });
}));
router.delete('/documents/:documentId', requireAnyPermission('hr.documents.manage'), wrap(async (req, res) => {
  res.json({ success: true, data: await docsSvc.deleteDocument(req.auth, s.uuid.parse(req.params.documentId), req) });
}));

// --- Performance ---
router.get('/performance/reviews', requireAnyPermission('hr.performance.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.listReviews(req.auth, req.query) });
}));
router.post('/performance/reviews', requireAnyPermission('hr.performance.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await perfExitSvc.createReview(req.auth, s.performanceReviewSchema.parse(req.body), req) });
}));
router.get('/performance/goals', requireAnyPermission('hr.performance.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.listGoals(req.auth, req.query) });
}));
router.post('/performance/goals', requireAnyPermission('hr.performance.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await perfExitSvc.createGoal(req.auth, s.performanceGoalSchema.parse(req.body), req) });
}));
router.patch('/performance/goals/:goalId', requireAnyPermission('hr.performance.manage', 'hr.performance.view'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.updateGoalProgress(req.auth, s.uuid.parse(req.params.goalId), s.goalProgressSchema.parse(req.body), req) });
}));
router.get('/performance/training', requireAnyPermission('hr.performance.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.listTraining(req.query) });
}));
router.post('/performance/training', requireAnyPermission('hr.performance.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await perfExitSvc.createTraining(req.auth, s.trainingRecordSchema.parse(req.body), req) });
}));
router.get('/performance/warnings', requireAnyPermission('hr.performance.manage', 'hr.performance.view'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.listWarnings() });
}));
router.post('/performance/warnings', requireAnyPermission('hr.performance.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await perfExitSvc.createWarning(req.auth, s.warningCreateSchema.parse(req.body), req) });
}));
router.get('/performance/rewards', requireAnyPermission('hr.performance.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.listRewards() });
}));
router.post('/performance/rewards', requireAnyPermission('hr.performance.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await perfExitSvc.createReward(req.auth, s.rewardCreateSchema.parse(req.body), req) });
}));

// --- Exit Management ---
router.get('/exits', requireAnyPermission('hr.exits.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.listResignations(req.auth, req.query) });
}));
router.get('/exits/former-employees', requireAnyPermission('hr.exits.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.listFormerEmployees() });
}));
router.post('/exits/resignations', requireAnyPermission('hr.exits.view', 'hr.exits.manage', 'hr.read'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await perfExitSvc.submitResignation(req.auth, s.resignationCreateSchema.parse(req.body), req) });
}));
router.get('/exits/resignations/:resignationId', requireAnyPermission('hr.exits.view', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.getResignationDetail(s.uuid.parse(req.params.resignationId)) });
}));
router.post('/exits/resignations/:resignationId/approve', requireAnyPermission('hr.exits.manage', 'hr.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.approveResignation(req.auth, s.uuid.parse(req.params.resignationId), req.body || {}, req) });
}));
router.post('/exits/resignations/:resignationId/asset-clearance', requireAnyPermission('hr.exits.manage', 'hr.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await perfExitSvc.recordAssetClearance(req.auth, s.uuid.parse(req.params.resignationId), s.assetClearanceSchema.parse(req.body), req) });
}));
router.post('/exits/resignations/:resignationId/settlement-status', requireAnyPermission('hr.exits.manage', 'accounts.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await perfExitSvc.updateSettlementCoordination(req.auth, s.uuid.parse(req.params.resignationId), req.body || {}, req) });
}));

// --- Daily Tasks & Work Reports ---
router.get('/tasks/summary', requireAnyPermission('hr.tasks.view', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.getTasksSummary(req.auth) });
}));
router.get('/tasks', requireAnyPermission('hr.tasks.view', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.listTasks(req.auth, req.query) });
}));
router.post('/tasks', requireAnyPermission('hr.tasks.create', 'hr.tasks.manage', 'hr.write', 'tasks.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await tasksReportsSvc.createTask(req.auth, s.hrTaskCreateSchema.parse(req.body), req) });
}));
router.get('/tasks/:taskId', requireAnyPermission('hr.tasks.view', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.getTaskDetail(req.auth, s.uuid.parse(req.params.taskId)) });
}));
router.patch('/tasks/:taskId', requireAnyPermission('hr.tasks.manage', 'hr.write', 'tasks.write'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.updateTask(req.auth, s.uuid.parse(req.params.taskId), s.hrTaskUpdateSchema.parse(req.body), req) });
}));
router.post('/tasks/:taskId/comments', requireAnyPermission('hr.tasks.view', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
  res.status(201).json({ success: true, data: await tasksReportsSvc.addTaskComment(req.auth, s.uuid.parse(req.params.taskId), body) });
}));

router.get('/work-reports', requireAnyPermission('hr.tasks.view', 'hr.tasks.review', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.listWorkReports(req.auth, req.query) });
}));
router.get('/work-reports/:reportId', requireAnyPermission('hr.tasks.view', 'hr.tasks.review', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.getWorkReportDetail(req.auth, s.uuid.parse(req.params.reportId)) });
}));
router.post('/work-reports', requireAnyPermission('hr.tasks.view', 'hr.tasks.manage', 'hr.write', 'tasks.write'), wrap(async (req, res) => {
  res.status(201).json({ success: true, data: await tasksReportsSvc.submitWorkReport(req.auth, s.workReportCreateSchema.parse(req.body), req) });
}));
router.post('/work-reports/:reportId/review', requireAnyPermission('hr.tasks.review', 'hr.tasks.manage'), wrap(async (req, res) => {
  const { remarks } = z.object({ remarks: z.string().max(2000).optional() }).parse(req.body || {});
  res.json({ success: true, data: await tasksReportsSvc.reviewWorkReport(req.auth, s.uuid.parse(req.params.reportId), 'REVIEWED', remarks, req) });
}));
router.post('/work-reports/:reportId/request-update', requireAnyPermission('hr.tasks.review', 'hr.tasks.manage'), wrap(async (req, res) => {
  const { remarks } = z.object({ remarks: z.string().max(2000).optional() }).parse(req.body || {});
  res.json({ success: true, data: await tasksReportsSvc.reviewWorkReport(req.auth, s.uuid.parse(req.params.reportId), 'UPDATE_REQUESTED', remarks, req) });
}));

// --- Sales Daily Work Logs (Read-only for HR) ---
router.get('/sales-daily-work-logs', requireAnyPermission('hr.tasks.view', 'hr.tasks.review', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.listSalesDailyWorkLogsForHr(req.auth, req.query) });
}));
router.get('/sales-daily-work-logs/:id', requireAnyPermission('hr.tasks.view', 'hr.tasks.review', 'hr.tasks.manage', 'hr.read', 'tasks.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.getSalesDailyWorkLogDetailForHr(req.auth, s.uuid.parse(req.params.id)) });
}));

// --- Reports, Notifications, Settings ---
router.get('/reports/:kind', requireAnyPermission('hr.reports.view', 'hr.read', 'reports.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.getHrReport(req.params.kind, req.query) });
}));
router.get('/notifications', requireAnyPermission('hr.notifications.view', 'hr.read', 'notifications.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.listNotifications(req.auth) });
}));
router.post('/notifications/read-all', requireAnyPermission('hr.notifications.view', 'hr.read', 'notifications.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.markAllNotificationsRead(req.auth) });
}));
router.get('/settings', requireAnyPermission('hr.settings.manage', 'hr.read'), wrap(async (req, res) => {
  res.json({ success: true, data: await tasksReportsSvc.listSettings() });
}));
router.put('/settings/:key', requireAnyPermission('hr.settings.manage'), wrap(async (req, res) => {
  const { value } = z.object({ value: z.any() }).parse(req.body);
  res.json({ success: true, data: await tasksReportsSvc.upsertSetting(req.auth, req.params.key, value, req) });
}));

// --- My Account / Self-Service Profile ---
router.get('/account', wrap(async (req, res) => {
  res.json({ success: true, data: await accountSvc.getMyAccount(req.auth) });
}));

router.patch('/account', wrap(async (req, res) => {
  const body = z
    .object({
      fullName: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().max(30).nullable().optional(),
      preferences: z
        .object({
          emailNotifications: z.boolean().optional(),
          inAppNotifications: z.boolean().optional(),
          leaveAlerts: z.boolean().optional(),
          recruitmentAlerts: z.boolean().optional(),
          language: z.enum(['en', 'hi']).optional(),
          theme: z.enum(['light', 'mint']).optional(),
          compactView: z.boolean().optional()
        })
        .optional()
    })
    .parse(req.body || {});
  res.json({ success: true, data: await accountSvc.updateMyAccount(req.auth, body, req) });
}));

router.post('/account/change-password', wrap(async (req, res) => {
  const body = z
    .object({
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().trim().min(8).max(128)
    })
    .parse(req.body || {});
  res.json({ success: true, data: await accountSvc.changeMyPassword(req.auth, body, req) });
}));

module.exports = router;
