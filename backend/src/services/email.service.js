'use strict';

const emailjs = require('@emailjs/nodejs');
const { env } = require('../config/env');
const { logger } = require('../config/logger');

function ensureEmailJsConfigured() {
  if (
    !env.EMAILJS_SERVICE_ID ||
    !env.EMAILJS_TEMPLATE_ID ||
    !env.EMAILJS_PUBLIC_KEY ||
    !env.EMAILJS_PRIVATE_KEY
  ) {
    const error = new Error(
      'Email delivery is not configured. Set EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY and EMAILJS_PRIVATE_KEY.'
    );
    error.statusCode = 503;
    throw error;
  }
}

async function sendEmail({ templateParams = {}, templateId } = {}, client = emailjs) {
  ensureEmailJsConfigured();
  const targetTemplateId = templateId || env.EMAILJS_TEMPLATE_ID;

  try {
    return await client.send(
      env.EMAILJS_SERVICE_ID,
      targetTemplateId,
      templateParams,
      {
        publicKey: env.EMAILJS_PUBLIC_KEY,
        privateKey: env.EMAILJS_PRIVATE_KEY
      }
    );
  } catch (err) {
    const providerStatus = err?.status || null;
    const providerText = err?.text || err?.message || 'Unknown EmailJS error';
    logger.error(
      { providerStatus, providerText, serviceId: env.EMAILJS_SERVICE_ID, templateId: targetTemplateId },
      'EmailJS delivery failed'
    );

    const isApiDisabled =
      providerStatus === 403 && /api access is disabled/i.test(String(providerText));
    const message = isApiDisabled
      ? 'EmailJS rejected server-side API access (403): enable "Allow EmailJS API for non-browser applications" in EmailJS Dashboard -> Account -> Security.'
      : `Unable to deliver the email (${providerStatus || 'error'}): ${providerText}`;

    const error = new Error(message);
    error.statusCode = 502;
    error.cause = err;
    throw error;
  }
}

async function sendTransactionalEmail({
  to,
  toName = '',
  subject = '',
  text = '',
  activationLink = '',
  expiryHours = env.INVITATION_EXPIRY_HOURS || 48,
  templateParams = {},
  templateId
}) {
  const mergedParams = {
    to_email: to,
    to_name: toName,
    activation_link: activationLink,
    expiry_hours: expiryHours,
    ...(subject ? { subject } : {}),
    ...(text ? { message: text } : {}),
    ...templateParams
  };

  return sendEmail({ templateParams: mergedParams, templateId });
}

module.exports = { sendEmail, sendTransactionalEmail };
