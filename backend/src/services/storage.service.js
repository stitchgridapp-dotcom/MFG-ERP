'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const { supabaseAdmin } = require('../config/supabase');
const { logger } = require('../config/logger');

const DEFAULT_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'hr-documents';
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

let bucketReadyPromise = null;

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

function sanitizeFileName(name) {
  const base = path.basename(String(name || 'document')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'document';
}

function validateUploadMeta({ fileName, mimeType, sizeBytes }) {
  if (!ALLOWED_MIME_TYPES.has(String(mimeType || '').toLowerCase())) {
    throw fail('Unsupported file type. Allowed: PDF, PNG, JPG, WEBP, DOC, DOCX.', 422);
  }
  const bytes = Number(sizeBytes);
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_FILE_BYTES) {
    throw fail('File size must be between 1 byte and 10 MB.', 422);
  }
  return sanitizeFileName(fileName);
}

function buildStoragePath(folder, fileName) {
  const clean = sanitizeFileName(fileName);
  const unique = crypto.randomUUID().slice(0, 8);
  return `${folder}/${Date.now()}-${unique}-${clean}`;
}

async function ensurePrivateBucket() {
  if (!supabaseAdmin) {
    throw fail('Supabase Storage admin client is not configured.', 503);
  }
  if (!bucketReadyPromise) {
    bucketReadyPromise = (async () => {
      const { data: existing, error: getErr } = await supabaseAdmin.storage.getBucket(DEFAULT_BUCKET);
      if (existing && !getErr) return existing;

      const { data: created, error: createErr } = await supabaseAdmin.storage.createBucket(DEFAULT_BUCKET, {
        public: false,
        fileSizeLimit: MAX_FILE_BYTES,
        allowedMimeTypes: Array.from(ALLOWED_MIME_TYPES)
      });

      if (createErr) {
        // Ignore race condition if another process created the bucket concurrently
        const { data: retryExisting } = await supabaseAdmin.storage.getBucket(DEFAULT_BUCKET);
        if (retryExisting) return retryExisting;
        logger.error({ err: createErr, bucket: DEFAULT_BUCKET }, 'Failed to ensure private Supabase Storage bucket');
        throw fail(`Storage bucket "${DEFAULT_BUCKET}" could not be initialized: ${createErr.message}`, 502);
      }
      logger.info({ bucket: DEFAULT_BUCKET }, 'Created private Supabase Storage bucket');
      return created;
    })().catch((err) => {
      bucketReadyPromise = null;
      throw err;
    });
  }
  return bucketReadyPromise;
}

async function createSignedUploadUrl({ folder, fileName, mimeType, sizeBytes }) {
  const cleanName = validateUploadMeta({ fileName, mimeType, sizeBytes });
  const storagePath = buildStoragePath(folder, cleanName);

  await ensurePrivateBucket();

  const { data, error } = await supabaseAdmin.storage
    .from(DEFAULT_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data?.signedUrl) {
    logger.error({ err: error, bucket: DEFAULT_BUCKET, storagePath }, 'Supabase createSignedUploadUrl failed');
    throw fail(
      `Unable to generate private upload URL: ${error?.message || 'missing signedUrl from Supabase'}`,
      502
    );
  }

  return {
    bucket: DEFAULT_BUCKET,
    storagePath,
    signedUrl: data.signedUrl,
    token: data.token
  };
}

async function deleteStoredFile(storagePath) {
  if (!supabaseAdmin) throw fail('Supabase Storage admin client is not configured.', 503);
  const { error } = await supabaseAdmin.storage.from(DEFAULT_BUCKET).remove([storagePath]);
  if (error) {
    logger.error({ err: error, bucket: DEFAULT_BUCKET, storagePath }, 'Supabase remove file failed');
    throw fail(`Unable to remove the stored document: ${error.message}`, 502);
  }
}

async function createSignedDownloadUrl(storagePath, expiresInSeconds = 120) {
  await ensurePrivateBucket();

  const { data, error } = await supabaseAdmin.storage
    .from(DEFAULT_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    logger.error({ err: error, bucket: DEFAULT_BUCKET, storagePath }, 'Supabase createSignedUrl failed');
    throw fail(
      `Unable to generate private download URL: ${error?.message || 'missing signedUrl from Supabase'}`,
      502
    );
  }

  return { signedUrl: data.signedUrl, expiresInSeconds };
}

module.exports = {
  DEFAULT_BUCKET,
  MAX_FILE_BYTES,
  ALLOWED_MIME_TYPES,
  validateUploadMeta,
  ensurePrivateBucket,
  createSignedUploadUrl,
  createSignedDownloadUrl,
  deleteStoredFile
};
