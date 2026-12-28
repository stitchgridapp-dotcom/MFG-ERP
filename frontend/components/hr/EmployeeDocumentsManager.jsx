"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { supabase } from "@/lib/supabase";

const DOCUMENTS = [
  { code: "EMPLOYEE_PHOTO", name: "Employee Photo", note: "Profile photograph", recommended: true, imageOnly: true },
  { code: "AADHAAR_CARD", name: "Aadhaar Card", note: "Identity proof" },
  { code: "PAN_CARD", name: "PAN Card", note: "Tax identification" },
  { code: "EDUCATION_CERTIFICATE", name: "Education Certificate", note: "Degree / Diploma / ITI" },
  { code: "EXPERIENCE_LETTER", name: "Experience Letter", note: "Previous work experience" },
  { code: "RESUME_CV", name: "Resume / CV", note: "Updated resume" },
  { code: "SKILL_CERTIFICATE", name: "Skill Certificate", note: "Training / skill certifications" }
];
const MAX_BYTES = 10 * 1024 * 1024;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf";

function formatSize(bytes) {
  if (!bytes) return "";
  return bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
}
function Icon({ name }) {
  const paths = {
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4"/><path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2"/></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
    replace: <><path d="M20 7h-5V2"/><path d="M20 7a8 8 0 0 0-14-3L4 6M4 17h5v5"/><path d="M4 17a8 8 0 0 0 14 3l2-2"/></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></>,
    check: <path d="m5 12 4 4L19 6"/>
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="emp-doc-icon">{paths[name]}</svg>;
}

export default function EmployeeDocumentsManager({ employeeId }) {
  const [categories, setCategories] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [busy, setBusy] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(null);
  const inputRefs = useRef({});

  const categoryByCode = useMemo(() => {
    const map = new Map();
    categories.forEach((category) => map.set(String(category.code).toUpperCase(), category));
    return map;
  }, [categories]);

  async function load() {
    const [cats, docs] = await Promise.all([
      apiFetch("/hr/documents/categories"),
      apiFetch(`/hr/documents?employeeId=${encodeURIComponent(employeeId)}`)
    ]);
    setCategories(cats || []);
    setDocuments(docs || []);
  }

  useEffect(() => {
    if (employeeId) load().catch((err) => setError(err.message || "Unable to load employee documents."));
  }, [employeeId]);

  function currentDocument(code) {
    const category = categoryByCode.get(code);
    return documents.find((doc) => doc.categoryId === category?.id) || null;
  }

  async function upload(code, file) {
    if (!file) return;
    const definition = DOCUMENTS.find((item) => item.code === code);
    const max = definition?.imageOnly ? PHOTO_MAX_BYTES : MAX_BYTES;
    if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type)) {
      setError("Please select a JPG, PNG, WEBP or PDF file.");
      return;
    }
    if (file.size > max) {
      setError(`File size must be below ${definition?.imageOnly ? "5 MB" : "10 MB"}.`);
      return;
    }
    const category = categoryByCode.get(code);
    if (!category) {
      setError(`Document category "${definition?.name}" is not configured. Please run the HR document category setup.`);
      return;
    }
    setError("");
    setMessage("");
    setBusy((prev) => ({ ...prev, [code]: true }));
    try {
      const upload = await apiFetch("/hr/documents/upload-url", {
        method: "POST",
        body: JSON.stringify({ employeeId, fileName: file.name, mimeType: file.type, sizeBytes: file.size })
      });
      const { error: storageError } = await supabase.storage
        .from(upload.bucket)
        .uploadToSignedUrl(upload.storagePath, upload.token, file, { contentType: file.type, upsert: false });
      if (storageError) throw storageError;

      const previousDocument = currentDocument(code);
      await apiFetch("/hr/documents", {
        method: "POST",
        body: JSON.stringify({
          employeeId,
          categoryId: category.id,
          title: file.name,
          storagePath: upload.storagePath,
          mimeType: file.type,
          sizeBytes: file.size
        })
      });
      if (previousDocument) {
        try { await apiFetch(`/hr/documents/${previousDocument.id}`, { method: "DELETE" }); } catch (cleanupError) { console.warn("Old document cleanup failed", cleanupError); }
      }
      await load();
      setMessage(`${definition.name} uploaded successfully.`);
    } catch (err) {
      setError(err.message || "Document upload failed. Please try again.");
    } finally {
      setBusy((prev) => ({ ...prev, [code]: false }));
      if (inputRefs.current[code]) inputRefs.current[code].value = "";
    }
  }

  async function openDocument(doc) {
    try {
      const result = await apiFetch(`/hr/documents/${doc.id}/download-url`);
      setPreview({ ...doc, url: result.signedUrl });
      window.open(result.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err.message || "Unable to open document.");
    }
  }

  return (
    <section className="hr-card emp-documents-panel">
      <div className="emp-docs-heading">
        <span className="emp-docs-heading-icon"><Icon name="file" /></span>
        <div><h2>Documents &amp; Verification</h2><p>Manage employee documents. You can view, replace or remove documents anytime.</p></div>
      </div>
      {error && <div className="emp-doc-feedback is-error" role="alert">{error}</div>}
      {message && <div className="emp-doc-feedback is-success" role="status">{message}</div>}
      <div className="emp-docs-grid">
        {DOCUMENTS.map((item) => {
          const doc = currentDocument(item.code);
          const loading = !!busy[item.code];
          const isImage = doc?.mimeType?.startsWith("image/");
          return (
            <article className="emp-doc-card" key={item.code}>
              <div className="emp-doc-card-title">
                <h3>{item.name}</h3>
                <span className={item.recommended ? "emp-doc-tag is-recommended" : "emp-doc-tag"}>{item.recommended ? "Recommended" : "Optional"}</span>
              </div>
              <p className="emp-doc-note">{item.note}</p>
              {doc ? (
                <div className="emp-doc-file">
                  <div className="emp-doc-file-preview">
                    {isImage ? <span className="emp-doc-file-image">IMG</span> : <Icon name="file" />}
                  </div>
                  <div className="emp-doc-file-meta">
                    <strong title={doc.title}>{doc.title}</strong>
                    <small>{doc.mimeType?.split("/").pop()?.toUpperCase()} · {formatSize(Number(doc.sizeBytes))}</small>
                    <span className="emp-doc-uploaded"><Icon name="check" /> Uploaded</span>
                    <div className="emp-doc-actions">
                      <button type="button" onClick={() => openDocument(doc)}><Icon name="eye" /> View</button>
                      <button type="button" onClick={() => inputRefs.current[item.code]?.click()} disabled={loading}><Icon name="replace" /> Replace</button>
                      <button type="button" className="is-danger" onClick={async () => { if (!window.confirm(`Delete ${doc.title}? This cannot be undone.`)) return; setBusy((prev) => ({ ...prev, [item.code]: true })); setError(""); try { await apiFetch(`/hr/documents/${doc.id}`, { method: "DELETE" }); await load(); setMessage(`${item.name} deleted.`); } catch (err) { setError(err.message || "Unable to delete document."); } finally { setBusy((prev) => ({ ...prev, [item.code]: false })); } }} disabled={loading}><Icon name="trash" /> Delete</button>
                    </div>
                  </div>
                </div>
              ) : (
                <label className="emp-doc-upload">
                  <input ref={(node) => { inputRefs.current[item.code] = node; }} type="file" accept={item.imageOnly ? "image/jpeg,image/png,image/webp" : ACCEPT} onChange={(event) => upload(item.code, event.target.files?.[0])} disabled={loading} />
                  <Icon name="upload" />
                  <span>{loading ? "Uploading…" : "Choose file to upload"}</span>
                  <small>{item.imageOnly ? "JPG, PNG, WEBP · Max 5 MB" : "JPG, PNG, WEBP, PDF · Max 10 MB"}</small>
                </label>
              )}
            </article>
          );
        })}
      </div>
      <div className="emp-docs-guidance">
        <strong>Accepted Formats &amp; Limits</strong>
        <ul><li>Supported files: JPG, PNG, WEBP, PDF</li><li>Maximum size: 10 MB per document (Photo: 5 MB)</li><li>Documents can be uploaded or replaced anytime.</li></ul>
      </div>
      {preview && <span className="sr-only" aria-live="polite">Opened {preview.title}</span>}
    </section>
  );
}
