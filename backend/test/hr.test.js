'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../src/app');
const hrSchemas = require('../src/modules/hr/hr.schemas');
const { validateUploadMeta } = require('../src/services/storage.service');
const { sendEmail } = require('../src/services/email.service');

test('HR endpoints reject unauthenticated requests with 401', async () => {
  const endpoints = [
    ['get', '/api/v1/hr/dashboard/summary'],
    ['get', '/api/v1/hr/employees'],
    ['get', '/api/v1/hr/leaves'],
    ['get', '/api/v1/hr/leaves/export'],
    ['get', '/api/v1/hr/payroll/summary'],
    ['get', '/api/v1/hr/recruitment/jobs'],
    ['get', '/api/v1/hr/recruitment/jobs/00000000-0000-4000-8000-000000000001'],
    ['get', '/api/v1/hr/recruitment/applications/00000000-0000-4000-8000-000000000001'],
    ['get', '/api/v1/hr/documents'],
    ['get', '/api/v1/hr/tasks'],
    ['get', '/api/v1/hr/work-reports'],
    ['get', '/api/v1/hr/work-reports/00000000-0000-4000-8000-000000000001'],
    ['get', '/api/v1/hr/account'],
    ['patch', '/api/v1/hr/account'],
    ['post', '/api/v1/hr/account/change-password'],
    ['get', '/api/v1/hr/employees/00000000-0000-4000-8000-000000000001/invitation'],
    ['post', '/api/v1/hr/employees/00000000-0000-4000-8000-000000000001/invitation/revoke'],
    ['post', '/api/v1/hr/employees/00000000-0000-4000-8000-000000000001/deactivate'],
    ['post', '/api/v1/hr/employees/00000000-0000-4000-8000-000000000001/reactivate'],
    ['delete', '/api/v1/hr/employees/00000000-0000-4000-8000-000000000001'],
    ['get', '/api/v1/auth/me'],
    ['get', '/api/v1/sales/dashboard/summary'],
    ['get', '/api/v1/sales/dashboard/clients'],
    ['get', '/api/v1/sales/dashboard/projects'],
    ['get', '/api/v1/sales/dashboard/orders'],
    ['get', '/api/v1/sales/dashboard/follow-ups']
  ];

  for (const [method, url] of endpoints) {
    const res = await request(app)[method](url);
    assert.equal(res.status, 401, `${method.toUpperCase()} ${url} should return 401`);
  }
});

test('HR schemas validate employee and leave payloads strictly', () => {
  assert.throws(() =>
    hrSchemas.employeeCreateSchema.parse({ employeeCode: 'E1', fullName: 'A', departmentId: 'not-a-uuid' })
  );

  const validEmp = hrSchemas.employeeCreateSchema.parse({
    employeeCode: 'EMP-1001',
    fullName: 'Anita Rao',
    email: 'anita.rao@meldima.com',
    departmentId: '00000000-0000-4000-8000-000000000001'
  });
  assert.equal(validEmp.employmentType, 'FULL_TIME');

  assert.throws(() =>
    hrSchemas.leaveRequestCreateSchema.parse({
      leaveTypeId: 'not-a-uuid',
      startDate: '2026-12-28',
      endDate: '2026-12-29',
      reason: 'No'
    })
  );

  const validLeave = hrSchemas.leaveRequestCreateSchema.parse({
    leaveTypeId: '00000000-0000-4000-8000-000000000002',
    startDate: '2026-12-28',
    endDate: '2026-12-29',
    reason: 'Family function out of town'
  });
  assert.ok(validLeave.startDate instanceof Date);
  assert.ok(validLeave.endDate instanceof Date);

  const validDecision = hrSchemas.leaveDecisionSchema.parse({ remarks: 'Approved for 2 days' });
  assert.equal(validDecision.remarks, 'Approved for 2 days');

  const validReport = hrSchemas.workReportCreateSchema.parse({
    reportDate: '2026-12-28',
    summary: 'Vendor follow-up, quotation comparison and fabric availability check.'
  });
  assert.ok(validReport.reportDate instanceof Date);
  assert.equal(validReport.hours, undefined);
  assert.equal(validReport.blockers, undefined);

  const validJob = hrSchemas.jobOpeningSchema.parse({
    jobCode: 'job-samp-01',
    title: 'Sampling Executive',
    departmentId: '00000000-0000-4000-8000-000000000001',
    openingsCount: 2
  });
  assert.equal(validJob.jobCode, 'JOB-SAMP-01');
  assert.equal(validJob.status, 'OPEN');

  const validInvitedEmp = hrSchemas.employeeCreateSchema.parse({
    fullName: 'Riya Sharma',
    email: 'riya@meldima.com',
    departmentId: '00000000-0000-4000-8000-000000000001',
    setupAccount: true,
    sendInvitation: true,
    initialPassword: 'password8'
  });
  assert.equal(validInvitedEmp.setupAccount, true);
  assert.equal(validInvitedEmp.sendInvitation, true);
});

test('Invitation status endpoint rejects invalid token safely', async () => {
  const res = await request(app).get('/api/v1/auth/invitation-status?token=short');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.valid, false);
  assert.equal(res.body.data.status, 'INVALID');
});

test('EmailJS service passes exact invitation templateParams', async () => {
  let captured = null;
  const mockClient = {
    async send(serviceId, templateId, templateParams, options) {
      captured = { serviceId, templateId, templateParams, options };
      return { status: 200, text: 'OK' };
    }
  };
  await sendEmail(
    {
      templateParams: {
        to_email: 'anita@meldima.com',
        to_name: 'Anita Rao',
        activation_link: 'http://localhost:3000/accept-invite?token=abc123',
        expiry_hours: 48
      }
    },
    mockClient
  );
  assert.ok(captured);
  assert.deepEqual(captured.templateParams, {
    to_email: 'anita@meldima.com',
    to_name: 'Anita Rao',
    activation_link: 'http://localhost:3000/accept-invite?token=abc123',
    expiry_hours: 48
  });
  assert.ok(captured.options.publicKey);
  assert.ok(captured.options.privateKey);
});

test('Storage validation blocks unsupported MIME types and oversized files', () => {
  assert.throws(() =>
    validateUploadMeta({ fileName: 'script.exe', mimeType: 'application/x-msdownload', sizeBytes: 512 })
  );
  assert.throws(() =>
    validateUploadMeta({ fileName: 'huge.pdf', mimeType: 'application/pdf', sizeBytes: 20 * 1024 * 1024 })
  );
  const safe = validateUploadMeta({
    fileName: '../aadhaar card.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 2048
  });
  assert.equal(safe, 'aadhaar_card.pdf');
});
