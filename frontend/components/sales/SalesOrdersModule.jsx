"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  FileText,
  Filter,
  Mail,
  MoreVertical,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { notify } from "@/lib/toast";
import CreateProjectView from "@/components/sales/CreateProjectView";

function rupee(n) {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

function prettyDate(value) {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "CL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function StatusPill({ status }) {
  const s = String(status || "Pending");
  const cls =
    s === "Completed" || s === "COMPLETED" || s === "Confirmed" || s === "ACTIVE"
      ? "is-completed"
      : s === "In Progress" || s === "IN_PROGRESS"
      ? "is-progress"
      : "is-pending";
  const label =
    s === "ACTIVE"
      ? "Confirmed"
      : s === "COMPLETED"
      ? "Completed"
      : s === "DRAFT"
      ? "Pending"
      : s;
  return <span className={`sales-ord-pill ${cls}`}>{label}</span>;
}

export default function SalesOrdersModule({ TextileArt, onWorkspaceRefresh, onAddClient }) {
  const [screen, setScreen] = useState("directory"); // directory | client | project | order | addProject
  const [directory, setDirectory] = useState({
    stats: { totalClients: 0, totalProjects: 0, pendingProjects: 0, inProgressProjects: 0, completedProjects: 0, totalValue: 0 },
    clients: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [clientFilter, setClientFilter] = useState("All");
  const [projectFilter, setProjectFilter] = useState("All");
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [filterOpen, setFilterOpen] = useState(false);
  const [moreClientMenuId, setMoreClientMenuId] = useState(null);
  const [orderMoreOpen, setOrderMoreOpen] = useState(false);

  const [selectedClientId, setSelectedClientId] = useState(null);
  const [clientDetail, setClientDetail] = useState(null);
  const [clientTab, setClientTab] = useState("projects"); // projects | orders

  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [projectDetail, setProjectDetail] = useState(null);
  const [projectTab, setProjectTab] = useState("progress"); // progress | details | orders | activity

  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [orderDetail, setOrderDetail] = useState(null);
  const [orderTab, setOrderTab] = useState("overview"); // overview | items | payment | timeline

  const [thumbMap, setThumbMap] = useState({});
  const [editingStage, setEditingStage] = useState(null);
  const [stageStatus, setStageStatus] = useState("IN_PROGRESS");
  const [stageProgress, setStageProgress] = useState(50);
  const [stageNotes, setStageNotes] = useState("");
  const [savingStage, setSavingStage] = useState(false);

  const [editOrderOpen, setEditOrderOpen] = useState(false);
  const [orderForm, setOrderForm] = useState({
    title: "",
    expectedDelivery: "",
    quantity: 1,
    amount: 0,
    status: "ACTIVE",
    deliveryAddress: "",
    notes: "",
  });
  const [savingOrder, setSavingOrder] = useState(false);

  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Bank Transfer");
  const [payRef, setPayRef] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  const resolveThumbnails = useCallback(async (projectsList) => {
    const paths = [];
    for (const p of projectsList || []) {
      const items = p.orders?.[0]?.items || [];
      for (const item of items) {
        const storagePath = item.specifications?.images?.[0]?.storagePath;
        if (storagePath && !thumbMap[storagePath]) {
          paths.push(storagePath);
        }
      }
    }
    const unique = [...new Set(paths)];
    if (!unique.length) return;
    const entries = await Promise.all(
      unique.map(async (storagePath) => {
        try {
          const res = await apiFetch("/sales/uploads/download-url", {
            method: "POST",
            body: JSON.stringify({ storagePath }),
          });
          return [storagePath, res?.signedUrl || ""];
        } catch {
          return [storagePath, ""];
        }
      })
    );
    setThumbMap((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
  }, [thumbMap]);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch("/sales/orders-directory");
      setDirectory(
        res || {
          stats: { totalClients: 0, totalProjects: 0, pendingProjects: 0, inProgressProjects: 0, completedProjects: 0, totalValue: 0 },
          clients: [],
        }
      );
    } catch (err) {
      setError(err?.message || "Unable to load Orders Directory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const openClientOverview = async (clientId) => {
    setSelectedClientId(clientId);
    setClientTab("projects");
    setScreen("client");
    setError("");
    try {
      const detail = await apiFetch(`/sales/clients/${clientId}`);
      setClientDetail(detail);
      resolveThumbnails(detail?.projects || []);
    } catch (err) {
      setError(err?.message || "Unable to load client overview.");
    }
  };

  const openProjectDetails = async (projectId) => {
    setSelectedProjectId(projectId);
    setProjectTab("progress");
    setScreen("project");
    setError("");
    try {
      const detail = await apiFetch(`/sales/projects/${projectId}`);
      setProjectDetail(detail);
      resolveThumbnails([detail]);
    } catch (err) {
      setError(err?.message || "Unable to load project details.");
    }
  };

  const openOrderDetails = async (orderId) => {
    setSelectedOrderId(orderId);
    setOrderTab("overview");
    setScreen("order");
    setError("");
    try {
      const detail = await apiFetch(`/sales/orders/${orderId}`);
      setOrderDetail(detail);
    } catch (err) {
      setError(err?.message || "Unable to load order details.");
    }
  };

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (directory.clients || []).filter((c) => {
      const matchesStatus = statusFilter === "All" || c.workflowStatus === statusFilter;
      const matchesClient = clientFilter === "All" || c.id === clientFilter;
      const matchesProject =
        projectFilter === "All" || (c.projects || []).some((p) => p.id === projectFilter);
      const projectText = (c.projects || []).map((p) => `${p.projectCode} ${p.name}`).join(" ");
      const matchesQuery =
        !q ||
        `${c.name} ${c.clientCode} ${c.phone || ""} ${c.email || ""} ${projectText}`
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesClient && matchesProject && matchesQuery;
    });
  }, [directory.clients, search, statusFilter, clientFilter, projectFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedClients = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredClients.slice(start, start + pageSize);
  }, [filteredClients, safePage]);

  const allProjectOptions = useMemo(() => {
    const out = [];
    for (const c of directory.clients || []) {
      for (const p of c.projects || []) {
        out.push({ id: p.id, label: `${p.projectCode} · ${p.name}` });
      }
    }
    return out;
  }, [directory.clients]);

  const openStageModal = (st) => {
    setEditingStage(st);
    setStageStatus(st.status || "IN_PROGRESS");
    setStageProgress(st.progressPercent || (st.status === "COMPLETED" ? 100 : 50));
    setStageNotes(st.notes || "");
  };

  const openEditOrderModal = () => {
    if (!orderDetail) return;
    setOrderForm({
      title: orderDetail.title || "",
      expectedDelivery: orderDetail.expectedDelivery
        ? new Date(orderDetail.expectedDelivery).toISOString().slice(0, 10)
        : "",
      quantity: orderDetail.quantity || 1,
      amount: Number(orderDetail.amount || 0),
      status: orderDetail.status || "ACTIVE",
      deliveryAddress: orderDetail.deliveryAddress || "",
      notes: orderDetail.notes || "",
    });
    setEditOrderOpen(true);
  };

  const getProjectThumb = (project) => {
    const storagePath = project?.orders?.[0]?.items?.[0]?.specifications?.images?.[0]?.storagePath;
    return storagePath ? thumbMap[storagePath] || "" : "";
  };

  const getProjectTotalQty = (project) => {
    const items = project?.orders?.[0]?.items || [];
    if (items.length) return items.reduce((s, it) => s + Number(it.quantity || 0), 0);
    return (project?.orders || []).reduce((s, o) => s + Number(o.quantity || 0), 0);
  };

  const getProjectValue = (project) => {
    if (project?.grandTotal !== null && project?.grandTotal !== undefined) return Number(project.grandTotal);
    return (project?.orders || []).reduce((s, o) => s + Number(o.amount || 0), 0);
  };

  const computeClientStatsFromDetail = (detail) => {
    const projs = detail?.projects || [];
    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    for (const p of projs) {
      if (p.status === "COMPLETED") completed += 1;
      else {
        const stages = p.stages || [];
        const anyStarted = stages.some((s) => s.status === "IN_PROGRESS" || s.status === "COMPLETED");
        if (anyStarted) inProgress += 1;
        else pending += 1;
      }
    }
    return { total: projs.length, pending, inProgress, completed };
  };

  const handleSaveStage = async (e) => {
    e.preventDefault();
    if (!editingStage || !selectedProjectId) return;
    setSavingStage(true);
    setError("");
    try {
      await apiFetch(`/sales/projects/${selectedProjectId}/stages/${editingStage.stageKey}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: stageStatus,
          progressPercent: stageStatus === "IN_PROGRESS" ? Number(stageProgress || 50) : stageStatus === "COMPLETED" ? 100 : 0,
          notes: stageNotes.trim() || null,
        }),
      });
      setEditingStage(null);
      const msg = `${editingStage.stageLabel} stage updated.`;
      setBanner(msg);
      notify.success(msg);
      await openProjectDetails(selectedProjectId);
      await loadDirectory();
      onWorkspaceRefresh?.();
    } catch (err) {
      const msg = err?.message || "Unable to update project stage.";
      setError(msg);
      notify.error(msg);
    } finally {
      setSavingStage(false);
    }
  };

  const handleSaveOrderEdit = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setSavingOrder(true);
    setError("");
    try {
      await apiFetch(`/sales/orders/${selectedOrderId}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: orderForm.title.trim(),
          quantity: Number(orderForm.quantity || 1),
          amount: Number(orderForm.amount || 0),
          status: orderForm.status,
          deliveryAddress: orderForm.deliveryAddress.trim() || null,
          expectedDelivery: orderForm.expectedDelivery || null,
          notes: orderForm.notes.trim() || null,
        }),
      });
      setEditOrderOpen(false);
      setBanner("Order updated successfully.");
      notify.success("Order updated successfully.");
      await openOrderDetails(selectedOrderId);
      await loadDirectory();
      onWorkspaceRefresh?.();
    } catch (err) {
      const msg = err?.message || "Unable to update order.";
      setError(msg);
      notify.error(msg);
    } finally {
      setSavingOrder(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!orderDetail?.clientId || !amt || amt <= 0) return;
    setSavingPay(true);
    setError("");
    try {
      await apiFetch(`/sales/clients/${orderDetail.clientId}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount: amt,
          method: payMethod,
          referenceNumber: payRef.trim() || null,
          notes: `Payment for ${orderDetail.orderNumber}`,
        }),
      });
      setPayAmount("");
      setPayRef("");
      const msg = `Payment of ${rupee(amt)} recorded.`;
      setBanner(msg);
      notify.success(msg);
      await openOrderDetails(selectedOrderId);
      await loadDirectory();
    } catch (err) {
      const msg = err?.message || "Unable to record payment.";
      setError(msg);
      notify.error(msg);
    } finally {
      setSavingPay(false);
    }
  };

  if (screen === "addProject" && selectedClientId) {
    return (
      <CreateProjectView
        defaultDeliveryAddress={clientDetail?.shippingAddress || ""}
        existingCount={clientDetail?.projects?.length || 0}
        onCancel={() => setScreen("client")}
        onSaveProject={async (entry) => {
          setError("");
          try {
            const sanitized = {
              projectCode: entry.projectCode,
              name: entry.name,
              category: entry.category || null,
              productType: entry.productType || null,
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
            await apiFetch(`/sales/clients/${selectedClientId}/projects`, {
              method: "POST",
              body: JSON.stringify(sanitized),
            });
            setBanner(`Project ${entry.name} added.`);
            await openClientOverview(selectedClientId);
            await loadDirectory();
            onWorkspaceRefresh?.();
          } catch (err) {
            setError(err?.message || "Unable to create project.");
          }
        }}
      />
    );
  }

  return (
    <div className="sales-ord-wrap sales-animate-enter">
      {banner && (
        <div role="status" className="sales-acp-success-banner">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="sales-acp-success-icon">
              <Check size={16} strokeWidth={2.5} />
            </span>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{banner}</p>
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setBanner("")}
            style={{ border: "none", background: "transparent", color: "#2d5f51", cursor: "pointer" }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            borderRadius: 12,
            border: "1px solid #f0c2be",
            background: "#fdf2f1",
            padding: "10px 14px",
            fontSize: 14,
            color: "#8f2c27",
          }}
        >
          {error}
        </div>
      )}

      {/* DESKTOP ORDERS MODULE */}
      <div className="sales-ord-desktop">
        {/* DESKTOP SCREEN 1: ORDERS DIRECTORY */}
        {screen === "directory" && (
          <>
            <div className="sales-dord-row">
              <div>
                <h1 className="sales-dord-h1">Orders</h1>
                <p className="sales-dord-muted" style={{ margin: "4px 0 0" }}>
                  Client orders, projects and production progress
                </p>
              </div>
            </div>

            <div className="sales-dord-card sales-dord-stats">
              <div>
                <span className="sales-dord-muted">Total clients</span>
                <strong>{directory.stats.totalClients}</strong>
              </div>
              <div>
                <span className="sales-dord-muted">Total projects</span>
                <strong>{directory.stats.totalProjects}</strong>
              </div>
              <div>
                <span className="sales-dord-muted">Pending</span>
                <strong>{directory.stats.pendingProjects ?? 0}</strong>
              </div>
              <div>
                <span className="sales-dord-muted">Completed</span>
                <strong>{directory.stats.completedProjects}</strong>
              </div>
            </div>

            <div className="sales-dord-card">
              <div className="sales-dord-row" style={{ marginBottom: 16 }}>
                <div className="sales-dord-input-wrap">
                  <Search size={16} />
                  <input
                    aria-label="Search orders"
                    placeholder="Search client, project or order ID"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    className="sales-dord-input"
                  />
                </div>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="sales-dord-select"
                >
                  <option value="All">Status: All</option>
                  <option value="Pending">Status: Pending</option>
                  <option value="In Progress">Status: In Progress</option>
                  <option value="Completed">Status: Completed</option>
                </select>
              </div>

              <div className="sales-dord-table-wrap">
                {loading ? (
                  <p className="sales-dord-muted" style={{ padding: "20px 0" }}>
                    Loading client orders...
                  </p>
                ) : paginatedClients.length === 0 ? (
                  <p className="sales-dord-muted" style={{ padding: "24px 0", textAlign: "center" }}>
                    No clients match your current filters.
                  </p>
                ) : (
                  <table className="sales-dord-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Client ID</th>
                        <th>Projects</th>
                        <th>Orders</th>
                        <th>Order value</th>
                        <th>Latest activity</th>
                        <th>Status</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedClients.map((client) => (
                        <tr key={client.id} onClick={() => openClientOverview(client.id)}>
                          <td>
                            <b>{client.name}</b>
                          </td>
                          <td>{client.clientCode}</td>
                          <td>{client.projectsCount ?? 0}</td>
                          <td>{client.ordersCount ?? 0}</td>
                          <td>
                            <b>{rupee(client.totalValue)}</b>
                          </td>
                          <td>{prettyDate(client.latestActivity || client.createdAt)}</td>
                          <td>
                            <StatusPill status={client.workflowStatus} />
                          </td>
                          <td onClick={(e) => e.stopPropagation()} style={{ textAlign: "right" }}>
                            <div className="sales-dord-menu-wrap">
                              <button
                                type="button"
                                aria-label="More actions"
                                onClick={() =>
                                  setMoreClientMenuId((cur) => (cur === client.id ? null : client.id))
                                }
                                className="sales-dord-btn"
                                style={{ height: 34, padding: "0 10px" }}
                              >
                                <MoreVertical size={15} />
                              </button>
                              {moreClientMenuId === client.id && (
                                <div className="sales-dord-menu-pop">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoreClientMenuId(null);
                                      openClientOverview(client.id);
                                    }}
                                  >
                                    <ChevronRight size={14} /> View client overview
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      setMoreClientMenuId(null);
                                      await openClientOverview(client.id);
                                      setScreen("addProject");
                                    }}
                                  >
                                    <Plus size={14} /> Add project
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

            </div>
          </>
        )}

        {/* DESKTOP SCREEN 2: CLIENT OVERVIEW */}
        {screen === "client" && (
          <>
            <div className="sales-dord-crumb">
              <button type="button" onClick={() => setScreen("directory")}>
                Orders
              </button>
              <span>/</span>
              <span>Client overview</span>
            </div>

            {!clientDetail ? (
              <div className="sales-dord-card">Loading client overview...</div>
            ) : (
              (() => {
                const cStats = computeClientStatsFromDetail(clientDetail);
                const cCode =
                  (directory.clients || []).find((x) => x.id === clientDetail.id)?.clientCode ||
                  `CL-${String(clientDetail.id || "").slice(0, 4).toUpperCase()}`;
                const totalVal = (clientDetail.projects || []).reduce(
                  (s, p) => s + getProjectValue(p),
                  0
                );
                const allOrders = (clientDetail.projects || []).flatMap((p) =>
                  (p.orders || []).map((o) => ({
                    ...o,
                    projectName: p.name,
                    projectCode: p.projectCode,
                  }))
                );

                return (
                  <>
                    <div className="sales-dord-row">
                      <div>
                        <h1 className="sales-dord-h1">{clientDetail.name}</h1>
                        <p className="sales-dord-muted" style={{ margin: "4px 0 0" }}>
                          {cCode} · Client since {prettyDate(clientDetail.createdAt)}
                        </p>
                      </div>
                      <div className="sales-dord-row">
                        {clientDetail.phone && (
                          <a href={`tel:${clientDetail.phone}`} className="sales-dord-btn" style={{ textDecoration: "none" }}>
                            <Phone size={15} /> Call
                          </a>
                        )}
                        {clientDetail.email && (
                          <a href={`mailto:${clientDetail.email}`} className="sales-dord-btn" style={{ textDecoration: "none" }}>
                            <Mail size={15} /> Email
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setScreen("addProject")}
                          className="sales-dord-btn is-primary"
                        >
                          <Plus size={15} /> Add project
                        </button>
                      </div>
                    </div>

                    <div className="sales-dord-card sales-dord-stats">
                      <div>
                        <span className="sales-dord-muted">Total value</span>
                        <strong>{rupee(totalVal)}</strong>
                      </div>
                      <div>
                        <span className="sales-dord-muted">Projects</span>
                        <strong>{cStats.total}</strong>
                      </div>
                      <div>
                        <span className="sales-dord-muted">Pending</span>
                        <strong>{cStats.pending}</strong>
                      </div>
                      <div>
                        <span className="sales-dord-muted">In progress</span>
                        <strong>{cStats.inProgress}</strong>
                      </div>
                      <div>
                        <span className="sales-dord-muted">Completed</span>
                        <strong>{cStats.completed}</strong>
                      </div>
                    </div>

                    <div className="sales-dord-split">
                      <div className="sales-dord-card sales-dord-main-col">
                        <div className="sales-dord-tabs" style={{ marginBottom: 14 }}>
                          <button
                            type="button"
                            className={clientTab === "projects" ? "is-on" : ""}
                            onClick={() => setClientTab("projects")}
                          >
                            Projects
                          </button>
                          <button
                            type="button"
                            className={clientTab === "orders" ? "is-on" : ""}
                            onClick={() => setClientTab("orders")}
                          >
                            Orders
                          </button>
                        </div>

                        <div className="sales-dord-table-wrap">
                          {clientTab === "projects" ? (
                            (clientDetail.projects || []).length === 0 ? (
                              <p className="sales-dord-muted" style={{ padding: "18px 0" }}>
                                No projects added yet for this client.
                              </p>
                            ) : (
                              <table className="sales-dord-table">
                                <thead>
                                  <tr>
                                    <th>Project</th>
                                    <th>Quantity</th>
                                    <th>Value</th>
                                    <th>Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(clientDetail.projects || []).map((proj) => {
                                    const thumb = getProjectThumb(proj);
                                    const qty = getProjectTotalQty(proj);
                                    const val = getProjectValue(proj);
                                    const stages = proj.stages || [];
                                    const pStatus =
                                      proj.status === "COMPLETED"
                                        ? "Completed"
                                        : stages.some(
                                            (s) => s.status === "IN_PROGRESS" || s.status === "COMPLETED"
                                          )
                                        ? "In Progress"
                                        : "Pending";
                                    return (
                                      <tr key={proj.id} onClick={() => openProjectDetails(proj.id)}>
                                        <td>
                                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                            <div className="sales-dord-thumb">
                                              {thumb ? (
                                                <img
                                                  src={thumb}
                                                  alt={proj.name}
                                                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                                />
                                              ) : (
                                                <Package size={16} />
                                              )}
                                            </div>
                                            <div>
                                              <b>{proj.name}</b>
                                              <div className="sales-dord-muted" style={{ fontSize: 12.5 }}>
                                                {proj.projectCode}
                                              </div>
                                            </div>
                                          </div>
                                        </td>
                                        <td>{qty} pcs</td>
                                        <td>{rupee(val)}</td>
                                        <td>
                                          <StatusPill status={pStatus} />
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )
                          ) : allOrders.length === 0 ? (
                            <p className="sales-dord-muted" style={{ padding: "18px 0" }}>
                              No orders linked yet.
                            </p>
                          ) : (
                            <table className="sales-dord-table">
                              <thead>
                                <tr>
                                  <th>Order</th>
                                  <th>Project</th>
                                  <th>Quantity</th>
                                  <th>Value</th>
                                  <th>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {allOrders.map((ord) => (
                                  <tr key={ord.id} onClick={() => openOrderDetails(ord.id)}>
                                    <td>
                                      <b>{ord.orderNumber}</b>
                                      <div className="sales-dord-muted" style={{ fontSize: 12.5 }}>
                                        {prettyDate(ord.createdAt)}
                                      </div>
                                    </td>
                                    <td>
                                      {ord.projectName} ({ord.projectCode})
                                    </td>
                                    <td>{ord.quantity} pcs</td>
                                    <td>{rupee(ord.amount)}</td>
                                    <td>
                                      <StatusPill status={ord.status} />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      </div>

                      <div className="sales-dord-card sales-dord-side-col">
                        <h2 className="sales-dord-h2">Client details</h2>
                        <dl className="sales-dord-dl">
                          <dt>Contact</dt>
                          <dd>{clientDetail.contactPerson || "—"}</dd>
                          <dt>Phone</dt>
                          <dd>{clientDetail.phone || "—"}</dd>
                          <dt>Email</dt>
                          <dd>{clientDetail.email || "—"}</dd>
                          <dt>GST no.</dt>
                          <dd>{clientDetail.gstNumber || "—"}</dd>
                          <dt>Address</dt>
                          <dd>{clientDetail.shippingAddress || clientDetail.billingAddress || "—"}</dd>
                        </dl>
                      </div>
                    </div>
                  </>
                );
              })()
            )}
          </>
        )}

        {/* DESKTOP SCREEN 3: PROJECT DETAILS */}
        {screen === "project" && (
          <>
            <div className="sales-dord-crumb">
              <button type="button" onClick={() => setScreen("directory")}>
                Orders
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() => (selectedClientId ? openClientOverview(selectedClientId) : setScreen("client"))}
              >
                Client overview
              </button>
              <span>/</span>
              <span>Project details</span>
            </div>

            {!projectDetail ? (
              <div className="sales-dord-card">Loading project details...</div>
            ) : (
              (() => {
                const thumb = getProjectThumb(projectDetail);
                const qty = getProjectTotalQty(projectDetail);
                const val = getProjectValue(projectDetail);
                const stages = projectDetail.stages || [];
                const activeStage =
                  stages.find((s) => s.status === "IN_PROGRESS") ||
                  stages.find((s) => s.status === "PENDING") ||
                  stages[stages.length - 1];
                const items = projectDetail.orders?.[0]?.items || [];
                const firstItem = items[0] || {};
                const colors = [
                  ...new Set(items.map((it) => it.specifications?.color).filter(Boolean)),
                ];
                const sizes = [
                  ...new Set(
                    items.flatMap((it) =>
                      (it.specifications?.sizes || []).map((sz) => sz.size).filter(Boolean)
                    )
                  ),
                ];

                return (
                  <>
                    <div className="sales-dord-row">
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <div className="sales-dord-thumb" style={{ width: 52, height: 52 }}>
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={projectDetail.name}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <Package size={20} />
                          )}
                        </div>
                        <div>
                          <h1 className="sales-dord-h1">
                            {projectDetail.projectCode} · {projectDetail.name}
                          </h1>
                          <p className="sales-dord-muted" style={{ margin: "4px 0 0" }}>
                            {projectDetail.client?.name} · {qty} pcs · {rupee(val)}
                          </p>
                        </div>
                      </div>
                      <div className="sales-dord-row">
                        <StatusPill status={projectDetail.workflowStatus} />
                      </div>
                    </div>

                    <div className="sales-dord-card">
                      <div className="sales-dord-row">
                        <h2 className="sales-dord-h2">Production progress</h2>
                        <b>{projectDetail.progressPercent ?? 0}%</b>
                      </div>
                      <div className="sales-dord-steps">
                        {stages.map((st) => {
                          const cls =
                            st.status === "COMPLETED"
                              ? "is-done"
                              : st.status === "IN_PROGRESS"
                              ? "is-active"
                              : "";
                          const sub =
                            st.status === "COMPLETED"
                              ? `Done ${prettyDate(st.completedAt)}`
                              : st.status === "IN_PROGRESS"
                              ? `${st.progressPercent || 50}% complete`
                              : "Pending";
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => openStageModal(st)}
                              className={`sales-dord-step ${cls}`}
                            >
                              <b>{st.stageLabel}</b>
                              <small>{sub}</small>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="sales-dord-tabs">
                      <button
                        type="button"
                        className={projectTab === "progress" ? "is-on" : ""}
                        onClick={() => setProjectTab("progress")}
                      >
                        Progress
                      </button>
                      <button
                        type="button"
                        className={projectTab === "details" ? "is-on" : ""}
                        onClick={() => setProjectTab("details")}
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        className={projectTab === "orders" ? "is-on" : ""}
                        onClick={() => setProjectTab("orders")}
                      >
                        Orders
                      </button>
                      <button
                        type="button"
                        className={projectTab === "activity" ? "is-on" : ""}
                        onClick={() => setProjectTab("activity")}
                      >
                        Activity
                      </button>
                      <button
                        type="button"
                        className={projectTab === "documents" ? "is-on" : ""}
                        onClick={() => setProjectTab("documents")}
                      >
                        Documents
                      </button>
                    </div>

                    <div className="sales-dord-split">
                      <div className="sales-dord-card sales-dord-main-col">
                        {projectTab === "progress" && (
                          <>
                            <h2 className="sales-dord-h2">
                              Current stage: {activeStage?.stageLabel || "Sampling"}
                            </h2>
                            <p className="sales-dord-muted" style={{ margin: "8px 0 16px" }}>
                              {activeStage?.notes
                                ? `${activeStage.notes} · `
                                : activeStage?.status === "IN_PROGRESS"
                                ? `${activeStage.progressPercent || 50}% complete. `
                                : activeStage?.status === "COMPLETED"
                                ? "All production stages completed. "
                                : "Awaiting stage start. "}
                              {projectDetail.deliveryDate
                                ? `Target delivery is ${prettyDate(projectDetail.deliveryDate)}.`
                                : ""}
                            </p>
                            {activeStage && (
                              <button
                                type="button"
                                onClick={() => openStageModal(activeStage)}
                                className="sales-dord-btn is-primary"
                              >
                                Update progress
                              </button>
                            )}
                          </>
                        )}

                        {projectTab === "details" && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                            <h2 className="sales-dord-h2">Product specifications</h2>
                            {items.length === 0 ? (
                              <p className="sales-dord-muted">No product items recorded.</p>
                            ) : (
                              items.map((item) => {
                                const imgPath = item.specifications?.images?.[0]?.storagePath;
                                const imgUrl = imgPath ? thumbMap[imgPath] : "";
                                return (
                                  <div
                                    key={item.id}
                                    style={{
                                      display: "flex",
                                      gap: 12,
                                      alignItems: "center",
                                      padding: 12,
                                      border: "1px solid #edf0ee",
                                      borderRadius: 10,
                                    }}
                                  >
                                    <div className="sales-dord-thumb" style={{ width: 52, height: 52 }}>
                                      {imgUrl ? (
                                        <img
                                          src={imgUrl}
                                          alt={item.description}
                                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                        />
                                      ) : (
                                        <Package size={18} />
                                      )}
                                    </div>
                                    <div style={{ flex: 1 }}>
                                      <b>{item.description}</b>
                                      <div className="sales-dord-muted" style={{ fontSize: 13 }}>
                                        Fabric: {item.specifications?.fabric || "—"} · GSM:{" "}
                                        {item.specifications?.gsm || "—"} · Color:{" "}
                                        {item.specifications?.color || "—"}
                                      </div>
                                    </div>
                                    <div style={{ textAlign: "right" }}>
                                      <b>{item.quantity} pcs</b>
                                      <div className="sales-dord-muted" style={{ fontSize: 13 }}>
                                        {rupee(item.lineTotal)}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}

                        {projectTab === "orders" && (
                          <div className="sales-dord-table-wrap">
                            {(projectDetail.orders || []).length === 0 ? (
                              <p className="sales-dord-muted">No orders linked to this project.</p>
                            ) : (
                              <table className="sales-dord-table">
                                <thead>
                                  <tr>
                                    <th>Order #</th>
                                    <th>Title</th>
                                    <th>Qty</th>
                                    <th>Value</th>
                                    <th>Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(projectDetail.orders || []).map((ord) => (
                                    <tr key={ord.id} onClick={() => openOrderDetails(ord.id)}>
                                      <td>
                                        <b>{ord.orderNumber}</b>
                                      </td>
                                      <td>{ord.title}</td>
                                      <td>{ord.quantity} pcs</td>
                                      <td>{rupee(ord.amount)}</td>
                                      <td>
                                        <StatusPill status={ord.status} />
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}

                        {projectTab === "activity" && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            <h2 className="sales-dord-h2">Activity history</h2>
                            {(projectDetail.activities || []).length === 0 ? (
                              <p className="sales-dord-muted">No activity recorded yet.</p>
                            ) : (
                              projectDetail.activities.map((act) => (
                                <div
                                  key={act.id}
                                  style={{
                                    borderRadius: 10,
                                    background: "#f8faf9",
                                    padding: "10px 12px",
                                    fontSize: 13.5,
                                  }}
                                >
                                  <b>{act.after?.stageLabel || act.entityType}</b> · {act.action}
                                  {act.after?.status ? ` (${act.after.status})` : ""}
                                  <div className="sales-dord-muted" style={{ fontSize: 12 }}>
                                    {act.actor?.fullName || "System"} · {prettyDate(act.createdAt)}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}

                        {projectTab === "documents" && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            <h2 className="sales-dord-h2">Project documents & images</h2>
                            {projectDetail.receiptName && (
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  padding: 10,
                                  border: "1px solid #edf0ee",
                                  borderRadius: 10,
                                }}
                              >
                                <span>
                                  <FileText size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                                  {projectDetail.receiptName}
                                </span>
                                <span className="sales-dord-muted">Receipt</span>
                              </div>
                            )}
                            {items.flatMap((it) => it.specifications?.images || []).length === 0 &&
                            !projectDetail.receiptName ? (
                              <p className="sales-dord-muted">No documents or product images uploaded.</p>
                            ) : (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                                {items
                                  .flatMap((it) => it.specifications?.images || [])
                                  .map((img, i) => {
                                    const url = thumbMap[img.storagePath];
                                    return (
                                      <div
                                        key={`${img.storagePath}-${i}`}
                                        style={{
                                          width: 110,
                                          border: "1px solid #e2e7e4",
                                          borderRadius: 10,
                                          padding: 6,
                                          textAlign: "center",
                                        }}
                                      >
                                        {url ? (
                                          <img
                                            src={url}
                                            alt={img.fileName}
                                            style={{ width: "100%", height: 76, objectFit: "cover", borderRadius: 6 }}
                                          />
                                        ) : (
                                          <div style={{ height: 76, display: "grid", placeItems: "center" }}>
                                            <Package size={18} />
                                          </div>
                                        )}
                                        <div
                                          className="sales-dord-muted"
                                          style={{
                                            fontSize: 11.5,
                                            marginTop: 4,
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                          }}
                                        >
                                          {img.fileName}
                                        </div>
                                      </div>
                                    );
                                  })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="sales-dord-card sales-dord-side-col">
                        <h2 className="sales-dord-h2">Project summary</h2>
                        <dl className="sales-dord-dl">
                          <dt>Category</dt>
                          <dd>{projectDetail.category || projectDetail.productType || "—"}</dd>
                          <dt>Fabric</dt>
                          <dd>{firstItem.specifications?.fabric || "—"}</dd>
                          <dt>GSM</dt>
                          <dd>{firstItem.specifications?.gsm || "—"}</dd>
                          <dt>Colours</dt>
                          <dd>{colors.length ? colors.join(", ") : "—"}</dd>
                          <dt>Sizes</dt>
                          <dd>{sizes.length ? sizes.join(", ") : "—"}</dd>
                        </dl>
                      </div>
                    </div>
                  </>
                );
              })()
            )}
          </>
        )}

        {/* DESKTOP SCREEN 4: ORDER DETAILS */}
        {screen === "order" && (
          <>
            <div className="sales-dord-crumb">
              <button type="button" onClick={() => setScreen("directory")}>
                Orders
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() =>
                  orderDetail?.client?.id
                    ? openClientOverview(orderDetail.client.id)
                    : setScreen("client")
                }
              >
                Client overview
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() =>
                  orderDetail?.project?.id
                    ? openProjectDetails(orderDetail.project.id)
                    : setScreen("project")
                }
              >
                Project details
              </button>
              <span>/</span>
              <span>Order details</span>
            </div>

            {!orderDetail ? (
              <div className="sales-dord-card">Loading order details...</div>
            ) : (
              (() => {
                const orderAmt = Number(orderDetail.paymentSummary?.orderAmount || orderDetail.amount || 0);
                const totalPaid = Number(orderDetail.paymentSummary?.totalPaid || 0);
                const pendingAmt = Number(orderDetail.paymentSummary?.pendingAmount || 0);
                const paidPct = orderAmt > 0 ? Math.min(100, Math.round((totalPaid / orderAmt) * 100)) : 0;

                return (
                  <>
                    <div className="sales-dord-row">
                      <div>
                        <h1 className="sales-dord-h1">
                          {orderDetail.orderNumber} <StatusPill status={orderDetail.status} />
                        </h1>
                        <p className="sales-dord-muted" style={{ margin: "4px 0 0" }}>
                          {orderDetail.project?.name || orderDetail.title} (
                          {orderDetail.project?.projectCode || "—"}) · {orderDetail.client?.name || "—"}
                        </p>
                      </div>
                      <div className="sales-dord-row">
                        <div className="sales-dord-menu-wrap">
                          <button
                            type="button"
                            onClick={() => setOrderMoreOpen((v) => !v)}
                            className="sales-dord-btn"
                          >
                            ⋯ More
                          </button>
                          {orderMoreOpen && (
                            <div className="sales-dord-menu-pop">
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderMoreOpen(false);
                                  setOrderTab("payment");
                                }}
                              >
                                Record payment
                              </button>
                              {orderDetail.project?.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOrderMoreOpen(false);
                                    openProjectDetails(orderDetail.project.id);
                                  }}
                                >
                                  View project
                                </button>
                              )}
                              {orderDetail.client?.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOrderMoreOpen(false);
                                    openClientOverview(orderDetail.client.id);
                                  }}
                                >
                                  View client
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={openEditOrderModal}
                          className="sales-dord-btn is-primary"
                        >
                          <Pencil size={15} /> Edit order
                        </button>
                      </div>
                    </div>

                    <div className="sales-dord-card sales-dord-stats">
                      <div>
                        <span className="sales-dord-muted">Order date</span>
                        <strong>{prettyDate(orderDetail.createdAt)}</strong>
                      </div>
                      <div>
                        <span className="sales-dord-muted">Expected delivery</span>
                        <strong>{prettyDate(orderDetail.expectedDelivery)}</strong>
                      </div>
                      <div>
                        <span className="sales-dord-muted">Quantity</span>
                        <strong>{orderDetail.quantity} pcs</strong>
                      </div>
                      <div>
                        <span className="sales-dord-muted">Order value</span>
                        <strong>{rupee(orderDetail.amount)}</strong>
                      </div>
                    </div>

                    <div className="sales-dord-tabs">
                      <button
                        type="button"
                        className={orderTab === "overview" ? "is-on" : ""}
                        onClick={() => setOrderTab("overview")}
                      >
                        Overview
                      </button>
                      <button
                        type="button"
                        className={orderTab === "items" ? "is-on" : ""}
                        onClick={() => setOrderTab("items")}
                      >
                        Items
                      </button>
                      <button
                        type="button"
                        className={orderTab === "payment" ? "is-on" : ""}
                        onClick={() => setOrderTab("payment")}
                      >
                        Payment
                      </button>
                      <button
                        type="button"
                        className={orderTab === "timeline" ? "is-on" : ""}
                        onClick={() => setOrderTab("timeline")}
                      >
                        Timeline
                      </button>
                    </div>

                    <div className="sales-dord-split">
                      <div className="sales-dord-card sales-dord-main-col">
                        {orderTab === "overview" && (
                          <>
                            <h2 className="sales-dord-h2">Order notes</h2>
                            <p style={{ margin: "10px 0 0", color: "#17211d" }}>
                              {orderDetail.notes || "No order notes recorded yet."}
                            </p>
                            {orderDetail.deliveryAddress && (
                              <p className="sales-dord-muted" style={{ margin: "14px 0 0" }}>
                                <b>Delivery address:</b> {orderDetail.deliveryAddress}
                              </p>
                            )}
                          </>
                        )}

                        {orderTab === "items" && (
                          <div className="sales-dord-table-wrap">
                            {(orderDetail.items || []).length === 0 ? (
                              <p className="sales-dord-muted">No order items recorded.</p>
                            ) : (
                              <table className="sales-dord-table">
                                <thead>
                                  <tr>
                                    <th>Product</th>
                                    <th>Specs</th>
                                    <th>Qty</th>
                                    <th>Unit price</th>
                                    <th style={{ textAlign: "right" }}>Line total</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(orderDetail.items || []).map((item) => (
                                    <tr key={item.id} style={{ cursor: "default" }}>
                                      <td>
                                        <b>{item.description}</b>
                                      </td>
                                      <td className="sales-dord-muted">
                                        {[
                                          item.specifications?.fabric,
                                          item.specifications?.gsm ? `${item.specifications.gsm} GSM` : "",
                                          item.specifications?.color,
                                        ]
                                          .filter(Boolean)
                                          .join(" · ") || "—"}
                                      </td>
                                      <td>
                                        {item.quantity} {item.unit}
                                      </td>
                                      <td>{rupee(item.unitPrice)}</td>
                                      <td style={{ textAlign: "right" }}>
                                        <b>{rupee(item.lineTotal)}</b>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}

                        {orderTab === "payment" && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                            <h2 className="sales-dord-h2">Record payment</h2>
                            <form
                              onSubmit={handleRecordPayment}
                              style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}
                            >
                              <input
                                type="number"
                                min={1}
                                required
                                placeholder="Amount ₹"
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                                className="sales-dord-input"
                                style={{ width: 150, paddingLeft: 14 }}
                              />
                              <select
                                value={payMethod}
                                onChange={(e) => setPayMethod(e.target.value)}
                                className="sales-dord-select"
                              >
                                <option value="Bank Transfer">Bank Transfer</option>
                                <option value="UPI">UPI</option>
                                <option value="Cash">Cash</option>
                                <option value="Cheque">Cheque</option>
                              </select>
                              <input
                                placeholder="Reference (optional)"
                                value={payRef}
                                onChange={(e) => setPayRef(e.target.value)}
                                className="sales-dord-input"
                                style={{ width: 180, paddingLeft: 14 }}
                              />
                              <button type="submit" disabled={savingPay} className="sales-dord-btn is-primary">
                                {savingPay ? "Saving..." : "+ Record payment"}
                              </button>
                            </form>

                            <div className="sales-dord-table-wrap">
                              {(orderDetail.payments || []).length === 0 ? (
                                <p className="sales-dord-muted">No payments recorded yet.</p>
                              ) : (
                                <table className="sales-dord-table">
                                  <thead>
                                    <tr>
                                      <th>Date</th>
                                      <th>Method</th>
                                      <th>Reference</th>
                                      <th style={{ textAlign: "right" }}>Amount</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(orderDetail.payments || []).map((p) => (
                                      <tr key={p.id} style={{ cursor: "default" }}>
                                        <td>{prettyDate(p.paidAt || p.createdAt)}</td>
                                        <td>{p.method || "—"}</td>
                                        <td>{p.referenceNumber || "—"}</td>
                                        <td style={{ textAlign: "right" }}>
                                          <b>{rupee(p.amount)}</b>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </div>
                        )}

                        {orderTab === "timeline" && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            <h2 className="sales-dord-h2">Order timeline</h2>
                            {(orderDetail.timeline || []).length === 0 ? (
                              <p className="sales-dord-muted">No timeline events yet.</p>
                            ) : (
                              orderDetail.timeline.map((ev) => (
                                <div
                                  key={ev.id}
                                  style={{
                                    borderRadius: 10,
                                    background: "#f8faf9",
                                    padding: "10px 12px",
                                    fontSize: 13.5,
                                  }}
                                >
                                  <b>{ev.action}</b> ({ev.entityType}) · {ev.actor?.fullName || "System"}
                                  <div className="sales-dord-muted" style={{ fontSize: 12 }}>
                                    {prettyDate(ev.createdAt)}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      <div className="sales-dord-card sales-dord-side-col">
                        <h2 className="sales-dord-h2">Payment</h2>
                        <dl className="sales-dord-dl">
                          <dt>Paid ({paidPct}%)</dt>
                          <dd>{rupee(totalPaid)}</dd>
                          <dt>Balance</dt>
                          <dd>{rupee(pendingAmt)}</dd>
                          <dt>Order value</dt>
                          <dd>{rupee(orderAmt)}</dd>
                        </dl>
                        <div
                          style={{
                            height: 8,
                            background: "#e2e7e4",
                            borderRadius: 4,
                            marginTop: 16,
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              width: `${paidPct}%`,
                              height: 8,
                              background: "#075e59",
                              borderRadius: 4,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()
            )}
          </>
        )}
      </div>

      {/* MOBILE ORDERS MODULE (Preserved) */}
      <div className="sales-ord-mobile">
      {/* SCREEN 1: ORDERS DIRECTORY */}
      {screen === "directory" && (
        <>
          <section className="sales-hero-sub">
            {TextileArt && <TextileArt />}
            <div style={{ position: "relative" }}>
              <span className="sales-sub-pill">
                <i className="sales-sub-pill-dot" /> SALES TEAM
              </span>
              <h1 className="sales-sub-title">Orders</h1>
            </div>
          </section>

          <div className="sales-ord-kpi-grid">
            <button
              type="button"
              onClick={() => setStatusFilter("All")}
              className="sales-ord-kpi-card sales-tap"
              style={{ background: "#e5f5ee" }}
            >
              <strong>{directory.stats.totalClients}</strong>
              <span>Clients</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("All")}
              className="sales-ord-kpi-card sales-tap"
              style={{ background: "#eaf4f0" }}
            >
              <strong>{directory.stats.totalProjects}</strong>
              <span>Projects</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("Pending")}
              className="sales-ord-kpi-card sales-tap"
              style={{ background: "#f3f4f2" }}
            >
              <strong>{directory.stats.pendingProjects ?? 0}</strong>
              <span>Pending</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("Completed")}
              className="sales-ord-kpi-card sales-tap"
              style={{ background: "#e7f7ea" }}
            >
              <strong>{directory.stats.completedProjects}</strong>
              <span>Completed</span>
            </button>
          </div>

          <section className="sales-ord-card">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>Order Directory</h2>
              <button
                type="button"
                aria-label="Filter order directory"
                onClick={() => setFilterOpen((v) => !v)}
                className="sales-filter-btn sales-tap"
                style={{ minHeight: 38, minWidth: 38 }}
              >
                <Filter size={16} />
              </button>
            </div>

            {filterOpen && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                {["All", "Pending", "In Progress", "Completed"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    style={{
                      borderRadius: 999,
                      border: "1px solid #dce8e3",
                      background: statusFilter === st ? "#07594f" : "#ffffff",
                      color: statusFilter === st ? "#ffffff" : "#152e2a",
                      padding: "5px 12px",
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}

            <label className="sales-search-label" style={{ marginTop: 10 }}>
              <Search size={17} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search client, project or order ID..."
                className="sales-search-input"
              />
            </label>

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              {loading ? (
                <p style={{ margin: 0, padding: 12, fontSize: 14, color: "#516862" }}>Loading orders directory...</p>
              ) : filteredClients.length === 0 ? (
                <p style={{ margin: 0, padding: 12, fontSize: 14, color: "#516862" }}>No matching clients found.</p>
              ) : (
                filteredClients.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openClientOverview(c.id)}
                    className="sales-ord-list-item sales-tap"
                  >
                    <span className="sales-ord-avatar">{getInitials(c.name)}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#152e2a" }}>{c.name}</p>
                      <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#516862" }}>{c.clientCode}</p>
                      <p style={{ margin: "2px 0 0", fontSize: 12.5, fontWeight: 600, color: "#415b54" }}>
                        {c.projectsCount} {c.projectsCount === 1 ? "Project" : "Projects"} • {rupee(c.totalValue)}
                      </p>
                    </div>
                    <StatusPill status={c.workflowStatus} />
                    <ChevronRight size={17} color="#516862" />
                  </button>
                ))
              )}
            </div>
          </section>
        </>
      )}

      {/* SCREEN 2: CLIENT OVERVIEW */}
      {screen === "client" && (
        <>
          <div className="sales-ord-topbar">
            <button
              type="button"
              onClick={() => setScreen("directory")}
              aria-label="Back to orders directory"
              className="sales-acp-back sales-tap"
            >
              <ArrowLeft size={20} />
            </button>
            <h1>Client Overview</h1>
          </div>

          {!clientDetail ? (
            <div className="sales-ord-card">Loading client overview...</div>
          ) : (
            <>
              <section className="sales-ord-card">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className="sales-ord-avatar" style={{ borderRadius: 999, width: 48, height: 48 }}>
                      {getInitials(clientDetail.name)}
                    </span>
                    <div>
                      <p style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{clientDetail.name}</p>
                      <p style={{ margin: "2px 0 0", fontSize: 13, color: "#516862" }}>
                        {directory.clients.find((c) => c.id === clientDetail.id)?.clientCode || "CL-001"}
                      </p>
                    </div>
                  </div>
                  {clientDetail.phone && (
                    <a
                      href={`tel:${clientDetail.phone}`}
                      aria-label="Call client"
                      style={{
                        display: "grid",
                        width: 40,
                        height: 40,
                        placeItems: "center",
                        borderRadius: 11,
                        background: "#07594f",
                        color: "#ffffff",
                      }}
                    >
                      <Phone size={18} />
                    </a>
                  )}
                </div>

                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 5, fontSize: 13.5, color: "#415b54" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Phone size={15} /> {clientDetail.phone || "No phone"}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Mail size={15} /> {clientDetail.email || "No email"}
                  </span>
                </div>

                <div
                  style={{
                    marginTop: 12,
                    paddingTop: 12,
                    borderTop: "1px solid #eef4f1",
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 10,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <span style={{ color: "#516862", display: "block" }}>Client Since</span>
                    <strong>{prettyDate(clientDetail.createdAt)}</strong>
                  </div>
                  <div>
                    <span style={{ color: "#516862", display: "block" }}>Total Value</span>
                    <strong>{rupee(clientDetail.paymentSummary?.totalValue || 0)}</strong>
                  </div>
                </div>
              </section>

              {(() => {
                const st = computeClientStatsFromDetail(clientDetail);
                return (
                  <div className="sales-ord-kpi-grid">
                    <div className="sales-ord-kpi-card" style={{ background: "#ffffff" }}>
                      <strong>{st.total}</strong>
                      <span>Projects</span>
                    </div>
                    <div className="sales-ord-kpi-card" style={{ background: "#f4f7f6" }}>
                      <strong>{st.pending}</strong>
                      <span>Pending</span>
                    </div>
                    <div className="sales-ord-kpi-card" style={{ background: "#fdf1dd" }}>
                      <strong>{st.inProgress}</strong>
                      <span>In Progress</span>
                    </div>
                    <div className="sales-ord-kpi-card" style={{ background: "#e7f7ea" }}>
                      <strong>{st.completed}</strong>
                      <span>Completed</span>
                    </div>
                  </div>
                );
              })()}

              <section className="sales-ord-card" style={{ paddingTop: 6 }}>
                <div className="sales-ord-tabs">
                  <button
                    type="button"
                    onClick={() => setClientTab("projects")}
                    className={`sales-ord-tab ${clientTab === "projects" ? "is-active" : ""}`}
                  >
                    Projects
                  </button>
                  <button
                    type="button"
                    onClick={() => setClientTab("orders")}
                    className={`sales-ord-tab ${clientTab === "orders" ? "is-active" : ""}`}
                  >
                    Orders
                  </button>
                </div>

                {clientTab === "projects" ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                    {(clientDetail.projects || []).length === 0 ? (
                      <p style={{ margin: 0, padding: 12, fontSize: 14, color: "#516862", textAlign: "center" }}>
                        No projects added for this client yet.
                      </p>
                    ) : (
                      clientDetail.projects.map((p) => {
                        const thumb = getProjectThumb(p);
                        const qty = getProjectTotalQty(p);
                        const val = getProjectValue(p);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => openProjectDetails(p.id)}
                            className="sales-ord-list-item sales-tap"
                          >
                            <div className="sales-ord-thumb">
                              {thumb ? <img src={thumb} alt={p.name} /> : <Package size={22} />}
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <p style={{ margin: 0, fontSize: 11.5, fontWeight: 400, color: "#68736f" }}>
                                {p.projectCode}
                              </p>
                              <p style={{ margin: "1px 0 0", fontSize: 14.5, fontWeight: 700, color: "#152e2a" }}>
                                {p.name}
                              </p>
                              <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#516862" }}>
                                Qty: {qty} pcs
                              </p>
                            </div>
                            <StatusPill status={p.status === "COMPLETED" ? "Completed" : "In Progress"} />
                            <ChevronRight size={17} color="#516862" />
                          </button>
                        );
                      })
                    )}

                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                    {(clientDetail.projects || []).flatMap((p) =>
                      (p.orders || []).map((o) => ({ ...o, projectCode: p.projectCode, projectName: p.name }))
                    ).length === 0 ? (
                      <p style={{ margin: 0, padding: 12, fontSize: 14, color: "#516862", textAlign: "center" }}>
                        No orders found for this client.
                      </p>
                    ) : (
                      (clientDetail.projects || [])
                        .flatMap((p) =>
                          (p.orders || []).map((o) => ({ ...o, projectCode: p.projectCode, projectName: p.name }))
                        )
                        .map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => openOrderDetails(o.id)}
                            className="sales-ord-list-item sales-tap"
                          >
                            <span className="sales-ord-avatar">
                              <FileText size={18} />
                            </span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>{o.orderNumber}</p>
                              <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#516862" }}>
                                {o.projectCode} – {o.projectName} · {o.quantity} pcs · {rupee(o.amount)}
                              </p>
                            </div>
                            <StatusPill status={o.status} />
                            <ChevronRight size={17} color="#516862" />
                          </button>
                        ))
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      {/* SCREEN 3: PROJECT DETAILS */}
      {screen === "project" && (
        <>
          <div className="sales-ord-topbar">
            <button
              type="button"
              onClick={() => {
                if (selectedClientId) openClientOverview(selectedClientId);
                else setScreen("directory");
              }}
              aria-label="Back to client overview"
              className="sales-acp-back sales-tap"
            >
              <ArrowLeft size={20} />
            </button>
            <h1>Project Details</h1>
          </div>

          {!projectDetail ? (
            <div className="sales-ord-card">Loading project details...</div>
          ) : (
            <>
              <section className="sales-ord-card">
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div className="sales-ord-thumb" style={{ width: 64, height: 64 }}>
                    {getProjectThumb(projectDetail) ? (
                      <img src={getProjectThumb(projectDetail)} alt={projectDetail.name} />
                    ) : (
                      <Package size={24} />
                    )}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                        {projectDetail.projectCode} – {projectDetail.name}
                      </p>
                      <MoreVertical size={17} color="#516862" />
                    </div>
                    <p style={{ margin: "2px 0 0", fontSize: 13, color: "#516862" }}>
                      Client: {projectDetail.client?.name}
                    </p>
                    <p style={{ margin: "2px 0 6", fontSize: 13, fontWeight: 600, color: "#152e2a" }}>
                      Qty: {getProjectTotalQty(projectDetail)} pcs | Value: {rupee(getProjectValue(projectDetail))}
                    </p>
                    <StatusPill status={projectDetail.workflowStatus} />
                  </div>
                </div>

                <div className="sales-ord-tabs" style={{ marginTop: 12 }}>
                  {[
                    { key: "progress", label: "Progress" },
                    { key: "details", label: "Details" },
                    { key: "orders", label: "Orders" },
                    { key: "activity", label: "Activity" },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setProjectTab(t.key)}
                      className={`sales-ord-tab ${projectTab === t.key ? "is-active" : ""}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {projectTab === "progress" && (
                  <div style={{ marginTop: 12 }}>
                    <div className="sales-ord-stage-list">
                      {(projectDetail.stages || []).map((st) => {
                        const rowCls =
                          st.status === "COMPLETED"
                            ? "is-completed"
                            : st.status === "IN_PROGRESS"
                            ? "is-progress"
                            : "is-pending";
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setEditingStage(st);
                              setStageStatus(st.status);
                              setStageProgress(st.progressPercent || 50);
                              setStageNotes(st.notes || "");
                            }}
                            className={`sales-ord-stage-row ${rowCls}`}
                          >
                            <span
                              className="sales-ord-stage-dot"
                              style={{
                                background:
                                  st.status === "COMPLETED"
                                    ? "#07594f"
                                    : st.status === "IN_PROGRESS"
                                    ? "#fdf1dd"
                                    : "#ffffff",
                                border:
                                  st.status === "IN_PROGRESS"
                                    ? "2px solid #d89b32"
                                    : st.status === "PENDING"
                                    ? "2px solid #cddad5"
                                    : "none",
                                color: "#ffffff",
                              }}
                            >
                              {st.status === "COMPLETED" ? (
                                <Check size={15} strokeWidth={2.5} />
                              ) : st.status === "IN_PROGRESS" ? (
                                <i style={{ width: 9, height: 9, borderRadius: 999, background: "#d89b32" }} />
                              ) : null}
                            </span>

                            <div style={{ minWidth: 0, flex: 1 }}>
                              <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#152e2a" }}>
                                {st.stageLabel}
                              </p>
                              <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#516862" }}>
                                {st.status === "COMPLETED"
                                  ? `Completed${st.completedAt ? ` on ${prettyDate(st.completedAt)}` : ""}`
                                  : st.status === "IN_PROGRESS"
                                  ? `In Progress • ${st.progressPercent || 0}% Complete`
                                  : "Pending"}
                              </p>
                            </div>

                            <ChevronRight size={17} color="#516862" />
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid #eef4f1" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, fontWeight: 700, marginBottom: 6 }}>
                        <span>Project Progress</span>
                        <span>{projectDetail.progressPercent ?? 0}%</span>
                      </div>
                      <div className="sales-ord-progress-track">
                        <div
                          className="sales-ord-progress-fill"
                          style={{ width: `${projectDetail.progressPercent ?? 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {projectTab === "details" && (
                  <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5 }}>
                    <div className="sales-ord-kv-row">
                      <span style={{ color: "#516862" }}>Category / Type</span>
                      <strong>{[projectDetail.productType, projectDetail.category].filter(Boolean).join(" • ") || "—"}</strong>
                    </div>
                    <div className="sales-ord-kv-row">
                      <span style={{ color: "#516862" }}>GST</span>
                      <strong>{projectDetail.gstPercent ?? 18}%</strong>
                    </div>
                    <div className="sales-ord-kv-row">
                      <span style={{ color: "#516862" }}>Expected Delivery</span>
                      <strong>{prettyDate(projectDetail.deliveryDate)}</strong>
                    </div>
                    <div className="sales-ord-kv-row">
                      <span style={{ color: "#516862" }}>Delivery Address</span>
                      <strong style={{ textAlign: "right" }}>{projectDetail.deliveryAddress || "—"}</strong>
                    </div>
                    {(projectDetail.orders?.[0]?.items || []).map((it, idx) => (
                      <div key={it.id || idx} style={{ borderRadius: 12, background: "#f4f8f6", padding: 10 }}>
                        <strong>{it.description}</strong> · {it.quantity} pcs × {rupee(it.unitPrice)}
                        <div style={{ fontSize: 12.5, color: "#516862", marginTop: 3 }}>
                          {[it.specifications?.fabric, it.specifications?.gsm ? `${it.specifications.gsm} GSM` : "", it.specifications?.color]
                            .filter(Boolean)
                            .join(" · ") || "Standard specification"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {projectTab === "orders" && (
                  <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                    {(projectDetail.orders || []).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => openOrderDetails(o.id)}
                        className="sales-ord-list-item sales-tap"
                      >
                        <span className="sales-ord-avatar">
                          <FileText size={18} />
                        </span>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>{o.orderNumber}</p>
                          <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#516862" }}>
                            {o.quantity} pcs · {rupee(o.amount)}
                          </p>
                        </div>
                        <StatusPill status={o.status} />
                        <ChevronRight size={17} color="#516862" />
                      </button>
                    ))}
                  </div>
                )}

                {projectTab === "activity" && (
                  <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                    {(projectDetail.activities || []).length === 0 ? (
                      <p style={{ margin: 0, fontSize: 13.5, color: "#516862" }}>No activity recorded yet.</p>
                    ) : (
                      projectDetail.activities.map((act) => (
                        <div key={act.id} style={{ borderRadius: 10, background: "#f4f8f6", padding: "8px 12px", fontSize: 13 }}>
                          <strong>{act.action}</strong> by {act.actor?.fullName || "User"}
                          <div style={{ fontSize: 12, color: "#516862", marginTop: 2 }}>
                            {prettyDate(act.createdAt)}
                            {act.after?.stageLabel ? ` · ${act.after.stageLabel} (${act.after.status})` : ""}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      {/* SCREEN 4: ORDER DETAILS */}
      {screen === "order" && (
        <>
          <div className="sales-ord-topbar">
            <button
              type="button"
              onClick={() => {
                if (selectedProjectId) openProjectDetails(selectedProjectId);
                else if (selectedClientId) openClientOverview(selectedClientId);
                else setScreen("directory");
              }}
              aria-label="Back"
              className="sales-acp-back sales-tap"
            >
              <ArrowLeft size={20} />
            </button>
            <h1>Order Details</h1>
          </div>

          {!orderDetail ? (
            <div className="sales-ord-card">Loading order details...</div>
          ) : (
            <section className="sales-ord-card">
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className="sales-ord-avatar">
                  <Calendar size={20} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <p style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{orderDetail.orderNumber}</p>
                    <StatusPill status={orderDetail.status} />
                  </div>
                  <p style={{ margin: "2px 0 0", fontSize: 13, color: "#516862" }}>
                    Project: {orderDetail.project?.projectCode || "—"} ({orderDetail.project?.name || orderDetail.title})
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: 13, color: "#516862" }}>
                    Client: {orderDetail.client?.name || "—"}
                  </p>
                </div>
              </div>

              <div className="sales-ord-tabs" style={{ marginTop: 12 }}>
                {[
                  { key: "overview", label: "Overview" },
                  { key: "items", label: "Items" },
                  { key: "payment", label: "Payment" },
                  { key: "timeline", label: "Timeline" },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setOrderTab(t.key)}
                    className={`sales-ord-tab ${orderTab === t.key ? "is-active" : ""}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {orderTab === "overview" && (
                <div style={{ marginTop: 10 }}>
                  <div className="sales-ord-kv-row">
                    <span style={{ display: "flex", alignItems: "center", gap: 8, color: "#516862" }}>
                      <Calendar size={16} /> Order Date
                    </span>
                    <strong>{prettyDate(orderDetail.createdAt)}</strong>
                  </div>
                  <div className="sales-ord-kv-row">
                    <span style={{ display: "flex", alignItems: "center", gap: 8, color: "#516862" }}>
                      <Calendar size={16} /> Delivery (Expected)
                    </span>
                    <strong>{prettyDate(orderDetail.expectedDelivery)}</strong>
                  </div>
                  <div className="sales-ord-kv-row">
                    <span style={{ display: "flex", alignItems: "center", gap: 8, color: "#516862" }}>
                      <Package size={16} /> Total Quantity
                    </span>
                    <strong>{orderDetail.quantity} pcs</strong>
                  </div>
                  <div className="sales-ord-kv-row">
                    <span style={{ display: "flex", alignItems: "center", gap: 8, color: "#516862" }}>
                      <strong style={{ fontSize: 15 }}>₹</strong> Order Value
                    </span>
                    <strong>{rupee(orderDetail.amount)}</strong>
                  </div>
                  <div className="sales-ord-kv-row">
                    <span style={{ display: "flex", alignItems: "center", gap: 8, color: "#516862" }}>
                      <ShieldCheck size={16} /> Payment Status
                    </span>
                    <span className="sales-ord-pill is-completed">
                      {orderDetail.paymentSummary?.paidPercent ?? 0}% Paid ({rupee(orderDetail.paymentSummary?.totalPaid ?? 0)})
                    </span>
                  </div>

                  <div style={{ marginTop: 12, borderRadius: 12, background: "#f4f8f6", padding: 12 }}>
                    <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                      <FileText size={15} color="#07594f" /> Order Notes
                    </p>
                    <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "#415b54", lineHeight: 1.45 }}>
                      {orderDetail.notes || "No order notes added yet."}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setOrderForm({
                        title: orderDetail.title || "",
                        expectedDelivery: orderDetail.expectedDelivery ? String(orderDetail.expectedDelivery).slice(0, 10) : "",
                        quantity: orderDetail.quantity || 1,
                        amount: Number(orderDetail.amount || 0),
                        status: orderDetail.status || "ACTIVE",
                        deliveryAddress: orderDetail.deliveryAddress || "",
                        notes: orderDetail.notes || "",
                      });
                      setEditOrderOpen(true);
                    }}
                    className="sales-acp-btn-outline sales-tap"
                    style={{ width: "100%", marginTop: 12, minHeight: 44 }}
                  >
                    <Pencil size={15} /> Edit Order
                  </button>
                </div>
              )}

              {orderTab === "items" && (
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                  {(orderDetail.items || []).map((item) => (
                    <div key={item.id} style={{ borderRadius: 12, border: "1px solid #dce8e3", padding: 12, fontSize: 13.5 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                        <span>{item.description}</span>
                        <span>{rupee(item.lineTotal)}</span>
                      </div>
                      <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "#516862" }}>
                        Qty: {item.quantity} {item.unit} × {rupee(item.unitPrice)}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {orderTab === "payment" && (
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, fontSize: 13 }}>
                    <div style={{ borderRadius: 10, background: "#e5f6f0", padding: 10 }}>
                      <div style={{ color: "#516862" }}>Order Value</div>
                      <strong>{rupee(orderDetail.paymentSummary?.orderAmount || 0)}</strong>
                    </div>
                    <div style={{ borderRadius: 10, background: "#e7f7ea", padding: 10 }}>
                      <div style={{ color: "#516862" }}>Paid</div>
                      <strong style={{ color: "#0b6e4f" }}>{rupee(orderDetail.paymentSummary?.totalPaid || 0)}</strong>
                    </div>
                    <div style={{ borderRadius: 10, background: "#fdf1dd", padding: 10 }}>
                      <div style={{ color: "#516862" }}>Pending</div>
                      <strong style={{ color: "#9b5c14" }}>{rupee(orderDetail.paymentSummary?.pendingAmount || 0)}</strong>
                    </div>
                  </div>

                  <form onSubmit={handleRecordPayment} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8 }}>
                    <input
                      type="number"
                      min={1}
                      required
                      placeholder="Amount ₹"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="sales-field"
                    />
                    <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="sales-field">
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                    <button type="submit" disabled={savingPay} className="sales-primary sales-tap">
                      {savingPay ? "..." : "+ Pay"}
                    </button>
                  </form>

                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {(orderDetail.payments || []).map((p) => (
                      <div key={p.id} style={{ borderRadius: 10, background: "#f4f8f6", padding: "8px 12px", fontSize: 13, display: "flex", justifyContent: "space-between" }}>
                        <span>
                          <strong>{rupee(p.amount)}</strong> · {p.method}
                        </span>
                        <span style={{ color: "#516862" }}>{prettyDate(p.paidAt || p.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {orderTab === "timeline" && (
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                  {(orderDetail.timeline || []).length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13.5, color: "#516862" }}>No timeline events yet.</p>
                  ) : (
                    orderDetail.timeline.map((ev) => (
                      <div key={ev.id} style={{ borderRadius: 10, background: "#f4f8f6", padding: "8px 12px", fontSize: 13 }}>
                        <strong>{ev.action}</strong> ({ev.entityType}) · {ev.actor?.fullName || "System"}
                        <div style={{ fontSize: 12, color: "#516862", marginTop: 2 }}>{prettyDate(ev.createdAt)}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}
      </div>

      {/* Stage Update Modal */}
      {editingStage && (
        <div
          role="dialog"
          aria-modal="true"
          className="sales-dt-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setEditingStage(null)}
        >
          <form onSubmit={handleSaveStage} className="sales-dt-modal-panel" style={{ maxWidth: 420 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Update Stage: {editingStage.stageLabel}</h3>
              <button type="button" onClick={() => setEditingStage(null)} className="sales-round">
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label className="sales-acp-field-label">
                Stage Status
                <select
                  value={stageStatus}
                  onChange={(e) => setStageStatus(e.target.value)}
                  className="sales-field"
                  style={{ marginTop: 4 }}
                >
                  <option value="PENDING">Pending</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </label>

              {stageStatus === "IN_PROGRESS" && (
                <label className="sales-acp-field-label">
                  Progress ({stageProgress}%)
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={10}
                    value={stageProgress}
                    onChange={(e) => setStageProgress(Number(e.target.value))}
                    style={{ width: "100%", marginTop: 6, accentColor: "#07594f" }}
                  />
                </label>
              )}

              <label className="sales-acp-field-label">
                Notes (optional)
                <textarea
                  rows={2}
                  value={stageNotes}
                  onChange={(e) => setStageNotes(e.target.value)}
                  className="sales-cp-textarea"
                  style={{ marginTop: 4 }}
                />
              </label>

              <div className="sales-confirm-actions">
                <button type="button" onClick={() => setEditingStage(null)} className="sales-confirm-cancel">
                  Cancel
                </button>
                <button type="submit" disabled={savingStage} className="sales-primary">
                  {savingStage ? "Saving..." : "Save Stage"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit Order Modal */}
      {editOrderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="sales-dt-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setEditOrderOpen(false)}
        >
          <form onSubmit={handleSaveOrderEdit} className="sales-dt-modal-panel" style={{ maxWidth: 460 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Edit Order</h3>
              <button type="button" onClick={() => setEditOrderOpen(false)} className="sales-round">
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label className="sales-acp-field-label">
                Order Title
                <input
                  required
                  value={orderForm.title}
                  onChange={(e) => setOrderForm((f) => ({ ...f, title: e.target.value }))}
                  className="sales-field"
                  style={{ marginTop: 4 }}
                />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label className="sales-acp-field-label">
                  Quantity
                  <input
                    type="number"
                    min={1}
                    required
                    value={orderForm.quantity}
                    onChange={(e) => setOrderForm((f) => ({ ...f, quantity: Number(e.target.value) }))}
                    className="sales-field"
                    style={{ marginTop: 4 }}
                  />
                </label>
                <label className="sales-acp-field-label">
                  Order Value (₹)
                  <input
                    type="number"
                    min={0}
                    value={orderForm.amount}
                    onChange={(e) => setOrderForm((f) => ({ ...f, amount: Number(e.target.value) }))}
                    className="sales-field"
                    style={{ marginTop: 4 }}
                  />
                </label>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label className="sales-acp-field-label">
                  Expected Delivery
                  <input
                    type="date"
                    value={orderForm.expectedDelivery}
                    onChange={(e) => setOrderForm((f) => ({ ...f, expectedDelivery: e.target.value }))}
                    className="sales-field"
                    style={{ marginTop: 4 }}
                  />
                </label>
                <label className="sales-acp-field-label">
                  Status
                  <select
                    value={orderForm.status}
                    onChange={(e) => setOrderForm((f) => ({ ...f, status: e.target.value }))}
                    className="sales-field"
                    style={{ marginTop: 4 }}
                  >
                    <option value="DRAFT">Pending</option>
                    <option value="ACTIVE">Confirmed</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </label>
              </div>
              <label className="sales-acp-field-label">
                Order Notes
                <textarea
                  rows={3}
                  value={orderForm.notes}
                  onChange={(e) => setOrderForm((f) => ({ ...f, notes: e.target.value }))}
                  className="sales-cp-textarea"
                  style={{ marginTop: 4 }}
                />
              </label>
              <div className="sales-confirm-actions">
                <button type="button" onClick={() => setEditOrderOpen(false)} className="sales-confirm-cancel">
                  Cancel
                </button>
                <button type="submit" disabled={savingOrder} className="sales-primary">
                  {savingOrder ? "Saving..." : "Save Order"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
