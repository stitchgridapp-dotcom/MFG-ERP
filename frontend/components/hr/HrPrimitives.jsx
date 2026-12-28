"use client";

import Link from "next/link";
import { AlertCircle, ChevronRight, Inbox, TrendingUp } from "lucide-react";

export function TileIcon({ icon: Icon, tone = "mint", small = false }) {
  return (
    <span className={`hr-tile-icon ${small ? "hr-tile-sm" : ""} hr-tone-${tone}`} aria-hidden="true">
      {Icon && <Icon size={small ? 17 : 19} strokeWidth={1.8} />}
    </span>
  );
}

export function StatCard({ label, value, hint, icon: Icon, href, tone = "mint", trend = false }) {
  const inner = (
    <div className="hr-stat-card">
      <div className="hr-stat-head">
        <TileIcon icon={Icon} tone={tone} />
        <ChevronRight size={16} color="#56756b" />
      </div>
      <span className="hr-stat-label">{label}</span>
      <strong className="hr-stat-value">{value}</strong>
      {hint && (
        <span className="hr-stat-hint" style={trend ? { color: "#14685a", fontWeight: 600 } : undefined}>
          {trend && <TrendingUp size={15} />}
          {hint}
        </span>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="hr-stat-link">
        {inner}
      </Link>
    );
  }
  return inner;
}

export function HeroArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 420 212" className="hr-hero-art" fill="none">
      <defs>
        <linearGradient id="hrWire" x1="116" y1="200" x2="365" y2="19" gradientUnits="userSpaceOnUse">
          <stop stopColor="#94e9cc" stopOpacity=".13" />
          <stop offset="1" stopColor="#afeed8" stopOpacity=".65" />
        </linearGradient>
        <linearGradient id="hrPlane" x2="0" y2="1">
          <stop stopColor="#9ae5cd" stopOpacity=".18" />
          <stop offset="1" stopColor="#9ae5cd" stopOpacity=".025" />
        </linearGradient>
      </defs>
      <g stroke="url(#hrWire)" strokeWidth="1">
        <path d="m16 186 213-115 179 94-88 48M61 211 274 95M113 212 319 119M167 212l196-69M208 82l184 99M165 106l186 100M120 130l153 82M74 154l110 58" opacity=".54" />
        <path fill="url(#hrPlane)" d="m93 125 60-33 60 33-60 33z" />
        <path d="M93 125v27l60 33 60-33v-27m-60 33v27" />
        <path fill="url(#hrPlane)" d="m155 96 77-42 77 42-77 42z" />
        <path fill="url(#hrPlane)" d="m155 96 77 42v51l-77-42z" />
        <path fill="url(#hrPlane)" d="m232 138 77-42v51l-77 42z" />
        <path fill="url(#hrPlane)" d="m203 61 63-34 63 34-63 34z" />
        <path fill="url(#hrPlane)" d="m203 61 63 34v53l-63-34z" />
        <path fill="url(#hrPlane)" d="m266 95 63-34v53l-63 34z" />
      </g>
      <g fill="#a6eed1">
        <circle cx="329" cy="61" r="3" />
        <circle cx="155" cy="96" r="2.5" />
        <circle cx="232" cy="189" r="2.5" />
        <circle cx="373" cy="128" r="2.3" />
        <circle cx="266" cy="27" r="2.4" />
      </g>
      <circle cx="349" cy="53" r="3.5" fill="#f2c184" />
    </svg>
  );
}

