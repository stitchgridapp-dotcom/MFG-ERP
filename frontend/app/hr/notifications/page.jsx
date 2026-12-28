"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";

export default function HRNotificationsPage() {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch("/hr/notifications");
      setItems(res.items || []);
      setUnreadCount(res.unreadCount || 0);
    } catch (err) {
      setError(err.message || "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markAllRead() {
    await apiFetch("/hr/notifications/read-all", { method: "POST" });
    await load();
  }

  return (
    <HRAppShell
      title="HR Notifications"
      subtitle={`${unreadCount} unread notifications`}
      actions={
        unreadCount > 0 && (
          <button type="button" className="hr-btn-secondary" onClick={markAllRead}>
            Mark All Read
          </button>
        )
      }
    >
      <ErrorBanner message={error} onRetry={load} />
      <section className="hr-card">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState title="You're all caught up" description="HR alerts for leaves, documents, tasks and exits will appear here." />
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                padding: "12px",
                borderRadius: "10px",
                background: n.readAt ? "var(--hr-surface)" : "#EAF5F2"
              }}
            >
              <div>
                <strong style={{ fontSize: "14px", display: "block" }}>{n.title}</strong>
                <span style={{ fontSize: "13px", color: "var(--hr-text-secondary)" }}>{n.message}</span>
              </div>
              <StatusBadge status={n.readAt ? "READ" : "PENDING"} />
            </div>
          ))
        )}
      </section>
    </HRAppShell>
  );
}
