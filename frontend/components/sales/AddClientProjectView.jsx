"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  CloudUpload,
  CreditCard,
  Eye,
  FileText,
  Layers,
  Mail,
  MapPin,
  MoreVertical,
  Package,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { notify } from "@/lib/toast";
import CreateProjectView from "@/components/sales/CreateProjectView";

function formatInr(n) {
  const amount = Number(n || 0);
  if (!Number.isFinite(amount)) return "₹0";

  const compact = (value) =>
    Number(value.toFixed(2)).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    });

  if (amount >= 10000000) return `₹${compact(amount / 10000000)} Cr`;
  if (amount >= 100000) return `₹${compact(amount / 100000)} L`;

  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function AddClientProjectView({ clientId = null, onCancel, onSaved }) {
  const isEditMode = Boolean(clientId);
  const [loadingClient, setLoadingClient] = useState(Boolean(clientId));
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [alternativePhone, setAlternativePhone] = useState("");
  const [email, setEmail] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");

  const [projects, setProjects] = useState([]);
  const [payments, setPayments] = useState([]);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryReceiptPath, setDeliveryReceiptPath] = useState("");
  const [deliveryReceiptName, setDeliveryReceiptName] = useState("");
  const [deliveryUploading, setDeliveryUploading] = useState(false);
  const [gstPercent, setGstPercent] = useState(18);
  const [paymentReceived, setPaymentReceived] = useState(0);
  const [paymentMode, setPaymentMode] = useState("Bank Transfer");

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [viewingProject, setViewingProject] = useState(null);
  const [openMenuIdx, setOpenMenuIdx] = useState(null);
  const [projectBanner, setProjectBanner] = useState(null);
  const [projName, setProjName] = useState("");
  const [projCode, setProjCode] = useState("");
  const [projStatus, setProjStatus] = useState("ACTIVE");
  const [projProducts, setProjProducts] = useState([{ name: "", quantity: 1, unitPrice: 0 }]);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Bank Transfer");
  const [payRef, setPayRef] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!clientId) {
      setLoadingClient(false);
      return;
    }
    let alive = true;
    setLoadingClient(true);
    setError("");
    apiFetch(`/sales/clients/${clientId}`)
      .then((detail) => {
        if (!alive || !detail) return;
        setName(detail.name || "");
        setPhone(detail.phone || "");
        setAlternativePhone(detail.alternativePhone || "");
        setEmail(detail.email || "");
        setGstNumber(detail.gstNumber || "");
        setShippingAddress(detail.shippingAddress || detail.billingAddress || "");

        const mappedProjects = (detail.projects || []).map((p) => ({
          id: p.id,
          projectCode: p.projectCode,
          name: p.name,
          category: p.category || "",
          productType: p.productType || "",
          gstPercent: Number(p.gstPercent ?? 18),
          paymentReceived: Number(p.paymentReceived ?? 0),
          paymentMode: p.paymentMode || "Bank Transfer",
          deliveryDate: p.deliveryDate ? String(p.deliveryDate).slice(0, 10) : "",
          deliveryAddress: p.deliveryAddress || detail.shippingAddress || "",
          receiptPath: p.receiptPath || "",
          receiptName: p.receiptName || "",
          status: p.status || "ACTIVE",
          subtotal: Number(p.subtotal ?? 0),
          products: (p.orders?.[0]?.items || []).map((item) => ({
            name: item.description || p.name,
            fabric: item.specifications?.fabric || "",
            gsm: item.specifications?.gsm || "",
            color: item.specifications?.color || "Black",
            sizes: item.specifications?.sizes || [],
            remarks: item.specifications?.remarks || "",
            images: item.specifications?.images || [],
            quantity: Number(item.quantity || 1),
            unitPrice: Number(item.unitPrice || 0),
          })),
        }));
        setProjects(mappedProjects);

        const mappedPayments = (detail.payments || []).map((pay) => ({
          id: pay.id,
          amount: Number(pay.amount || 0),
          method: pay.method || "Bank Transfer",
          referenceNumber: pay.referenceNumber || null,
          paidAt: pay.paidAt || pay.createdAt,
        }));
        setPayments(mappedPayments);

        const firstProj = mappedProjects[0];
        if (firstProj) {
          setGstPercent(Number(firstProj.gstPercent ?? 18));
          setDeliveryDate(firstProj.deliveryDate || "");
          setDeliveryReceiptPath(firstProj.receiptPath || "");
          setDeliveryReceiptName(firstProj.receiptName || "");
          setPaymentMode(firstProj.paymentMode || "Bank Transfer");
        }
        setPaymentReceived(0);
      })
      .catch((err) => {
        if (!alive) return;
        const msg = err?.message || "Unable to load client details for editing.";
        setError(msg);
        notify.error(msg);
      })
      .finally(() => {
        if (alive) setLoadingClient(false);
      });
    return () => {
      alive = false;
    };
  }, [clientId]);

  const productsSubtotal = projects.reduce(
    (sum, p) => sum + (p.subtotal !== undefined
      ? Number(p.subtotal || 0)
      : p.products.reduce((s, item) => s + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0)),
    0
  );
  const gstTotal = Math.round(productsSubtotal * Number(gstPercent || 0)) / 100;
  const totalValue = productsSubtotal + gstTotal;
  const totalPaid = Number(paymentReceived || 0) + payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingAmount = Math.max(0, totalValue - totalPaid);

  const openCreateProject = () => {
    setEditingIndex(null);
    setProjectModalOpen(true);
  };

  const openEditProject = (idx) => {
    setEditingIndex(idx);
    setProjectModalOpen(true);
  };

  const saveProjectModal = (e) => {
    e.preventDefault();
    const cleanedName = projName.trim();
    if (!cleanedName) return;
    const validProducts = projProducts
      .map((item) => ({
        name: String(item.name || "").trim(),
        quantity: Math.max(1, parseInt(item.quantity, 10) || 1),
        unitPrice: Math.max(0, Number(item.unitPrice) || 0),
      }))
      .filter((item) => item.name.length > 0);
    if (!validProducts.length) return;

    const entry = {
      projectCode: projCode.trim() || `PRJ-${String(projects.length + 1).padStart(3, "0")}`,
      name: cleanedName,
      status: projStatus,
      products: validProducts,
    };

    if (editingIndex !== null) {
      setProjects((list) => list.map((item, idx) => (idx === editingIndex ? entry : item)));
    } else {
      setProjects((list) => [...list, entry]);
    }
    setProjectModalOpen(false);
  };

  const savePaymentModal = (e) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;
    setPayments((list) => [
      ...list,
      {
        amount: amt,
        method: payMethod.trim() || "Bank Transfer",
        referenceNumber: payRef.trim() || null,
        paidAt: new Date().toISOString(),
      },
    ]);
    setPayAmount("");
    setPayRef("");
    setPaymentModalOpen(false);
  };

  const handleDeliveryReceiptUpload = async (file) => {
    if (!file) return;
    setError("");
    setDeliveryUploading(true);
    try {
      const signed = await apiFetch("/sales/uploads/signed-url", {
        method: "POST",
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
          folder: "sales-receipts",
        }),
      });
      const response = await fetch(signed.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream", "x-upsert": "false" },
        body: file,
      });
      if (!response.ok) throw new Error(`Upload failed for ${file.name}.`);
      setDeliveryReceiptPath(signed.storagePath);
      setDeliveryReceiptName(file.name);
    } catch (err) {
      setError(err?.message || "Unable to upload delivery receipt.");
    } finally {
      setDeliveryUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !phone.trim() || !shippingAddress.trim()) {
      const msg = "Please fill all required Personal Information fields.";
      setError(msg);
      notify.warning(msg);
      return;
    }

    setSaving(true);
    try {
      const sanitizedProjects = projects.map((p) => ({
        ...(p.id ? { id: p.id } : {}),
        projectCode: p.projectCode,
        name: p.name,
        category: p.category || null,
        productType: p.productType || null,
        gstPercent: Number(p.gstPercent ?? 18),
        paymentReceived: Number(p.paymentReceived ?? 0),
        paymentMode: p.paymentMode || null,
        deliveryDate: p.deliveryDate || null,
        deliveryAddress: p.deliveryAddress || null,
        receiptPath: p.receiptPath || null,
        receiptName: p.receiptName || null,
        status: p.status || "ACTIVE",
        products: (p.products || []).map((prod) => ({
          name: prod.name || p.name,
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
      }));

      const extraPayments =
        isEditMode && Number(paymentReceived || 0) > 0
          ? [
              ...payments,
              {
                amount: Number(paymentReceived),
                method: paymentMode || "Bank Transfer",
                paidAt: new Date().toISOString(),
              },
            ]
          : payments;

      const payload = {
        name: name.trim(),
        contactPerson: name.trim(),
        phone: phone.trim(),
        alternativePhone: alternativePhone.trim() || null,
        email: email.trim() || null,
        gstNumber: gstNumber.trim() || null,
        shippingAddress: shippingAddress.trim(),
        billingAddress: shippingAddress.trim(),
        pinCode: null,
        projects: sanitizedProjects,
        payments: extraPayments,
        gstPercent: Number(gstPercent || 0),
        paymentReceived: Number(paymentReceived || 0),
        paymentMode,
        deliveryDate: deliveryDate || null,
        deliveryReceiptPath: deliveryReceiptPath || null,
        deliveryReceiptName: deliveryReceiptName || null,
      };
      if (isEditMode) {
        await apiFetch(`/sales/clients/${clientId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        notify.success(`${name.trim()} updated successfully!`);
        await onSaved?.(name.trim(), true);
      } else {
        await apiFetch("/sales/clients", {
          method: "POST",
          body: JSON.stringify({ ...payload, isActive: true }),
        });
        notify.success(`${name.trim()} saved successfully!`);
        await onSaved?.(name.trim(), false);
      }
    } catch (err) {
      const msg = err?.message || "Unable to save client. Please check your inputs.";
      setError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (projectModalOpen) {
    return (
      <CreateProjectView
        initialProject={editingIndex !== null ? projects[editingIndex] : null}
        defaultDeliveryAddress={shippingAddress}
        existingCount={projects.length}
        onCancel={() => setProjectModalOpen(false)}
        onSaveProject={(entry) => {
          if (editingIndex !== null) {
            setProjects((list) => list.map((item, idx) => (idx === editingIndex ? entry : item)));
            setProjectBanner({
              title: "Project updated successfully!",
              message: `Project ${entry.projectCode} has been updated for ${entry.name}.`,
            });
          } else {
            setProjects((list) => [...list, entry]);
            setProjectBanner({
              title: "Project created successfully!",
              message: `Project ${entry.projectCode} has been added for ${entry.name}.`,
            });
          }
          setProjectModalOpen(false);
        }}
      />
    );
  }

  if (loadingClient) {
    return (
      <div className="sales-acp-wrap sales-animate-enter">
        <div className="sales-acp-card" style={{ padding: 24, color: "var(--sales-muted)" }}>
          Loading client details…
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="sales-acp-wrap sales-animate-enter">
      <div className="sales-acp-topbar">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Back to clients"
          className="sales-acp-back sales-tap"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="sales-acp-title">Add Client &amp; Project</h1>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            borderRadius: 12,
            border: "1px solid #f0c2be",
            background: "#fdf2f1",
            padding: "10px 14px",
            fontSize: 13.5,
            color: "#8f2c27",
          }}
        >
          {error}
        </div>
      )}

      {projectBanner && (
        <div role="status" className="sales-acp-success-banner">
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <span className="sales-acp-success-icon">
              <Check size={17} strokeWidth={2.5} />
            </span>
            <div>
              <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>{projectBanner.title}</p>
              <p style={{ margin: "2px 0 0", fontSize: 13, color: "#2d5f51" }}>{projectBanner.message}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setProjectBanner(null)}
            style={{ border: "none", background: "transparent", color: "#2d5f51", cursor: "pointer", padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* 1. Personal Information */}
      <section className="sales-acp-card">
        <div className="sales-acp-card-head">
          <div className="sales-acp-card-head-left">
            <UserRound size={18} />
            <span>Personal Information</span>
          </div>
        </div>
        <div className="sales-acp-card-body">
          <div className="sales-acp-grid-personal">
            <label className="sales-acp-field-label sales-acp-span-full sales-acp-col-2">
              Client Name <span className="sales-acp-req">*</span>
              <span className="sales-acp-input-wrap">
                <UserRound size={16} />
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter client name"
                  maxLength={160}
                  className="sales-acp-input"
                />
              </span>
            </label>

            <label className="sales-acp-field-label sales-acp-col-2">
              Mobile Number <span className="sales-acp-req">*</span>
              <span className="sales-acp-input-wrap">
                <Phone size={16} />
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter mobile number"
                  maxLength={30}
                  className="sales-acp-input"
                />
              </span>
            </label>

            <label className="sales-acp-field-label sales-acp-col-2">
              Alternative Number
              <span className="sales-acp-input-wrap">
                <Phone size={16} />
                <input
                  value={alternativePhone}
                  onChange={(e) => setAlternativePhone(e.target.value)}
                  placeholder="Enter alternative number"
                  maxLength={30}
                  className="sales-acp-input"
                />
              </span>
            </label>

            <label className="sales-acp-field-label sales-acp-span-full sales-acp-row2-email">
              Email ID
              <span className="sales-acp-input-wrap">
                <Mail size={16} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email address"
                  maxLength={254}
                  className="sales-acp-input"
                />
              </span>
            </label>

            <label className="sales-acp-field-label sales-acp-span-full sales-acp-row2-gst">
              GST No.
              <span className="sales-acp-input-wrap">
                <CreditCard size={16} />
                <input
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value)}
                  placeholder="Enter GST number"
                  maxLength={30}
                  className="sales-acp-input"
                />
              </span>
            </label>

            <label className="sales-acp-field-label sales-acp-addr-row">
              Full Address for Delivery <span className="sales-acp-req">*</span>
              <span className="sales-acp-input-wrap sales-acp-address-wrap">
                <MapPin size={16} />
                <textarea
                  required
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Enter full address with pin code..."
                  maxLength={1000}
                  className="sales-acp-input sales-acp-address-input"
                />
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* 2. Projects */}
      <section className="sales-acp-card">
        <div className="sales-acp-card-head">
          <div className="sales-acp-card-head-left">
            <Layers size={18} />
            <span>Projects ({projects.length})</span>
          </div>
          <button
            type="button"
            onClick={openCreateProject}
            className="sales-acp-btn-sm sales-tap"
          >
            <Plus size={16} /> Add Project
          </button>
        </div>

        <div>
          <div className="sales-acp-proj-table-head">
            <span>#</span>
            <span>Project ID</span>
            <span>Project Name</span>
            <span>Products</span>
            <span>Total Qty</span>
            <span>Total Value (₹)</span>
            <span>Status</span>
            <span>Action</span>
          </div>

          {projects.length === 0 ? (
            <div className="sales-acp-empty">
              <Package size={38} strokeWidth={1.5} color="#a0b4ad" />
              <p className="sales-acp-empty-title">No project added yet.</p>
              <p className="sales-acp-empty-sub">Add one or more projects for this client.</p>
              <button type="button" onClick={openCreateProject} className="sales-acp-btn-outline sales-tap">
                <Plus size={16} /> Create Project
              </button>
            </div>
          ) : (
            <div>
              {projects.map((p, idx) => {
                const qty = p.products.reduce((s, item) => s + Number(item.quantity || 0), 0);
                const val =
                  p.grandTotal !== undefined
                    ? Number(p.grandTotal || 0)
                    : p.products.reduce(
                        (s, item) => s + Number(item.quantity || 0) * Number(item.unitPrice || 0),
                        0
                      );
                const productSummary = p.products.map((item) => item.name).join(", ");
                return (
                  <div key={`${p.projectCode}-${idx}`}>
                    <div className="sales-acp-proj-row-desk">
                      <span style={{ color: "var(--sales-muted)", fontWeight: 600 }}>{idx + 1}</span>
                      <span style={{ fontWeight: 600, color: "#07594f" }}>{p.projectCode}</span>
                      <span style={{ fontWeight: 700 }}>{p.name}</span>
                      <span
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          color: "var(--sales-muted)",
                        }}
                      >
                        {productSummary}
                      </span>
                      <span style={{ fontVariantNumeric: "tabular-nums" }}>{qty}</span>
                      <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{formatInr(val)}</span>
                      <span>
                        <span
                          style={{
                            borderRadius: 999,
                            background: "#e8f5ed",
                            padding: "3px 8px",
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#236548",
                          }}
                        >
                          {p.status}
                        </span>
                      </span>
                      <span style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => openEditProject(idx)}
                          className="sales-tap"
                          style={{
                            border: "1px solid var(--sales-line)",
                            background: "#ffffff",
                            borderRadius: 7,
                            padding: "4px 8px",
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#07594f",
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => setProjects((list) => list.filter((_, i) => i !== idx))}
                          className="sales-tap"
                          style={{
                            border: "1px solid #f0c9c6",
                            background: "#ffffff",
                            borderRadius: 7,
                            padding: "4px 7px",
                            color: "#a12d28",
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </span>
                    </div>
                  </div>
                );
              })}

              <div className="sales-acp-proj-mob-list">
                {projects.map((p, idx) => {
                  const qty = p.products.reduce((s, item) => s + Number(item.quantity || 0), 0);
                  const val =
                    p.grandTotal !== undefined
                      ? Number(p.grandTotal || 0)
                      : p.products.reduce(
                          (s, item) => s + Number(item.quantity || 0) * Number(item.unitPrice || 0),
                          0
                        );
                  const thumbUrl = p.products.find((item) => item.images?.[0]?.previewUrl)?.images?.[0]?.previewUrl || "";
                  const categoryLine = p.category || "Custom Project";
                  const statusLabel = p.status === "DRAFT" ? "Draft" : p.status === "COMPLETED" ? "Completed" : "Active";

                  return (
                    <article key={`mob-${p.projectCode}-${idx}`} className="sales-acp-proj-card-mob">
                      <div className="sales-acp-proj-card-top">
                        <span className="sales-acp-proj-id-pill">{p.projectCode}</span>
                        <span className="sales-acp-proj-status-pill">
                          <i style={{ width: 7, height: 7, borderRadius: 999, background: "#1ea866" }} />
                          {statusLabel}
                        </span>
                      </div>

                      <div className="sales-acp-proj-card-mid">
                        <div className="sales-acp-proj-thumb">
                          {thumbUrl ? <img src={thumbUrl} alt={p.name} /> : <Package size={26} strokeWidth={1.6} />}
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#152e2a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {p.name}
                          </p>
                          <p style={{ margin: "2px 0 0", fontSize: 13, color: "#516862", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {categoryLine}
                          </p>
                          <p style={{ margin: "6px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#152e2a" }}>
                            <Package size={14} color="#516862" /> Qty: {qty} pcs
                          </p>
                          <p style={{ margin: "3px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 13.5, color: "#152e2a" }}>
                            <span style={{ color: "#516862", fontWeight: 700 }}>₹</span>
                            <span>
                              Total: <strong>{formatInr(val)}</strong>
                            </span>
                          </p>
                        </div>

                        <button
                          type="button"
                          aria-label={`More actions for ${p.name}`}
                          onClick={() => setOpenMenuIdx(openMenuIdx === idx ? null : idx)}
                          className="sales-acp-proj-more-btn sales-tap"
                        >
                          <MoreVertical size={16} />
                        </button>
                      </div>

                      {openMenuIdx === idx && (
                        <div className="sales-acp-proj-menu">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuIdx(null);
                              setViewingProject(p);
                            }}
                          >
                            <Eye size={14} /> View details
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuIdx(null);
                              openEditProject(idx);
                            }}
                          >
                            <Pencil size={14} /> Edit project
                          </button>
                          <button
                            type="button"
                            style={{ color: "#c0352b" }}
                            onClick={() => {
                              setOpenMenuIdx(null);
                              setProjects((list) => list.filter((_, i) => i !== idx));
                            }}
                          >
                            <Trash2 size={14} /> Delete project
                          </button>
                        </div>
                      )}

                      <div className="sales-acp-proj-actions">
                        <button
                          type="button"
                          onClick={() => setViewingProject(p)}
                          className="sales-acp-proj-act-btn sales-tap"
                        >
                          <Eye size={15} /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProject(idx)}
                          className="sales-acp-proj-act-btn sales-tap"
                        >
                          <Pencil size={15} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setProjects((list) => list.filter((_, i) => i !== idx))}
                          className="sales-acp-proj-act-btn is-danger sales-tap"
                        >
                          <Trash2 size={15} /> Delete
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div style={{ padding: "10px 16px", display: "flex", justifyContent: "center" }}>
                <button type="button" onClick={openCreateProject} className="sales-acp-btn-outline sales-tap">
                  <Plus size={16} /> Add Another Project
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Delivery & Receipt — header matches Payment Details */}
      <section className="sales-acp-card">
        <div className="sales-acp-card-head">
          <div className="sales-acp-card-head-left">
            <Calendar size={18} />
            <span>Delivery &amp; Receipt</span>
          </div>
        </div>
        <div className="sales-acp-card-body">
        <div className="sales-cp-g">
          <label className="sales-cp-f">
            <span>Delivery date</span>
            <div className="sales-cp-in">
              <Calendar size={17} />
              <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
            </div>
          </label>
          <label className="sales-cp-f">
            <span>Delivery address</span>
            <div className="sales-cp-in ro">
              <MapPin size={17} />
              <input value={shippingAddress} readOnly placeholder="Enter address in Personal Information" />
            </div>
          </label>
        </div>
        <label className="sales-cp-add sales-cp-up" style={{ aspectRatio: "auto", minHeight: 84 }}>
          <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden onChange={(e) => { handleDeliveryReceiptUpload(e.target.files?.[0]); e.target.value = ""; }} />
          <CloudUpload size={22} />
          <span>{deliveryUploading ? "Uploading receipt..." : deliveryReceiptName ? deliveryReceiptName : "Upload delivery receipt"}</span>
          <small>JPG, PNG or PDF · max 10 MB</small>
        </label>
        </div>
      </section>

      {/* 3. Payment Details — heading matches Delivery & Receipt */}
      <section className="sales-acp-card">
        <div className="sales-acp-card-head">
          <div className="sales-acp-card-head-left">
            <CreditCard size={18} />
            <span>Payment Details</span>
          </div>
        </div>
        <div className="sales-acp-card-body">
        <div className="sales-cp-g">
          <label className="sales-cp-f">
            <span>GST</span>
            <div className="sales-cp-in">
              <select value={gstPercent} onChange={(e) => setGstPercent(Number(e.target.value))}>
                {[0, 5, 12, 18, 28].map((rate) => (
                  <option key={rate} value={rate}>{rate}%</option>
                ))}
              </select>
            </div>
          </label>
          <label className="sales-cp-f">
            <span>Payment received (₹)</span>
            <div className="sales-cp-in">
              <input type="number" min={0} step="0.01" value={paymentReceived} onChange={(e) => setPaymentReceived(Math.max(0, Number(e.target.value || 0)))} />
            </div>
          </label>
          <label className="sales-cp-f">
            <span>Payment pending</span>
            <div className="sales-cp-in ro">
              <input value={formatInr(pendingAmount)} readOnly />
            </div>
          </label>
          <label className="sales-cp-f">
            <span>Payment mode</span>
            <div className="sales-cp-in">
              <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                {["Bank Transfer", "UPI", "Cash", "Cheque"].map((mode) => (
                  <option key={mode} value={mode}>{mode}</option>
                ))}
              </select>
            </div>
          </label>
        </div>
        </div>
      </section>

      {/* 5. Payment Summary (Always below Projects and Delivery) */}
      <section className="sales-acp-card">
        <div className="sales-acp-card-head">
          <div className="sales-acp-card-head-left">
            <Wallet size={18} />
            <span>Payment Summary</span>
          </div>
        </div>
        <div className="sales-acp-card-body">
          <div className="sales-acp-pay-layout">
            <div className="sales-acp-pay-tiles">
              <div className="sales-acp-pay-tile" style={{ background: "#e5f6f0" }}>
                <p className="sales-acp-pay-label">Total Value</p>
                <p className="sales-acp-pay-val" style={{ color: "#103b34" }}>
                  {formatInr(totalValue)}
                </p>
              </div>
              <div className="sales-acp-pay-tile" style={{ background: "#e7f7ea" }}>
                <p className="sales-acp-pay-label">Paid</p>
                <p className="sales-acp-pay-val" style={{ color: "#0b6e4f" }}>
                  {formatInr(totalPaid)}
                </p>
              </div>
              <div className="sales-acp-pay-tile" style={{ background: "#fdf1dd" }}>
                <p className="sales-acp-pay-label">Pending</p>
                <p className="sales-acp-pay-val" style={{ color: "#9b5c14" }}>
                  {formatInr(pendingAmount)}
                </p>
              </div>
            </div>

          </div>
        </div>
      </section>

      <div className="sales-acp-footer">
        <button type="button" onClick={onCancel} className="sales-acp-cancel-desk sales-tap">
          Cancel
        </button>
        <button type="submit" disabled={saving} className="sales-acp-save-btn sales-tap">
          {saving
            ? isEditMode
              ? "Updating Client..."
              : "Saving Client..."
            : isEditMode
            ? "Update Client"
            : "Save Client"}
        </button>
      </div>

      {/* View Project Details Modal */}
      {viewingProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-project-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "grid",
            placeItems: "center",
            background: "rgba(8, 47, 42, 0.55)",
            padding: 16,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 460,
              maxHeight: "86dvh",
              overflow: "auto",
              borderRadius: 20,
              border: "1px solid var(--sales-line)",
              background: "#ffffff",
              padding: 20,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <div>
                <span className="sales-acp-proj-id-pill">{viewingProject.projectCode}</span>
                <h2 id="view-project-title" style={{ margin: "6px 0 0", fontSize: 19, fontWeight: 700 }}>
                  {viewingProject.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close project details"
                onClick={() => setViewingProject(null)}
                className="sales-round sales-tap"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5 }}>
              <div style={{ borderRadius: 12, background: "#f4f8f6", padding: 12 }}>
                <p style={{ margin: 0 }}>
                  <strong>Category:</strong> {viewingProject.category || "—"}
                </p>
                <p style={{ margin: "4px 0 0" }}>
                  <strong>GST:</strong> {viewingProject.gstPercent ?? 18}% ·{" "}
                  <strong>Grand Total:</strong> {formatInr(viewingProject.grandTotal ?? 0)}
                </p>
              </div>

              {(viewingProject.products || []).map((prod, pIdx) => (
                <div key={pIdx} style={{ borderRadius: 12, border: "1px solid #dce8e3", padding: 10 }}>
                  <p style={{ margin: 0, fontWeight: 700 }}>
                    Product {String(pIdx + 1).padStart(2, "0")} · {prod.quantity} pcs × {formatInr(prod.unitPrice)}
                  </p>
                  <p style={{ margin: "4px 0 0", color: "#516862" }}>
                    {[prod.fabric, prod.gsm ? `${prod.gsm} GSM` : "", prod.color].filter(Boolean).join(" · ") || "Standard spec"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-payment-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            display: "grid",
            placeItems: "center",
            background: "rgba(8, 47, 42, 0.55)",
            padding: 16,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 400,
              borderRadius: 20,
              border: "1px solid var(--sales-line)",
              background: "#ffffff",
              padding: 20,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <h2 id="record-payment-title" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                Record Payment
              </h2>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={() => setPaymentModalOpen(false)}
                className="sales-round sales-tap"
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label className="sales-acp-field-label">
                Amount (₹) <span className="sales-acp-req">*</span>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="sales-field"
                  style={{ marginTop: 4 }}
                />
              </label>
              <label className="sales-acp-field-label">
                Payment Method
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="sales-field"
                  style={{ marginTop: 4 }}
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </label>
              <label className="sales-acp-field-label">
                Reference Number (optional)
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / Cheque / Ref No."
                  className="sales-field"
                  style={{ marginTop: 4 }}
                />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="sales-acp-btn-outline sales-tap"
                  style={{ borderColor: "#c5d6cf", color: "var(--sales-ink)" }}
                >
                  Cancel
                </button>
                <button type="button" onClick={savePaymentModal} className="sales-primary sales-tap">
                  Add Payment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