export function WorkforceChart({ series = [], period = 6, onPeriod }) {
  const maxVal = Math.max(10, ...series.map((s) => s.total || 0));
  const ceil = Math.ceil(maxVal / 10) * 10 || 10;
  const axes = [ceil, Math.round(ceil * 0.75), Math.round(ceil * 0.5), Math.round(ceil * 0.25), 0];

  const toPoints = (key) =>
    series.map((item, i) => {
      const x = series.length > 1 ? (i * 600) / (series.length - 1) : 300;
      const y = 175 - ((item[key] || 0) * 175) / ceil;
      return [x, y];
    });

  const buildCurve = (pts) =>
    pts
      .map(([x, y], i, all) => {
        if (i === 0) return `M${x},${y}`;
        const [px, py] = all[i - 1];
        const mid = (px + x) / 2;
        return `C${mid},${py} ${mid},${y} ${x},${y}`;
      })
      .join(" ");

  const totalPath = buildCurve(toPoints("total"));
  const activePath = buildCurve(toPoints("active"));

  return (
    <section className="hr-panel">
      <div className="hr-card-header">
        <div>
          <h2>Workforce overview</h2>
          <p className="hr-card-subtitle">Headcount trends over time</p>
        </div>
        <select
          aria-label="Chart date range"
          className="hr-select"
          style={{ width: "auto", minHeight: "38px" }}
          value={period}
          onChange={(e) => onPeriod(Number(e.target.value) === 12 ? 12 : 6)}
        >
          <option value={6}>Last 6 months</option>
          <option value={12}>Last 12 months</option>
        </select>
      </div>

      <div style={{ display: "flex", gap: "20px", fontSize: "13px", color: "var(--hr-muted)" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
          <i style={{ width: "10px", height: "10px", borderRadius: "999px", background: "#08796a" }} />
          Total employees
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
          <i style={{ width: "10px", height: "10px", borderRadius: "999px", background: "#62b69e" }} />
          Active employees
        </span>
      </div>

      {series.length === 0 ? (
        <EmptyState title="No workforce trend data" />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "34px minmax(0, 1fr)", gap: "8px", fontSize: "12px", color: "var(--hr-muted)" }}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: "160px", textAlign: "right" }}>
            {axes.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          <div style={{ position: "relative", height: "160px" }}>
            <svg viewBox="0 0 600 175" preserveAspectRatio="none" style={{ width: "100%", height: "100%", overflow: "visible" }}>
              <defs>
                <linearGradient id="wfFill" x2="0" y2="1">
                  <stop stopColor="#61bc9f" stopOpacity=".26" />
                  <stop offset="1" stopColor="#61bc9f" stopOpacity=".015" />
                </linearGradient>
              </defs>
              {totalPath && <path d={`${totalPath} L600,175 H0 Z`} fill="url(#wfFill)" />}
              {activePath && <path d={activePath} fill="none" stroke="#62b69e" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
              {totalPath && <path d={totalPath} fill="none" stroke="#08796a" strokeWidth="2.65" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
            </svg>
          </div>
          <div style={{ gridColumn: "2", display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
            {series.map((s, i) => (
              <span key={`${s.label}-${i}`}>{s.label}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const STATUS_TONE = {
  ACTIVE: "success",
  APPROVED: "success",
  COMPLETED: "success",
  DONE: "success",
  FINALIZED: "success",
  HIRED: "success",
  VERIFIED: "success",
  REVIEWED: "success",
  OPEN: "info",
  IN_PROGRESS: "info",
  PREPARED: "info",
  INTERVIEW: "info",
  SHORTLISTED: "info",
  PENDING: "warning",
  ON_LEAVE: "warning",
  INFO_REQUESTED: "warning",
  UPDATE_REQUESTED: "warning",
  NOTICE_PERIOD: "warning",
  SUBMITTED: "warning",
  TODO: "neutral",
  DRAFT: "neutral",
  INACTIVE: "neutral",
  REJECTED: "error",
  CANCELLED: "error",
  BLOCKED: "error",
  HIGH: "error",
  URGENT: "error"
};

export function StatusBadge({ status }) {
  const key = String(status || "UNKNOWN").toUpperCase();
  const tone = STATUS_TONE[key] || "neutral";
  return <span className={`hr-badge hr-badge-${tone}`}>{key.replaceAll("_", " ")}</span>;
}

export function LoadingSkeleton({ rows = 4 }) {
  return (
    <div className="hr-skeleton-wrap" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="hr-skeleton-row" />
      ))}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="hr-error-banner" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="hr-btn-secondary hr-btn-sm">
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action = null }) {
  return (
    <div className="hr-empty-state">
      <Inbox size={28} strokeWidth={1.6} />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div>{action}</div>}
    </div>
  );
}

export function DataTable({
  columns,
  rows,
  keyField = "id",
  emptyTitle = "No records found",
  emptyDescription,
  sortBy,
  sortOrder,
  onSort,
  mobileRender
}) {
  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <>
      <div className="hr-table-wrap">
        <table className="hr-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={col.align === "right" ? "hr-align-right" : ""}>
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      style={{ border: 0, background: "transparent", font: "inherit", color: "inherit", cursor: "pointer", padding: 0 }}
                    >
                      {col.label} {sortBy === col.key ? (sortOrder === "asc" ? "↑" : "↓") : ""}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[keyField]}>
                {columns.map((col) => (
                  <td key={col.key} className={col.align === "right" ? "hr-align-right" : ""}>
                    {col.render ? col.render(row) : row[col.key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={mobileRender ? "hr-mobile-cards hr-mobile-cards-custom" : "hr-mobile-cards"}>
        {rows.map((row) => (
          mobileRender ? (
            <div key={row[keyField]}>{mobileRender(row)}</div>
          ) : (
            <div key={row[keyField]} className="hr-mobile-card">
              {columns.map((col) => (
                <div key={col.key} className="hr-mobile-card-row">
                  <span className="hr-mobile-card-label">{col.label}</span>
                  <span className="hr-mobile-card-val">
                    {col.render ? col.render(row) : row[col.key] ?? "—"}
                  </span>
                </div>
              ))}
            </div>
          )
        ))}
      </div>
    </>
  );
}

export function SubNavTabs({ items, activeHref }) {
  return (
    <div className="hr-subtabs" role="navigation" aria-label="Section views">
      {items.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`hr-subtab ${activeHref === tab.href ? "hr-subtab-active" : ""}`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
