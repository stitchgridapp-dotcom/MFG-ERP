'use strict';

require('dotenv').config();

const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { createClient } = require('@supabase/supabase-js');

const prisma = new PrismaClient({ log: ['error'] });
const APPLY = process.argv.includes('--apply');
const SEND_RESET_EMAILS = process.argv.includes('--send-reset-emails');
const LIMIT_ARG = process.argv.find(arg => arg.startsWith('--limit='));
const LIMIT = LIMIT_ARG ? Number(LIMIT_ARG.slice('--limit='.length)) : undefined;

function assertConfig() {
  const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  if (LIMIT !== undefined && (!Number.isInteger(LIMIT) || LIMIT < 1)) {
    throw new Error('--limit must be a positive integer.');
  }
}

function createSupabaseAdmin() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
}

async function listSupabaseUsers(admin) {
  const usersByEmail = new Map();
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error('Could not list Supabase Auth users. Check the service-role configuration.');
    const users = data?.users || [];
    for (const user of users) {
      if (user.email) usersByEmail.set(user.email.trim().toLowerCase(), user);
    }
    if (users.length < 100) return usersByEmail;
  }
  throw new Error('Supabase Auth user listing reached the 10,000-user safety limit; no changes were made.');
}

async function main() {
  assertConfig();
  const admin = createSupabaseAdmin();

  const candidates = await prisma.user.findMany({
    where: { status: 'ACTIVE', supabaseAuthId: null },
    select: { id: true, email: true, fullName: true },
    orderBy: { createdAt: 'asc' },
    ...(LIMIT ? { take: LIMIT } : {})
  });

  console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Active ERP accounts without Supabase identity: ${candidates.length}`);
  if (!APPLY) {
    console.log('No changes made. Review the count, then rerun with --apply to provision and link identities.');
    return;
  }

  const identities = await listSupabaseUsers(admin);
  const summary = { linked: 0, skippedUnverified: 0, skippedConflict: 0, failed: 0, resetEmailsSent: 0, resetEmailFailures: 0 };

  for (const employee of candidates) {
    const email = employee.email.trim().toLowerCase();
    let createdIdentityId = null;
    try {
      let identity = identities.get(email);
      if (identity && !identity.email_confirmed_at) {
        summary.skippedUnverified += 1;
        console.warn(`SKIP unverified Supabase identity: ${email}`);
        continue;
      }
      const ownerId = identity?.user_metadata?.erp_user_id;
      if (ownerId && ownerId !== employee.id) {
        summary.skippedConflict += 1;
        console.warn(`SKIP identity already linked to another ERP account: ${email}`);
        continue;
      }

      if (!identity) {
        const temporaryPassword = crypto.randomBytes(48).toString('base64url');
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password: temporaryPassword,
          email_confirm: false,
          user_metadata: { full_name: employee.fullName, erp_user_id: employee.id }
        });
        if (error || !data?.user?.id) throw new Error('Supabase identity provisioning failed.');
        identity = data.user;
        createdIdentityId = identity.id;
        identities.set(email, identity);
      } else if (!ownerId) {
        const { data, error } = await admin.auth.admin.updateUserById(identity.id, {
          user_metadata: { ...(identity.user_metadata || {}), full_name: employee.fullName, erp_user_id: employee.id }
        });
        if (error || !data?.user) throw new Error('Could not attach ERP metadata to the verified Supabase identity.');
        identity = data.user;
        identities.set(email, identity);
      }

      const linked = await prisma.user.updateMany({
        where: { id: employee.id, status: 'ACTIVE', supabaseAuthId: null },
        data: { supabaseAuthId: identity.id }
      });
      if (linked.count !== 1) {
        if (createdIdentityId) await admin.auth.admin.deleteUser(createdIdentityId).catch(() => {});
        summary.skippedConflict += 1;
        console.warn(`SKIP ERP account changed during linking: ${email}`);
        continue;
      }

      summary.linked += 1;
      console.log(`LINKED ERP account: ${email}`);

      if (SEND_RESET_EMAILS) {
        try {
          const { requestPasswordReset } = require('../src/modules/auth/auth-actions.service');
          await requestPasswordReset(email);
          summary.resetEmailsSent += 1;
        } catch {
          summary.resetEmailFailures += 1;
          console.warn(`RESET EMAIL FAILED (employee can use Forgot Password): ${email}`);
        }
      }
    } catch (error) {
      summary.failed += 1;
      if (createdIdentityId) await admin.auth.admin.deleteUser(createdIdentityId).catch(() => {});
      console.error(`FAILED for ERP account ${email}: ${error.message}`);
    }
  }

  console.log('Identity-linking summary:', JSON.stringify(summary));
  if (summary.failed || summary.skippedConflict || summary.skippedUnverified || summary.resetEmailFailures) {
    process.exitCode = 2;
  }
}

main()
  .catch(error => {
    console.error('Identity-linking aborted:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
