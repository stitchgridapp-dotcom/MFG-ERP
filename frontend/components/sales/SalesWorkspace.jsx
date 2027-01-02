"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { PauseCircle, Pencil, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { notify } from "@/lib/toast";
import { useAuth } from "@/context/AuthContext";
import { BrandLogoMark } from "@/components/AuthIllustrations";
import {
  DashboardSkeleton,
  DetailSkeleton,
  SalesOrdersSkeleton,
  SalesProfileSkeleton,
  SalesTasksSkeleton,
} from "@/components/ui/Skeleton";
import "@/components/sales/sales.css";

const AddClientProjectView = dynamic(() => import("@/components/sales/AddClientProjectView"), {
  loading: () => <DetailSkeleton cards={3} />,
});
const CreateProjectView = dynamic(() => import("@/components/sales/CreateProjectView"), {
  loading: () => <DetailSkeleton cards={3} />,
});
const SalesDailyTasksView = dynamic(() => import("@/components/sales/SalesDailyTasksView"), {
  loading: () => <SalesTasksSkeleton />,
});
const SalesOrdersModule = dynamic(() => import("@/components/sales/SalesOrdersModule"), {
  loading: () => <SalesOrdersSkeleton />,
});
const SalesProfileModule = dynamic(() => import("@/components/sales/SalesProfileModule"), {
  loading: () => <SalesProfileSkeleton />,
});

const paths = {
  home: "m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 21v-7h6v7",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M15 3.13a4 4 0 0 1 0 7.75M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  active:
    "m16 11 2 2 4-4M14 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  inactive:
    "m17 9 5 5m0-5-5 5M14 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  calendar:
    "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  orders: "M6 7h12l2 14H4L6 7Zm3 2V6a3 3 0 0 1 6 0v3",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0",
  search: "m21 21-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  plus: "M12 5v14M5 12h14",
  filter: "M4 7h9m4 0h3M4 17h3m4 0h9m-7-12v4m-6 6v4",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  chevron: "m9 18 6-6-6-6",
  close: "m6 6 12 12M6 18 18 6",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  layers: "m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5",
  rupee: "M6 3h12M6 8h12M8 3c7 0 7 10 0 10H6l9 8",
  tasks: "M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M8 11l4 4L21 5",
  check: "m5 12 4 4L19 6",
  phone:
    "M22 16.5v3a2 2 0 0 1-2.2 2A18 18 0 0 1 3 4.2 2 2 0 0 1 5 2h3l2 5-2.4 2.4a14 14 0 0 0 7 7L17 14l5 2.5Z",
};

function Icon({ name, size = 19 }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 3.5 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      <path d={paths[name]} />
    </svg>
  );
}

const nav = [
  { name: "Home", icon: "home", label: "Home" },
  { name: "Clients", icon: "users", label: "Clients" },
  { name: "Orders", icon: "orders", label: "Orders" },
  { name: "Tasks", icon: "tasks", label: "Tasks" },
  { name: "More", icon: "user", label: "Profile" },
];

const metrics = [
  {
    scope: "All clients",
    title: "Total Clients",
    icon: "users",
    bg: "#ddf2eb",
    fg: "#096152",
  },
  {
    scope: "Completed clients",
    title: "Completed",
    icon: "active",
    bg: "#e6f3e4",
    fg: "#346445",
  },
  {
    scope: "Pending clients",
    title: "Pending",
    icon: "inactive",
    bg: "#f7eae8",
    fg: "#914c49",
  },
  {
    scope: "With orders",
    title: "Ordered Clients",
    icon: "orders",
    bg: "#f8eed9",
    fg: "#80531d",
  },
];

const AVATAR_TONES = [
  { bg: "#def2e9", fg: "#14604e" },
  { bg: "#f9edd9", fg: "#80531d" },
  { bg: "#e5eef8", fg: "#315b84" },
  { bg: "#ece9f8", fg: "#5f4b90" },
  { bg: "#f8ece5", fg: "#87543c" },
];

const TASK_TONES = [
  { icon: "phone", bg: "#e5f3ed", fg: "#095b4d" },
  { icon: "orders", bg: "#fcf0dc", fg: "#80531d" },
  { icon: "calendar", bg: "#ecedf9", fg: "#524688" },
];

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "CL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function clientCode(c, index) {
  if (c.code) return c.code;
  const suffix = String(c.id || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 4)
    .toUpperCase();
  return `MC-CL-${suffix || String(index + 1).padStart(3, "0")}`;
}

function prettyDate(value) {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function prettyTime(value) {
  if (!value) return "Scheduled";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "Scheduled";
  return dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

function rupee(n) {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

function Wordmark() {
  return (
    <span className="sales-wordmark">
      <span className="sales-wordmark-badge">
        <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none">
          <path
            d="M4.5 18.5v-13L12 13l7.5-7.5v13"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="19" r="1.3" fill="#bd842f" />
        </svg>
      </span>
      <span className="sales-wordmark-text">MFG ERP</span>
    </span>
  );
}

function SalesArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 460 190" fill="none" className="sales-hero-art">
      <defs>
        <linearGradient id="ribbon" x1="110" y1="178" x2="387" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7dd3bd" stopOpacity=".05" />
          <stop offset="1" stopColor="#b2e5ce" stopOpacity=".72" />
        </linearGradient>
        <pattern id="sales-dots" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#b2e5ce" opacity=".26" />
        </pattern>
      </defs>
      <circle cx="348" cy="106" r="82" fill="url(#sales-dots)" />
      <circle cx="348" cy="106" r="82" stroke="#9cdbcb" strokeOpacity=".23" />
      <circle cx="348" cy="106" r="62" stroke="#9cdbcb" strokeOpacity=".17" strokeDasharray="2 5" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
        <path
          key={i}
          transform={`translate(${i * 5} ${i * 5})`}
          d="M73 173c74 0 93-110 164-110 70 0 57 67 116 67 25 0 43-16 56-39"
          stroke="url(#ribbon)"
          strokeWidth="1.15"
        />
      ))}
      <path d="M330 27v18m-9-9h18m65 55v14m-7-7h14" stroke="#d5ede1" strokeOpacity=".73" strokeLinecap="round" />
      <circle cx="330" cy="36" r="2.6" fill="#f2c884" />
      <circle cx="242" cy="86" r="2.5" fill="#a6e7d3" />
    </svg>
  );
}

function TextileArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 480 214" fill="none" className="sales-textile-art">
      <defs>
        <pattern id="sales-grid" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0H0v22" stroke="#aee8d5" strokeOpacity=".22" />
        </pattern>
        <linearGradient id="sales-ink" x1="82" y1="200" x2="386" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#61bcaa" stopOpacity=".19" />
          <stop offset="1" stopColor="#b3ead7" stopOpacity=".84" />
        </linearGradient>
        <radialGradient id="grid-fade">
          <stop stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="grid-mask">
          <ellipse cx="310" cy="106" rx="178" ry="131" fill="url(#grid-fade)" />
        </mask>
      </defs>
      <path d="M96 0h384v214H96z" fill="url(#sales-grid)" mask="url(#grid-mask)" />
      <g stroke="url(#sales-ink)">
        <circle cx="312" cy="109" r="87" />
        <circle cx="312" cy="109" r="71" strokeDasharray="3 5" />
        <path d="M0 203c60-10 62-49 121-49 46 0 53 32 107 32h160m-216-72h55m162 0h85" strokeDasharray="4 5" />
        <g strokeWidth="1.8" strokeLinejoin="round">
          <path
            fill="#217568"
            fillOpacity=".52"
            d="M254 147h129v14H254zM267 147v-8h104v8m-89-29h-10V85c0-8 6-14 14-14h65c9 0 16 7 16 16v52h-21v-29c0-5-4-9-9-9h-27c-6 0-10 4-10 10v7h-18Z"
          />
          <path d="M282 118v13m-5 0h12m-6 0v8m68-68V58m-8 0h16m-17 6h18m8 23h8v19h-8m-24 17h13m-13 6h13m-77-48h41m-41 8h23" />
          <circle cx="352" cy="94" r="5" />
        </g>
        <path d="M210 54v14m-7-7h14m188 74v14m-7-7h14M407 40v16m-8-8h16" />
      </g>
      <circle cx="227" cy="114" r="2.6" fill="#b1e5d3" />
      <circle cx="389" cy="114" r="2.6" fill="#efc58b" />
      <circle cx="403" cy="74" r="2.2" fill="#a4dfc9" />
    </svg>
  );
}

