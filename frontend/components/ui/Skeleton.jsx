"use client";

export function SkeletonBox({
  width = "100%",
  height = 16,
  radius = 10,
  className = "",
  style = {},
}) {
  return (
    <span
      aria-hidden="true"
      className={`mfg-skel-box ${className}`}
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div className="mfg-skel-stack" aria-busy="true" aria-label="Loading table">
      <div className="mfg-skel-card" style={{ padding: 14 }}>
        <SkeletonBox height={18} width="35%" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="mfg-skel-row-card">
          <SkeletonBox width={38} height={38} radius={10} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
            <SkeletonBox width="45%" height={14} />
            <SkeletonBox width="28%" height={11} />
          </div>
          <SkeletonBox width={76} height={24} radius={999} />
        </div>
      ))}
    </div>
  );
}

export function DetailSkeleton({ cards = 3 }) {
  return (
    <div className="mfg-skel-stack" aria-busy="true" aria-label="Loading details">
      <div className="mfg-skel-card" style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <SkeletonBox width={54} height={54} radius={14} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
          <SkeletonBox width="48%" height={18} />
          <SkeletonBox width="32%" height={12} />
        </div>
      </div>
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="mfg-skel-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <SkeletonBox width="36%" height={15} />
          <SkeletonBox width="100%" height={13} />
          <SkeletonBox width="82%" height={13} />
          <SkeletonBox width="64%" height={13} />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="mfg-skel-shell" aria-busy="true" aria-label="Loading workspace">
      <aside className="mfg-skel-sidebar">
        <SkeletonBox width="72%" height={28} radius={8} />
        <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 10 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonBox key={i} width="100%" height={36} radius={10} />
          ))}
        </div>
      </aside>
      <div className="mfg-skel-main">
        <div className="mfg-skel-topbar">
          <SkeletonBox width={180} height={20} radius={8} />
          <div style={{ display: "flex", gap: 10 }}>
            <SkeletonBox width={36} height={36} radius={999} />
            <SkeletonBox width={110} height={36} radius={999} />
          </div>
        </div>
        <div className="mfg-skel-body">
          <SkeletonBox width="100%" height={124} radius={18} />
          <div className="mfg-skel-kpi-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="mfg-skel-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <SkeletonBox width={34} height={34} radius={10} />
                <SkeletonBox width="55%" height={22} />
                <SkeletonBox width="75%" height={12} />
              </div>
            ))}
          </div>
          <TableSkeleton rows={4} />
        </div>
      </div>
    </div>
  );
}

export function SalesOrdersSkeleton() {
  return (
    <div className="mfg-skel-stack" aria-busy="true" aria-label="Loading orders">
      <div className="mfg-skel-kpi-grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="mfg-skel-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <SkeletonBox width="50%" height={12} />
            <SkeletonBox width="40%" height={24} />
          </div>
        ))}
      </div>
      <TableSkeleton rows={5} />
    </div>
  );
}

export function SalesProfileSkeleton() {
  return (
    <div className="mfg-skel-stack" aria-busy="true" aria-label="Loading profile">
      <div className="mfg-skel-card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flex: 1 }}>
          <SkeletonBox width={72} height={72} radius={999} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
            <SkeletonBox width="42%" height={20} />
            <SkeletonBox width="30%" height={13} />
            <SkeletonBox width={70} height={22} radius={999} />
          </div>
        </div>
        <SkeletonBox width={108} height={38} radius={10} />
      </div>
      <div className="mfg-skel-2col">
        <div className="mfg-skel-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <SkeletonBox width="45%" height={16} />
          <SkeletonBox width="100%" height={14} />
          <SkeletonBox width="100%" height={14} />
          <SkeletonBox width="100%" height={14} />
        </div>
        <div className="mfg-skel-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <SkeletonBox width="45%" height={16} />
          <SkeletonBox width="100%" height={14} />
          <SkeletonBox width="100%" height={14} />
          <SkeletonBox width="100%" height={14} />
        </div>
      </div>
    </div>
  );
}

export function SalesTasksSkeleton() {
  return (
    <div className="mfg-skel-stack" aria-busy="true" aria-label="Loading daily tasks">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="mfg-skel-card" style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
          <SkeletonBox width={68} height={74} radius={12} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            <SkeletonBox width="30%" height={16} />
            <SkeletonBox width="88%" height={14} />
            <SkeletonBox width="76%" height={14} />
            <SkeletonBox width="62%" height={14} />
          </div>
        </div>
      ))}
    </div>
  );
}
