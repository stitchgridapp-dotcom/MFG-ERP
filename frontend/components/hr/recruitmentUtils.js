export function formatDepartmentLabel(name = "") {
  const trimmed = String(name).trim();
  if (!trimmed) return "—";
  if (trimmed.toUpperCase() === "HR") return "HR";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

export function formatJobDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function initials(name = "") {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "CN"
  );
}

const JOB_STATUS_LABELS = {
  OPEN: "Open",
  PAUSED: "On Hold",
  CLOSED: "Closed",
  APPLIED: "Applied",
  SHORTLISTED: "Shortlisted",
  INTERVIEW: "In Review",
  SELECTED: "Selected",
  OFFERED: "Offered",
  HIRED: "Hired",
  REJECTED: "Rejected"
};

export function statusLabel(status = "") {
  return JOB_STATUS_LABELS[String(status).toUpperCase()] || status;
}

export function statusToneClass(status = "") {
  return `rec-status-${String(status).toLowerCase()}`;
}

export function serializeJobDescription({ description = "", requirements = "", closingDate = "" }) {
  const cleanDesc = String(description || "").trim();
  const reqLines = String(requirements || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
  const cleanClose = String(closingDate || "").trim();

  const parts = [];
  if (cleanDesc) parts.push(cleanDesc);
  if (reqLines.length > 0) {
    parts.push(`[Requirements]\n${reqLines.map((l) => `- ${l}`).join("\n")}`);
  }
  if (cleanClose) {
    parts.push(`[Closing Date]\n${cleanClose}`);
  }
  return parts.join("\n\n").trim();
}

export function parseJobDescription(raw = "") {
  const text = String(raw || "");
  let description = text;
  let requirements = [];
  let closingDate = "";

  const closeMatch = text.match(/\[Closing Date\]\s*\r?\n([^\r\n]+)/i);
  if (closeMatch) {
    closingDate = closeMatch[1].trim();
    description = description.replace(closeMatch[0], "").trim();
  }

  const reqMatch = description.match(/\[Requirements\]\s*\r?\n([\s\S]*)$/i);
  if (reqMatch) {
    requirements = reqMatch[1]
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-•*]\s*/, "").trim())
      .filter(Boolean);
    description = description.replace(reqMatch[0], "").trim();
  }

  return { description, requirements, closingDate };
}