function Dialog({ title, children, close }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="sales-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="sales-dialog"
    >
      <div className="sales-dialog-body">
        <div style={{ marginBottom: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h2 id="sales-dialog-title" style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: "-0.025em" }}>
            {title}
          </h2>
          <button aria-label="Close dialog" className="sales-round sales-tap" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function Status({ status }) {
  const completed = status === "Completed" || status === "COMPLETED" || status === "ACTIVE";
  const label = status === "COMPLETED" ? "Completed" : status === "PENDING" ? "Pending" : status;
  return (
    <span
      className="sales-status-pill"
      style={{
        background: completed ? "#e8f5ed" : "#fff2df",
        color: completed ? "#236548" : "#86501a",
      }}
    >
      <i
        style={{
          width: 6,
          height: 6,
          borderRadius: 999,
          background: completed ? "#3b8964" : "#b97928",
        }}
      />
      {label}
    </span>
  );
}

export default function SalesWorkspace() {
  const router = useRouter();
  const { user, loading: authLoading, signOut, hasPermission } = useAuth();

  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [orders, setOrders] = useState([]);
  const [followUps, setFollowUps] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [dailyOverdueDates, setDailyOverdueDates] = useState([]);
  const [summary, setSummary] = useState(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [view, setView] = useState("Home");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("All clients");
  const [status, setStatus] = useState("All statuses");
  const [sort, setSort] = useState("Newest first");
  const [current, setCurrent] = useState(1);
  const [overlay, setOverlay] = useState(null);
  const [selection, setSelection] = useState(null);
  const [openClientMenuId, setOpenClientMenuId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [orderClientFilter, setOrderClientFilter] = useState(null);
  const [clientDetail, setClientDetail] = useState(null);
  const [clientDetailLoading, setClientDetailLoading] = useState(false);
  const [editingProjectRecord, setEditingProjectRecord] = useState(null);
  const [projectParentClientId, setProjectParentClientId] = useState(null);
  const [quickPayAmount, setQuickPayAmount] = useState("");
  const [quickPayMethod, setQuickPayMethod] = useState("Bank Transfer");
  const [notice, setNotice] = useState("");
  const [profileSummary, setProfileSummary] = useState(null);
  const [profileMode, setProfileMode] = useState("view");
  const [editingClientId, setEditingClientId] = useState(null);
  const main = useRef(null);

  useEffect(() => {
    if (!openClientMenuId) return;
    const handleOutside = (e) => {
      if (e.target instanceof Element && e.target.closest("[data-client-menu]")) return;
      setOpenClientMenuId(null);
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") setOpenClientMenuId(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openClientMenuId]);

  useEffect(() => {
    if (notice) notify.success(notice);
  }, [notice]);

  useEffect(() => {
    if (error) notify.error(error);
  }, [error]);

  useEffect(() => {
    if (actionError) notify.error(actionError);
  }, [actionError]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/");
    }
  }, [authLoading, user, router]);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    setError("");
    try {
      const [sumRes, clientsRes, projectsRes, ordersRes, followUpsRes, notifRes, profRes, dailyReminderRes] = await Promise.all([
        apiFetch("/sales/dashboard/summary"),
        apiFetch("/sales/clients"),
        apiFetch("/sales/projects"),
        apiFetch("/sales/orders"),
        apiFetch("/sales/follow-ups"),
        apiFetch("/sales/notifications"),
        apiFetch("/sales/profile").catch(() => null),
        apiFetch("/sales/daily-work-logs/reminders").catch(() => ({ dates: [] })),
      ]);
      setSummary(sumRes || null);
      setClients(Array.isArray(clientsRes) ? clientsRes : []);
      setProjects(Array.isArray(projectsRes) ? projectsRes : []);
      setOrders(Array.isArray(ordersRes) ? ordersRes : []);
      setFollowUps(Array.isArray(followUpsRes) ? followUpsRes : []);
      setNotifications(Array.isArray(notifRes) ? notifRes : []);
      setDailyOverdueDates(Array.isArray(dailyReminderRes?.dates) ? dailyReminderRes.dates : []);
      if (profRes) setProfileSummary(profRes);
    } catch (err) {
      setError(err?.message || "Unable to load Sales Workspace.");
    } finally {
      setDataLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadWorkspaceData();
    }
  }, [user, loadWorkspaceData]);

  useEffect(() => {
    if (!user) return;
    const onRealtime = (e) => {
      const evt = e?.detail?.event;
      if (evt === "sales:data:changed" || evt === "notification:new") {
        loadWorkspaceData();
      }
    };
    window.addEventListener("mfg-realtime", onRealtime);
    return () => window.removeEventListener("mfg-realtime", onRealtime);
  }, [user, loadWorkspaceData]);

  const normalizedClients = useMemo(
    () =>
      clients.map((c, idx) => {
        const latestFollowUp = c.followUps?.[0];
        const hasOrders = (c._count?.salesOrders ?? c.salesOrders?.length ?? 0) > 0;
        const derivedStatus = c.workflowStatus === "COMPLETED" ? "Completed" : "Pending";
        const latestDate = latestFollowUp?.scheduledAt || c.createdAt;
        return {
          ...c,
          brand: c.name,
          owner: c.contactPerson || "—",
          initials: getInitials(c.name),
          code: clientCode(c, idx),
          date: latestDate ? String(latestDate).slice(0, 10) : "",
          status: derivedStatus,
          active: c.isActive !== false,
          orders: hasOrders,
        };
      }),
    [clients]
  );

  const totalClients = normalizedClients.length;
  const activeClients = normalizedClients.filter((c) => c.active).length;
  const inactiveClients = totalClients - activeClients;
  const completedClients = normalizedClients.filter((c) => c.status === "Completed").length;
  const pendingClients = totalClients - completedClients;
  const clientsWithOrders = normalizedClients.filter((c) => c.orders).length;
  const totals = [totalClients, completedClients, pendingClients, clientsWithOrders];

  const orderValue = summary?.orderValue ?? orders.reduce((sum, o) => (o.status !== "CANCELLED" ? sum + Number(o.amount || 0) : sum), 0);
  const activePercent = totalClients > 0 ? Math.round((activeClients / totalClients) * 100) : 0;
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const remainingFollowUps = followUps.filter((task) => task.status === "PENDING");
  const completedFollowUpsCount = followUps.filter((task) => task.status === "COMPLETED").length;
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const canAccessHr =
    hasPermission("*") ||
    hasPermission("hr.dashboard.view") ||
    (user?.roles || []).some((r) => ["OWNER", "ADMIN", "HR_ADMIN", "HR_MANAGER", "HR_EXECUTIVE"].includes(r));

  const displayName = String(user?.fullName || "").trim() || "Sales Team";
  const firstName = displayName.split(/\s+/)[0] || "Sales Team";
  const userInitial = firstName[0]?.toUpperCase() || "S";

  const term = query.trim().toLowerCase();

  const rows = useMemo(() => {
    if (view === "Orders") {
      return orders
        .map((o, idx) => ({
          id: o.id,
          clientId: o.clientId || o.client?.id || null,
          brand: o.client?.name || o.title,
          code: o.orderNumber || `ORD-${idx + 1}`,
          owner: o.client?.contactPerson || o.title,
          initials: getInitials(o.client?.name || o.title),
          date: o.createdAt ? String(o.createdAt).slice(0, 10) : "",
          amount: Number(o.amount || 0),
          status: o.status === "COMPLETED" || o.status === "ACTIVE" ? "Completed" : "Pending",
          rawClient: o.client ? normalizedClients.find((c) => c.id === o.client.id) : null,
        }))
        .filter((r) => (!orderClientFilter || r.clientId === orderClientFilter.id) && `${r.brand} ${r.owner} ${r.code}`.toLowerCase().includes(term))
        .sort((a, b) =>
          sort === "Brand A–Z"
            ? a.brand.localeCompare(b.brand)
            : sort === "Oldest first"
            ? a.date.localeCompare(b.date)
            : b.date.localeCompare(a.date)
        );
    }

    if (view === "Meetings") {
      return followUps
        .map((f, idx) => ({
          id: f.id,
          brand: f.client?.name || f.purpose,
          code: clientCode({ id: f.clientId }, idx),
          owner: f.purpose,
          initials: getInitials(f.client?.name || f.purpose),
          date: f.scheduledAt ? String(f.scheduledAt).slice(0, 10) : "",
          status: f.status === "COMPLETED" ? "Completed" : "Pending",
          rawClient: normalizedClients.find((c) => c.id === f.clientId) || null,
        }))
        .filter((r) => `${r.brand} ${r.owner} ${r.code}`.toLowerCase().includes(term))
        .sort((a, b) =>
          sort === "Brand A–Z"
            ? a.brand.localeCompare(b.brand)
            : sort === "Oldest first"
            ? a.date.localeCompare(b.date)
            : b.date.localeCompare(a.date)
        );
    }

    return normalizedClients
      .filter(
        (c) =>
          (scope === "All clients" ||
            (scope === "Completed clients" && c.status === "Completed") ||
            (scope === "Pending clients" && c.status === "Pending") ||
            (scope === "With orders" && c.orders)) &&
          (status === "All statuses" || c.status === status) &&
          `${c.brand} ${c.owner} ${c.code}`.toLowerCase().includes(term)
      )
      .sort((a, b) =>
        sort === "Brand A–Z"
          ? a.brand.localeCompare(b.brand)
          : sort === "Oldest first"
          ? a.date.localeCompare(b.date)
          : b.date.localeCompare(a.date)
      );
  }, [view, orders, followUps, normalizedClients, scope, status, term, sort, orderClientFilter]);

  const maxPage = Math.max(1, Math.ceil(rows.length / 5));
  const page = Math.min(current, maxPage);
  // The Clients directory has no visible pagination; show all filtered client records.
  const visible = view === "Clients" ? rows : rows.slice((page - 1) * 5, page * 5);

  const go = (next) => {
    if (next === view) return;
    setView(next);
    if (next === "Home") loadWorkspaceData();
    setQuery("");
    setCurrent(1);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  };

  const selectScope = (next) => {
    setScope(next);
    setCurrent(1);
    go("Clients");
  };

  const loadClientDetail = async (clientId) => {
    if (!clientId) return;
    setClientDetailLoading(true);
    try {
      const detail = await apiFetch(`/sales/clients/${clientId}`);
      setClientDetail(detail || null);
    } catch (err) {
      setError(err?.message || "Unable to load client details.");
    } finally {
      setClientDetailLoading(false);
    }
  };

  const openDetails = (row) => {
    const clientObj = row?.rawClient || row;
    if (clientObj) {
      setSelection(clientObj);
      setClientDetail(null);
      setOverlay("Client details");
      loadClientDetail(clientObj.id);
    }
  };

  // Interim client-to-orders integration: keep the client ID as the filter key
  // until the dedicated Order Details screen is introduced.
  const openClientOrders = (client) => {
    if (!client?.id) return;
    setOrderClientFilter({ id: client.id, name: client.brand || client.name || "Client" });
    setQuery("");
    setCurrent(1);
    setView("Orders");
    window.scrollTo(0, 0);
  };

  const openProjectEditor = (project, clientId) => {
    const orderItems = project?.orders?.[0]?.items || [];
    const mapped = project
      ? {
          id: project.id,
          projectCode: project.projectCode,
          name: project.name,
          category: project.category || "",
          gstPercent: Number(project.gstPercent ?? 18),
          paymentReceived: Number(project.paymentReceived ?? 0),
          paymentMode: project.paymentMode || "Bank Transfer",
          deliveryDate: project.deliveryDate || "",
          deliveryAddress: project.deliveryAddress || "",
          receiptPath: project.receiptPath || "",
          receiptName: project.receiptName || "",
          products: orderItems.map((item) => ({
            name: item.description,
            fabric: item.specifications?.fabric || "",
            gsm: item.specifications?.gsm || "",
            color: item.specifications?.color || "Black",
            sizes: item.specifications?.sizes || [],
            remarks: item.specifications?.remarks || "",
            images: item.specifications?.images || [],
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice || 0),
          })),
        }
      : null;
    setEditingProjectRecord(mapped);
    setProjectParentClientId(clientId || project?.clientId || null);
    setOverlay(null);
    go("EditProject");
  };

  const add = () => {
    setSelection(null);
    setEditingClientId(null);
    setOverlay(null);
    go("AddClient");
  };

  const saveClient = async (e) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const brand = String(data.get("brand") ?? "").trim();
    const owner = String(data.get("owner") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const alternativePhone = String(data.get("alternativePhone") ?? "").trim();
    const gstNumber = String(data.get("gstNumber") ?? "").trim();
    const shippingAddress = String(data.get("shippingAddress") ?? "").trim();
    const pinCode = String(data.get("pinCode") ?? "").trim();
    const isActive = data.has("active");
    if (!brand || !owner) return;

    setSaving(true);
    setError("");
    try {
      const payload = {
        name: brand,
        contactPerson: owner,
        email: email || null,
        phone: phone || null,
        alternativePhone: alternativePhone || null,
        gstNumber: gstNumber || null,
        shippingAddress: shippingAddress || null,
        billingAddress: shippingAddress || null,
        pinCode: pinCode || null,
        isActive,
      };
      if (selection?.id) {
        await apiFetch(`/sales/clients/${selection.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice(`${brand} updated in the directory.`);
      } else {
        await apiFetch("/sales/clients", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice(`${brand} added to the directory.`);
        go("Clients");
        setScope("All clients");
        setStatus("All statuses");
        setCurrent(1);
      }
      setOverlay(null);
      await loadWorkspaceData();
    } catch (err) {
      setError(err?.message || "Unable to save client.");
    } finally {
      setSaving(false);
    }
  };

  const toggleFollowUp = async (task) => {
    const nextStatus = task.status === "COMPLETED" ? "PENDING" : "COMPLETED";
    try {
      await apiFetch(`/sales/follow-ups/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setFollowUps((list) => list.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item)));
      setNotice(`${task.purpose} marked as ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      setError(err?.message || "Unable to update follow-up.");
    }
  };

  const markNotificationsRead = async () => {
    try {
      await apiFetch("/sales/notifications/read-all", { method: "PATCH" });
      setNotifications((list) => list.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
    } catch (err) {
      setError(err?.message || "Unable to mark notifications read.");
    }
  };

  if (authLoading || !user) {
    return <DashboardSkeleton />;
  }

  const title = view === "More" ? "Profile" : view;
  const intro =
    view === "Clients"
      ? "Manage your client relationships and track their latest activity."
      : view === "Meetings"
      ? "Browse client meeting records and their follow-up status."
      : view === "Orders"
      ? `${summary?.ordersCount ?? orders.length} orders · ${rupee(orderValue)} total order value`
      : view === "Tasks"
      ? "Keep track of today’s client follow-ups."
      : view === "Projects"
      ? "Track your current client projects."
      : "Manage your sales profile and account preferences.";

  const snapshot = [
    {
      title: "Clients",
      value: totalClients,
      detail: `${activeClients} active`,
      icon: "users",
      bg: "#e1f3eb",
      fg: "#096253",
      action: () => {
        setStatus("All statuses");
        selectScope("All clients");
      },
    },
    {
      title: "Projects",
      value: summary?.projectsCount ?? projects.length,
      detail: "Open projects",
      icon: "layers",
      bg: "#eaeefc",
      fg: "#4756a0",
      action: () => go("Projects"),
    },
    {
      title: "Orders",
      value: summary?.ordersCount ?? orders.length,
      detail: "Recorded orders",
      icon: "orders",
      bg: "#fcf0d9",
      fg: "#80531d",
      action: () => go("Orders"),
    },
    {
      title: "Order value",
      value: rupee(orderValue),
      detail: "All orders",
      icon: "rupee",
      bg: "#f1eafb",
      fg: "#63478b",
      action: () => go("Orders"),
    },
  ];

  const taskRows = (items, compact = false) => (
    <div className="sales-task-list">
      {items.map((task, idx) => {
        const finished = task.status === "COMPLETED";
        const tone = TASK_TONES[idx % TASK_TONES.length];
        return (
          <div key={task.id} className="sales-task-row">
            <span className="sales-task-icon" style={{ background: tone.bg, color: tone.fg }}>
              <Icon name={tone.icon} size={17} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.375, fontWeight: 700 }}>{task.purpose}</p>
              <p style={{ margin: "2px 0 0", fontSize: 14, lineHeight: 1.375, color: "var(--sales-muted)" }}>
                {task.client?.name || "Client"} <span aria-hidden="true">·</span> {prettyTime(task.scheduledAt)}
              </p>
            </div>
            <button
              type="button"
              aria-pressed={finished}
              aria-label={`${finished ? "Reopen" : "Complete"} ${task.purpose}`}
              onClick={() => toggleFollowUp(task)}
              className={`sales-round sales-tap sales-task-check ${finished ? "is-done" : ""}`}
            >
              <Icon name="check" size={18} />
            </button>
          </div>
        );
      })}
      {!items.length && (
        <p style={{ margin: 0, padding: "16px 0", fontSize: 14, color: "var(--sales-muted)" }}>
          {compact ? "All caught up. No follow-ups left today." : "No tasks in this view."}
        </p>
      )}
    </div>
  );

  const navItem = (item, mobile = false) => {
    const active = view === item.name || (item.name === "Clients" && view === "AddClient");
    return (
      <button
        key={item.name}
        type="button"
        onClick={() => go(item.name)}
        aria-current={active ? "page" : undefined}
        className={mobile ? "sales-mobile-tab sales-tap" : "sales-nav-item sales-tap"}
      >
        <span className={mobile ? "sales-mobile-tab-icon" : ""}>
          <Icon name={item.icon} />
        </span>
        {item.label}
        {!mobile && active && <span className="sales-nav-dot" />}
      </button>
    );
  };

  return (
    <div className="sales-ws">
      <aside className="sales-sidebar">
        <button
          type="button"
          onClick={() => go("Home")}
          className="sales-brand-btn sales-tap"
          aria-label="MFG ERP sales home"
        >
          <Wordmark />
        </button>
        <nav aria-label="Sales navigation" className="sales-nav">
          <p className="sales-nav-label">Sales workspace</p>
          {nav.map((item) => navItem(item))}
        </nav>
        {canAccessHr && (
          <div className="sales-sidebar-footer">
            <button
              type="button"
              onClick={() => router.push("/hr/dashboard")}
              className="sales-hr-switch sales-tap"
            >
              <Icon name="grid" size={17} /> HR workspace{" "}
              <span style={{ marginLeft: "auto" }}>
                <Icon name="chevron" size={15} />
              </span>
            </button>
          </div>
        )}
      </aside>

      <header className="sales-header">
        <div className="sales-header-inner">
          <button
            type="button"
            onClick={() => go("Home")}
            className="sales-header-mobile-brand sales-tap"
            aria-label="MFG ERP sales home"
          >
            <Wordmark />
          </button>
          <div className="sales-breadcrumb">
            <span className="sales-breadcrumb-muted">Sales workspace</span>
            <Icon name="chevron" size={14} />
            <span className="sales-breadcrumb-active">
              {view === "Home"
                ? "Overview"
                : view === "AddClient"
                ? editingClientId
                  ? "Edit Client & Project"
                  : "Add Client & Project"
                : view === "More"
                ? profileMode === "edit"
                  ? "Edit Profile"
                  : "Profile"
                : title}
            </span>
          </div>
          <div className="sales-header-actions">
            <button
              type="button"
              aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
              onClick={() => setOverlay("Notifications")}
              className="sales-round sales-tap sales-bell-btn"
            >
              <Icon name="bell" />
              {unreadCount > 0 && <i className="sales-bell-dot" />}
            </button>
            <button
              type="button"
              onClick={() => go("More")}
              aria-label="Sales profile"
              className="sales-profile-btn sales-tap"
            >
              {profileSummary?.avatarUrl ? (
                <img
                  src={profileSummary.avatarUrl}
                  alt={profileSummary.fullName || displayName}
                  className="sales-avatar-circle"
                  style={{ objectFit: "cover" }}
                />
              ) : (
                <span className="sales-avatar-circle">{userInitial}</span>
              )}
              <span className="sales-profile-meta">
                <span className="sales-profile-name">{profileSummary?.fullName || displayName}</span>
                <span className="sales-profile-role">{profileSummary?.designation || "Sales Team"}</span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <main ref={main} tabIndex={-1} className="sales-main">
        {error && (
          <div
            role="alert"
            style={{
              marginBottom: 12,
              borderRadius: 12,
              border: "1px solid #f0c2be",
              background: "#fdf2f1",
              padding: "10px 14px",
              fontSize: 14,
              color: "#8f2c27",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={loadWorkspaceData}
              className="sales-tap"
              style={{
                border: "1px solid #e2b4b0",
                background: "#ffffff",
                borderRadius: 8,
                padding: "4px 10px",
                fontWeight: 700,
                fontSize: 13,
                color: "#8f2c27",
              }}
            >
              Retry
            </button>
          </div>
        )}

        {view === "Home" ? (
          <div className="sales-animate-enter">
            {dailyOverdueDates.length > 0 && (
              <section className="sales-overdue-banner sales-overdue-dashboard" role="alert" aria-live="polite">
                <span className="sales-overdue-icon"><Icon name="calendar" size={18} /></span>
                <div className="sales-overdue-copy">
                  <strong>Daily task report pending</strong>
                  <span>Your daily task report for {new Date(dailyOverdueDates[0] + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })} is still pending. Please submit it.</span>
                  {dailyOverdueDates.length > 1 && <small>{dailyOverdueDates.length} overdue daily reports need your attention.</small>}
                </div>
                <button type="button" className="sales-overdue-action sales-tap" onClick={() => go("Tasks")}>
                  Submit {new Date(dailyOverdueDates[0] + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} Report
                </button>
              </section>
            )}
            <section className="sales-hero">
              <SalesArt />
              <div style={{ position: "relative" }}>
                <p className="sales-hero-kicker">
                  <i className="sales-hero-kicker-dot" /> Sales operations
                </p>
                <h1 className="sales-hero-title">Welcome back, {firstName}</h1>
                <p className="sales-hero-desc">Here’s what needs your attention today.</p>
                <p className="sales-hero-date">
                  <Icon name="calendar" size={15} />
                  {today}
                </p>
              </div>
            </section>

            <section aria-labelledby="sales-snapshot" className="sales-snapshot-sec">
              <header className="sales-snapshot-header">
                <h2 id="sales-snapshot">Sales snapshot</h2>
                <span className="sales-muted-sm">
                  {dataLoading ? "Syncing workspace..." : "Meldima Comfort Pvt. Ltd."}
                </span>
              </header>
              <div className="sales-kpi-grid">
                {snapshot.map((kpi) => (
                  <button
                    key={kpi.title}
                    type="button"
                    onClick={kpi.action}
                    className="sales-tap sales-shell sales-kpi-card"
                  >
                    <span className="sales-kpi-top">
                      <span className="sales-kpi-icon" style={{ background: kpi.bg, color: kpi.fg }}>
                        <Icon name={kpi.icon} size={17} />
                      </span>
                      <span className="sales-kpi-chev">
                        <Icon name="chevron" size={16} />
                      </span>
                    </span>
                    <span className="sales-kpi-title">{kpi.title}</span>
                    <span className="sales-kpi-value">{kpi.value}</span>
                    <span className="sales-kpi-detail">{kpi.detail}</span>
                  </button>
                ))}
              </div>
            </section>

            <div className="sales-home-grid">
              <section className="sales-shell sales-card-pad">
                <header className="sales-card-head">
                  <div>
                    <h2 className="sales-card-title">Today’s follow-ups</h2>
                    <p role="status" style={{ margin: "2px 0 0", fontSize: 14, color: "var(--sales-muted)" }}>
                      {remainingFollowUps.length
                        ? `${remainingFollowUps.length} ${
                            remainingFollowUps.length === 1 ? "task" : "tasks"
                          } left today`
                        : "You’re all caught up"}
                    </p>
                  </div>
                  <button type="button" onClick={() => go("Tasks")} className="sales-view-all sales-tap">
                    View all <Icon name="arrow" size={16} />
                  </button>
                </header>
                <div style={{ marginTop: 4 }}>{taskRows(remainingFollowUps, true)}</div>
              </section>

              <section className="sales-shell sales-card-pad">
                <h2 className="sales-card-title">Client portfolio</h2>
                <p style={{ margin: "2px 0 0", fontSize: 14, color: "var(--sales-muted)" }}>
                  Active and inactive accounts
                </p>
                <div className="sales-donut-wrap">
                  <div
                    aria-hidden="true"
                    className="sales-donut"
                    style={{
                      background: `conic-gradient(#218577 0% ${activePercent}%, #dcece4 ${activePercent}% 100%)`,
                    }}
                  >
                    <span className="sales-donut-hole">{activePercent}%</span>
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    {[
                      { scopeName: "Active clients", color: "#218577", n: activeClients },
                      { scopeName: "Inactive clients", color: "#dcece4", n: inactiveClients },
                    ].map((item) => (
                      <button
                        key={item.scopeName}
                        type="button"
                        onClick={() => {
                          setStatus("All statuses");
                          selectScope(item.scopeName);
                        }}
                        className="sales-portfolio-btn sales-tap"
                      >
                        <i
                          style={{
                            width: 10,
                            height: 10,
                            flexShrink: 0,
                            borderRadius: 999,
                            background: item.color,
                          }}
                        />
                        <span style={{ minWidth: 0, flex: 1, color: "var(--sales-muted)" }}>{item.scopeName}</span>
                        <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{item.n}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </div>
        ) : view === "EditProject" ? (
          <CreateProjectView
            initialProject={editingProjectRecord}
            defaultDeliveryAddress={clientDetail?.shippingAddress || selection?.shippingAddress || ""}
            existingCount={projects.length}
            onCancel={() => go(editingProjectRecord?.id ? "Projects" : "Clients")}
            onSaveProject={async (entry) => {
              setSaving(true);
              setError("");
              try {
                const sanitized = {
                  projectCode: entry.projectCode,
                  name: entry.name,
                  category: entry.category || null,
                  gstPercent: Number(entry.gstPercent ?? 18),
                  paymentReceived: Number(entry.paymentReceived ?? 0),
                  paymentMode: entry.paymentMode || null,
                  deliveryDate: entry.deliveryDate || null,
                  deliveryAddress: entry.deliveryAddress || null,
                  receiptPath: entry.receiptPath || null,
                  receiptName: entry.receiptName || null,
                  status: entry.status || "ACTIVE",
                  products: (entry.products || []).map((prod) => ({
                    name: prod.name || entry.name,
                    fabric: prod.fabric || null,
                    gsm: prod.gsm || null,
                    color: prod.color || null,
                    sizes: (prod.sizes || []).map((s) => ({
                      size: s.size,
                      quantity: Math.max(0, Number(s.quantity || 0)),
                    })),
                    remarks: prod.remarks || null,
                    images: (prod.images || []).map((img) => ({
                      storagePath: img.storagePath,
                      fileName: img.fileName,
                      mimeType: img.mimeType,
                    })),
                    quantity: Math.max(1, Number(prod.quantity || 1)),
                    unitPrice: Math.max(0, Number(prod.unitPrice || 0)),
                  })),
                };
                if (editingProjectRecord?.id) {
                  await apiFetch(`/sales/projects/${editingProjectRecord.id}`, {
                    method: "PATCH",
                    body: JSON.stringify(sanitized),
                  });
                  setNotice(`${entry.name} updated.`);
                } else if (projectParentClientId) {
                  await apiFetch(`/sales/clients/${projectParentClientId}/projects`, {
                    method: "POST",
                    body: JSON.stringify(sanitized),
                  });
                  setNotice(`${entry.name} created.`);
                }
                await loadWorkspaceData();
                go("Projects");
              } catch (err) {
                setError(err?.message || "Unable to save project.");
              } finally {
                setSaving(false);
              }
            }}
          />
        ) : view === "AddClient" ? (
          <AddClientProjectView
            clientId={editingClientId}
            onCancel={() => {
              setEditingClientId(null);
              go("Clients");
            }}
            onSaved={async (brandName, wasEdit) => {
              setEditingClientId(null);
              setNotice(`${brandName} ${wasEdit ? "updated" : "added to the directory"}.`);
              setScope("All clients");
              setStatus("All statuses");
              setCurrent(1);
              setView("Clients");
              await loadWorkspaceData();
            }}
          />
        ) : view === "Tasks" ? (
          <SalesDailyTasksView />
        ) : view === "Orders" ? (
          <SalesOrdersModule
            TextileArt={TextileArt}
            onWorkspaceRefresh={loadWorkspaceData}
            onAddClient={add}
          />
        ) : view === "More" ? null : (
          <section key={view} className="sales-hero-sub sales-animate-enter">
            <TextileArt />
            <div style={{ position: "relative" }}>
              <span className="sales-sub-pill">
                <i className="sales-sub-pill-dot" /> SALES TEAM
              </span>
              <h1 className="sales-sub-title">{title}</h1>
              <p className="sales-sub-desc">{intro}</p>
            </div>
          </section>
        )}

        {view === "Clients" && (
          <section aria-label="Client metrics" className="sales-metrics-grid">
            {metrics.map((metric, i) => (
              <button
                key={metric.scope}
                type="button"
                onClick={() => selectScope(metric.scope)}
                aria-pressed={view === "Clients" && scope === metric.scope}
                className="sales-metric-btn sales-tap"
              >
                <span className="sales-metric-icon" style={{ background: metric.bg, color: metric.fg }}>
                  <Icon name={metric.icon} size={19} />
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, lineHeight: 1.25, fontWeight: 600, color: "var(--sales-muted)" }}>
                    {metric.title}
                  </span>
                  <span className="sales-metric-num">{totals[i]}</span>
                </span>
              </button>
            ))}
          </section>
        )}

        {(view === "Clients" || view === "Meetings") && (
          <section aria-labelledby="client-list-heading" className="sales-dir-sec">
            <div className="sales-dir-head">
              <div>
                {view !== "Clients" && (
                  <>
                    <h2 id="client-list-heading" style={{ margin: 0, fontSize: 20, lineHeight: 1.25, fontWeight: 700, letterSpacing: "-0.035em" }}>
                      {view === "Meetings" ? "Client meetings" : orderClientFilter ? `Orders for ${orderClientFilter.name}` : "Order directory"}
                    </h2>
                    <p aria-live="polite" style={{ margin: "2px 0 0", fontSize: 14, color: "var(--sales-muted)" }}>
                      {rows.length}{" "}{view === "Meetings" ? (rows.length === 1 ? "record" : "records") : (rows.length === 1 ? "order" : "orders")}
                    </p>
                  </>
                )}
              </div>
              {view === "Orders" && orderClientFilter && (
                <button type="button" className="sales-view-all sales-tap" onClick={() => setOrderClientFilter(null)}>
                  Show all orders
                </button>
              )}
              {view === "Clients" && (
                <button
                  type="button"
                  onClick={add}
                  className="sales-primary sales-tap sales-add-desk"
                  style={{ display: "none" }}
                >
                  <Icon name="plus" size={18} /> Add client
                </button>
              )}
            </div>

            <div className="sales-dir-toolbar">
              <label className="sales-search-label">
                <Icon name="search" size={18} />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCurrent(1);
                  }}
                  aria-label="Search by brand, owner or client ID"
                  placeholder="Search brand, owner or client ID"
                  className="sales-search-input"
                />
              </label>
              {view === "Clients" && (
                <button
                  type="button"
                  onClick={() => setOverlay("Filter")}
                  aria-label="Filter and sort clients"
                  className={`sales-filter-btn sales-tap ${
                    status !== "All statuses" || sort !== "Newest first" ? "is-active" : ""
                  }`}
                >
                  <Icon name="filter" size={18} />
                  <span className="sales-filter-label" style={{ display: "none" }}>
                    Filters
                  </span>
                </button>
              )}
            </div>

            <div style={{ marginTop: 10 }}>
              <div aria-hidden="true" className="sales-table-head">
                <span>Brand / Client ID</span>
                <span>{view === "Meetings" ? "Purpose" : "Owner"}</span>
                <span>{view === "Orders" ? "Order value" : "Latest activity"}</span>
                <span>Status</span>
                <span />
              </div>

              <div className="sales-rows">
                {visible.map((c, i) => {
                  const avatar = AVATAR_TONES[i % AVATAR_TONES.length];
                  return (
                    <article key={c.id} className="sales-row">
                      <button type="button" onClick={() => (view === "Clients" ? openClientOrders(c) : openDetails(c))} className="sales-row-main sales-tap" aria-label={view === "Clients" ? `View orders for ${c.brand}` : `View details for ${c.brand}`}>
                        <span className="sales-row-initials" style={{ background: avatar.bg, color: avatar.fg }}>
                          {c.initials}
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span
                            style={{
                              display: "block",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              fontSize: 14,
                              lineHeight: 1.25,
                              fontWeight: 700,
                            }}
                          >
                            {c.brand}
                          </span>
                          <span
                            style={{
                              marginTop: 2,
                              display: "block",
                              fontSize: 12,
                              lineHeight: 1.25,
                              fontWeight: 600,
                              color: "var(--sales-muted)",
                            }}
                          >
                            {c.code}
                          </span>
                          <span
                            className="sales-row-owner-mob"
                            style={{
                              marginTop: 2,
                              display: "block",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              fontSize: 14,
                              lineHeight: 1.25,
                              color: "var(--sales-muted)",
                            }}
                          >
                            {c.owner}
                          </span>
                        </span>
                      </button>

                      <span className="sales-row-owner-desk">{c.owner}</span>

                      <div className="sales-row-right">
                        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, lineHeight: 1.25, color: "var(--sales-muted)" }}>
                          <span className="sales-row-cal-desk" style={{ display: "none" }}>
                            <Icon name={view === "Orders" ? "orders" : "calendar"} size={15} />
                          </span>
                          {view === "Orders" ? rupee(c.amount) : prettyDate(c.date)}
                        </span>
                        <span className="sales-row-status-mob">
                          <Status status={c.status} />
                        </span>
                      </div>

                      <div className="sales-row-status-desk">
                        <Status status={c.status} />
                      </div>

                      <div className="sales-client-menu-wrap" data-client-menu>
                        <button
                          type="button"
                          aria-label={`Actions for ${c.brand}`}
                          aria-expanded={view === "Clients" ? openClientMenuId === c.id : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (view === "Clients") {
                              setOpenClientMenuId((prev) => (prev === c.id ? null : c.id));
                            } else {
                              openDetails(c);
                            }
                          }}
                          className="sales-round sales-tap sales-row-more"
                        >
                          <Icon name="more" size={18} />
                        </button>

                        {view === "Clients" && openClientMenuId === c.id && (
                          <div role="menu" aria-label={`Client actions for ${c.brand}`} className="sales-client-menu">
                            <button
                              type="button"
                              role="menuitem"
                              className="sales-client-menu-item"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenClientMenuId(null);
                                setSelection(c);
                                setActionError("");
                                setOverlay(null);
                                setEditingClientId(c.id);
                                go("AddClient");
                              }}
                            >
                              <Pencil size={16} color="#07594f" />
                              <span>Edit Client</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className="sales-client-menu-item"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenClientMenuId(null);
                                setSelection(c);
                                setActionError("");
                                setOverlay("Confirm deactivate");
                              }}
                            >
                              <PauseCircle size={16} color="#9f6315" />
                              <span>{c.active ? "Deactivate" : "Reactivate"}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className="sales-client-menu-item is-danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenClientMenuId(null);
                                setSelection(c);
                                setActionError("");
                                setOverlay("Confirm delete");
                              }}
                            >
                              <Trash2 size={16} color="#c0352b" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {!visible.length && (
                <p
                  style={{
                    margin: 0,
                    borderRadius: 12,
                    border: "1px solid var(--sales-line)",
                    background: "#ffffff",
                    padding: 20,
                    fontSize: 14,
                    color: "var(--sales-muted)",
                  }}
                >
                  {dataLoading
                    ? "Loading records..."
                    : "No clients found."}
                </p>
              )}
            </div>

            {view !== "Clients" && (
              <footer className="sales-dir-footer">
                <p style={{ margin: 0 }}>
                  {rows.length ? `${(page - 1) * 5 + 1}–${Math.min(page * 5, rows.length)} of ${rows.length}` : "0 results"}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => setCurrent(page - 1)}
                    disabled={page === 1}
                    aria-label="Previous page"
                    className="sales-round sales-tap sales-page-btn"
                  >
                    <span style={{ transform: "rotate(180deg)", display: "inline-flex" }}>
                      <Icon name="chevron" size={17} />
                    </span>
                  </button>
                  <span style={{ padding: "0 6px", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                    {page} / {maxPage}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrent(page + 1)}
                    disabled={page >= maxPage}
                    aria-label="Next page"
                    className="sales-round sales-tap sales-page-btn"
                  >
                    <Icon name="chevron" size={17} />
                  </button>
                </div>
              </footer>
            )}
          </section>
        )}

        {view === "Projects" && (
          <section className="sales-shell sales-card-pad" style={{ marginTop: 16 }}>
            <h2 className="sales-card-title" style={{ fontSize: 20 }}>
              Open projects
            </h2>
            <div style={{ marginTop: 4 }} className="sales-task-list">
              {projects.map((project) => {
                const clientObj = normalizedClients.find((c) => c.id === project.clientId);
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => openProjectEditor(project, project.clientId)}
                    className="sales-tap"
                    style={{
                      display: "flex",
                      minHeight: 56,
                      width: "100%",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      borderRadius: 8,
                      border: "none",
                      background: "transparent",
                      padding: "8px 0",
                      textAlign: "left",
                      color: "var(--sales-ink)",
                    }}
                  >
                    <span>
                      <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{project.name}</span>
                      <span style={{ display: "block", fontSize: 14, color: "var(--sales-muted)" }}>
                        {project.client?.name || clientObj?.brand || project.projectCode}
                      </span>
                    </span>
                    <span style={{ flexShrink: 0, fontSize: 14, fontWeight: 600, color: "#07594f" }}>
                      {project.status}
                    </span>
                  </button>
                );
              })}
              {!projects.length && (
                <p style={{ margin: 0, padding: "16px 0", fontSize: 14, color: "var(--sales-muted)" }}>
                  No open projects found.
                </p>
              )}
            </div>
          </section>
        )}

        {view === "More" && (
          <SalesProfileModule
            onProfileUpdated={setProfileSummary}
            onModeChange={setProfileMode}
          />
        )}

        <p aria-live="polite" style={{ marginTop: 8, fontSize: 14, color: "var(--sales-muted)" }}>
          {notice}
        </p>
      </main>

      {view === "Clients" && (
        <button
          type="button"
          onClick={add}
          aria-label="Add client"
          className="sales-primary sales-tap sales-fab"
        >
          <Icon name="plus" size={25} />
        </button>
      )}

      <nav aria-label="Mobile sales navigation" className="sales-mobile-nav">
        {nav.map((item) => navItem(item, true))}
      </nav>

      {overlay && (
        <Dialog
          title={
            overlay === "Filter"
              ? "Filter clients"
              : overlay === "Confirm deactivate" || overlay === "Confirm delete"
              ? ""
              : overlay
          }
          close={() => {
            setActionError("");
            setOverlay(null);
          }}
        >
          {overlay === "Filter" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Activity status
                <select
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setCurrent(1);
                  }}
                >
                  {["All statuses", "Completed", "Pending"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Sort by
                <select
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setCurrent(1);
                  }}
                >
                  {["Newest first", "Oldest first", "Brand A–Z"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, paddingTop: 4 }}>
                <button
                  type="button"
                  className="sales-tap"
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    border: "none",
                    background: "transparent",
                    padding: "0 12px",
                    fontSize: 14,
                    fontWeight: 700,
                    color: "var(--sales-ink)",
                  }}
                  onClick={() => {
                    selectScope("All clients");
                    setStatus("All statuses");
                    setSort("Newest first");
                  }}
                >
                  Reset filters
                </button>
                <button type="button" className="sales-primary sales-tap" onClick={() => setOverlay(null)}>
                  Done
                </button>
              </div>
            </div>
          )}

          {(overlay === "Add client" || overlay === "Edit client") && (
            <form style={{ display: "flex", flexDirection: "column", gap: 12 }} onSubmit={saveClient}>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Brand name
                <input
                  required
                  pattern={".*\\S.*"}
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="brand"
                  maxLength={160}
                  defaultValue={selection?.brand || ""}
                />
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Owner name
                <input
                  required
                  pattern={".*\\S.*"}
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="owner"
                  maxLength={120}
                  defaultValue={selection?.owner === "—" ? "" : selection?.owner || ""}
                />
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Email (optional)
                <input
                  type="email"
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="email"
                  maxLength={254}
                  defaultValue={selection?.email || ""}
                />
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Phone (optional)
                <input
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="phone"
                  maxLength={30}
                  defaultValue={selection?.phone || ""}
                />
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Alternative Number (optional)
                <input
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="alternativePhone"
                  maxLength={30}
                  defaultValue={selection?.alternativePhone || ""}
                />
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                GST No. (optional)
                <input
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="gstNumber"
                  maxLength={30}
                  defaultValue={selection?.gstNumber || ""}
                />
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                Delivery Address (optional)
                <input
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="shippingAddress"
                  maxLength={1000}
                  defaultValue={selection?.shippingAddress || ""}
                />
              </label>
              <label style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                PIN Code (optional)
                <input
                  className="sales-field"
                  style={{ marginTop: 4 }}
                  name="pinCode"
                  maxLength={20}
                  defaultValue={selection?.pinCode || ""}
                />
              </label>
              <label style={{ display: "flex", minHeight: 44, alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={selection ? selection.active : true}
                  style={{ width: 16, height: 16, accentColor: "#07594f" }}
                />{" "}
                Active client
              </label>
              <button className="sales-primary sales-tap" type="submit" disabled={saving}>
                {saving ? "Saving..." : overlay === "Edit client" ? "Update Client" : "Add client"}
              </button>
            </form>
          )}

          {overlay === "Client details" && selection && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <p style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{selection.brand}</p>
                <p style={{ margin: "2px 0 0", fontSize: 14, color: "var(--sales-muted)" }}>{selection.code}</p>
              </div>
              <dl
                style={{
                  margin: 0,
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 10,
                  borderRadius: 12,
                  background: "var(--sales-canvas)",
                  padding: 12,
                  fontSize: 13.5,
                }}
              >
                <div>
                  <dt style={{ fontWeight: 700 }}>Owner / Contact</dt>
                  <dd style={{ margin: "2px 0 0", color: "var(--sales-muted)" }}>{selection.owner}</dd>
                </div>
                <div>
                  <dt style={{ fontWeight: 700 }}>Mobile</dt>
                  <dd style={{ margin: "2px 0 0", color: "var(--sales-muted)" }}>{selection.phone || "—"}</dd>
                </div>
                <div>
                  <dt style={{ fontWeight: 700 }}>Email</dt>
                  <dd style={{ margin: "2px 0 0", color: "var(--sales-muted)", wordBreak: "break-word" }}>
                    {selection.email || "—"}
                  </dd>
                </div>
                <div>
                  <dt style={{ fontWeight: 700 }}>GST No.</dt>
                  <dd style={{ margin: "2px 0 0", color: "var(--sales-muted)" }}>{selection.gstNumber || "—"}</dd>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <dt style={{ fontWeight: 700 }}>Delivery Address</dt>
                  <dd style={{ margin: "2px 0 0", color: "var(--sales-muted)" }}>
                    {selection.shippingAddress || "—"}
                    {selection.pinCode ? ` - ${selection.pinCode}` : ""}
                  </dd>
                </div>
                <div>
                  <dt style={{ fontWeight: 700, marginBottom: 2 }}>Work status</dt>
                  <dd style={{ margin: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
                    <Status status={selection.status || "Pending"} />
                    <button
                      type="button"
                      className="sales-tap"
                      disabled={saving}
                      onClick={async () => {
                        const nextStatus = selection.status === "Completed" ? "PENDING" : "COMPLETED";
                        setSaving(true);
                        try {
                          const updatedClient = await apiFetch(`/sales/clients/${selection.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ workflowStatus: nextStatus }),
                          });
                          setSelection((current) => current?.id === selection.id
                            ? { ...current, ...updatedClient, status: nextStatus === "COMPLETED" ? "Completed" : "Pending" }
                            : current);
                          await loadWorkspaceData();
                          await loadClientDetail(selection.id);
                          setNotice(`${selection.brand} marked ${nextStatus === "COMPLETED" ? "Completed" : "Pending"}.`);
                        } catch (err) {
                          setError(err?.message || "Unable to update client work status.");
                        } finally {
                          setSaving(false);
                        }
                      }}
                      style={{ border: "1px solid var(--sales-line)", background: "#ffffff", borderRadius: 8, padding: "6px 10px", fontSize: 12, fontWeight: 700, color: "#07594f" }}
                    >
                      {selection.status === "Completed" ? "Mark as Pending" : "Mark as Completed"}
                    </button>
                  </dd>
                </div>
                <div>
                  <dt style={{ fontWeight: 700 }}>Latest activity</dt>
                  <dd style={{ margin: "2px 0 0", color: "var(--sales-muted)" }}>{prettyDate(selection.date)}</dd>
                </div>
              </dl>

              {/* Linked Projects */}
              <div style={{ borderRadius: 12, border: "1px solid var(--sales-line)", padding: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <strong style={{ fontSize: 14 }}>
                    Projects ({clientDetail?.projects?.length ?? selection.projects?.length ?? 0})
                  </strong>
                  <button
                    type="button"
                    onClick={() => openProjectEditor(null, selection.id)}
                    style={{
                      border: "1px solid var(--sales-line)",
                      background: "#eef8f4",
                      borderRadius: 8,
                      padding: "4px 10px",
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: "#07594f",
                      cursor: "pointer",
                    }}
                  >
                    + Add Project
                  </button>
                </div>
                {clientDetailLoading ? (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--sales-muted)" }}>Loading projects...</p>
                ) : (clientDetail?.projects || []).length ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {clientDetail.projects.map((p) => (
                      <div
                        key={p.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          borderRadius: 8,
                          background: "var(--sales-canvas)",
                          padding: "8px 10px",
                          fontSize: 13,
                        }}
                      >
                        <div>
                          <strong>{p.name}</strong>
                          <div style={{ fontSize: 12, color: "var(--sales-muted)" }}>
                            {p.projectCode} · {rupee(p.grandTotal ?? p.orders?.[0]?.amount ?? 0)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openProjectEditor(p, selection.id)}
                          style={{
                            border: "1px solid var(--sales-line)",
                            background: "#ffffff",
                            borderRadius: 7,
                            padding: "4px 10px",
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#07594f",
                            cursor: "pointer",
                          }}
                        >
                          Edit
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--sales-muted)" }}>No projects added yet.</p>
                )}
              </div>

              {/* Payment Summary */}
              {clientDetail?.paymentSummary && (
                <div style={{ borderRadius: 12, border: "1px solid var(--sales-line)", padding: 12 }}>
                  <strong style={{ fontSize: 14, display: "block", marginBottom: 8 }}>Payment Summary</strong>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, fontSize: 12.5 }}>
                    <div style={{ borderRadius: 8, background: "#e5f6f0", padding: "6px 8px" }}>
                      <div style={{ color: "var(--sales-muted)" }}>Total</div>
                      <strong>{rupee(clientDetail.paymentSummary.totalValue)}</strong>
                    </div>
                    <div style={{ borderRadius: 8, background: "#e7f7ea", padding: "6px 8px" }}>
                      <div style={{ color: "var(--sales-muted)" }}>Paid</div>
                      <strong style={{ color: "#0b6e4f" }}>{rupee(clientDetail.paymentSummary.totalPaid)}</strong>
                    </div>
                    <div style={{ borderRadius: 8, background: "#fdf1dd", padding: "6px 8px" }}>
                      <div style={{ color: "var(--sales-muted)" }}>Pending</div>
                      <strong style={{ color: "#9b5c14" }}>{rupee(clientDetail.paymentSummary.pendingAmount)}</strong>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                    <input
                      type="number"
                      min={1}
                      placeholder="Amount ₹"
                      value={quickPayAmount}
                      onChange={(e) => setQuickPayAmount(e.target.value)}
                      className="sales-field"
                      style={{ minHeight: 36, fontSize: 13 }}
                    />
                    <select
                      value={quickPayMethod}
                      onChange={(e) => setQuickPayMethod(e.target.value)}
                      className="sales-field"
                      style={{ minHeight: 36, fontSize: 13 }}
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        const amt = Number(quickPayAmount);
                        if (!amt || amt <= 0) return;
                        try {
                          await apiFetch(`/sales/clients/${selection.id}/payments`, {
                            method: "POST",
                            body: JSON.stringify({ amount: amt, method: quickPayMethod }),
                          });
                          setQuickPayAmount("");
                          await loadClientDetail(selection.id);
                          await loadWorkspaceData();
                          setNotice(`Recorded payment of ${rupee(amt)}.`);
                        } catch (err) {
                          setError(err?.message || "Unable to record payment.");
                        }
                      }}
                      className="sales-primary sales-tap"
                      style={{ minHeight: 36, padding: "0 12px", fontSize: 12.5, whiteSpace: "nowrap" }}
                    >
                      + Pay
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="sales-primary sales-tap"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const id = selection?.id;
                    setOverlay(null);
                    if (id) {
                      setEditingClientId(id);
                      go("AddClient");
                    }
                  }}
                >
                  Edit client
                </button>
                <button
                  type="button"
                  className="sales-tap"
                  onClick={async () => {
                    try {
                      await apiFetch(`/sales/clients/${selection.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ isActive: !selection.active }),
                      });
                      setNotice(`${selection.brand} ${selection.active ? "deactivated" : "reactivated"}.`);
                      setOverlay(null);
                      await loadWorkspaceData();
                    } catch (err) {
                      setError(err?.message || "Unable to update client status.");
                    }
                  }}
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    border: "1px solid #d5e3dd",
                    background: "#ffffff",
                    padding: "0 14px",
                    fontSize: 13.5,
                    fontWeight: 700,
                    color: selection.active ? "#a12d28" : "#07594f",
                  }}
                >
                  {selection.active ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            </div>
          )}

          {overlay === "Confirm deactivate" && selection && (
            <div className="sales-confirm-body">
              <span className="sales-confirm-badge" style={{ background: "#fdf0d5", color: "#9f6315" }}>
                <PauseCircle size={26} />
              </span>
              <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>
                {selection.active ? "Deactivate Client?" : "Reactivate Client?"}
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: "var(--sales-muted)", lineHeight: 1.45 }}>
                {selection.active
                  ? "The client will be marked as inactive. You can reactivate it later."
                  : "The client will be marked as active again."}
              </p>
              {actionError && (
                <p style={{ margin: 0, fontSize: 13, color: "#a12d28" }}>{actionError}</p>
              )}
              <div className="sales-confirm-actions">
                <button
                  type="button"
                  onClick={() => setOverlay(null)}
                  className="sales-confirm-cancel sales-tap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    setActionError("");
                    try {
                      await apiFetch(`/sales/clients/${selection.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ isActive: !selection.active }),
                      });
                      setNotice(`${selection.brand} ${selection.active ? "deactivated" : "reactivated"}.`);
                      setOverlay(null);
                      await loadWorkspaceData();
                    } catch (err) {
                      setActionError(err?.message || "Unable to update client status.");
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className={selection.active ? "sales-confirm-amber sales-tap" : "sales-primary sales-tap"}
                >
                  {saving ? "Updating..." : selection.active ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            </div>
          )}

          {overlay === "Confirm delete" && selection && (
            <div className="sales-confirm-body">
              <span className="sales-confirm-badge" style={{ background: "#fdeaea", color: "#c02822" }}>
                <Trash2 size={24} />
              </span>
              <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>Delete Client?</h3>
              <p style={{ margin: 0, fontSize: 14, color: "var(--sales-muted)", lineHeight: 1.45 }}>
                This client has linked records and cannot be permanently deleted. Deactivate this client instead.
              </p>
              {actionError && (
                <p style={{ margin: 0, fontSize: 13, color: "#a12d28", lineHeight: 1.4 }}>{actionError}</p>
              )}
              <div className="sales-confirm-actions">
                <button
                  type="button"
                  onClick={() => setOverlay(null)}
                  className="sales-confirm-cancel sales-tap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving || !selection.active}
                  onClick={async () => {
                    setSaving(true);
                    setActionError("");
                    try {
                      await apiFetch(`/sales/clients/${selection.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ isActive: false }),
                      });
                      setNotice(`${selection.brand} deactivated.`);
                      setOverlay(null);
                      await loadWorkspaceData();
                    } catch (err) {
                      setActionError(err?.message || "Unable to deactivate client.");
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="sales-primary sales-tap"
                >
                  {saving ? "Deactivating..." : selection.active ? "Deactivate Client" : "Already Deactivated"}
                </button>
              </div>
            </div>
          )}

          {overlay === "Notifications" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ margin: 0, fontSize: 14, color: "var(--sales-muted)" }}>
                {unreadCount ? `${unreadCount} unread updates` : "You’re up to date"}
              </p>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  borderRadius: 12,
                  background: "var(--sales-canvas)",
                  padding: 12,
                  fontSize: 14,
                }}
              >
                {notifications.length ? (
                  notifications.slice(0, 6).map((n) => (
                    <p key={n.id} style={{ margin: 0 }}>
                      <strong>{n.title}:</strong> {n.message}
                    </p>
                  ))
                ) : (
                  <p style={{ margin: 0, color: "var(--sales-muted)" }}>No notifications yet.</p>
                )}
              </div>
              <button
                type="button"
                className="sales-primary sales-tap"
                disabled={!unreadCount}
                onClick={markNotificationsRead}
              >
                {unreadCount ? "Mark as read" : "All read"}
              </button>
            </div>
          )}

          {overlay === "Profile" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <p style={{ margin: 0, fontWeight: 700 }}>{displayName}</p>
              <p style={{ margin: 0, fontSize: 14, color: "var(--sales-muted)" }}>
                {user?.email || "Sales Team"} · Meldima Comfort Pvt. Ltd.
              </p>
              <p style={{ margin: 0, fontSize: 14, color: "var(--sales-muted)" }}>
                Roles: {(user?.roles || ["SALES"]).join(", ")}
              </p>
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
