"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CloudUpload,
  Lock,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

const CATEGORIES = [
  "T-Shirts",
  "Hoodies & Sweatshirts",
  "Trousers & Joggers",
  "Shirts",
  "Jackets",
  "Uniforms",
  "Accessories",
  "Other",
];

const PRODUCT_TYPES = [
  "Custom Manufacturing",
  "Private Label",
  "Bulk Wholesale",
  "Sampling",
];

const COLORS = [
  "Black",
  "White",
  "Navy",
  "Heather Grey",
  "Olive",
  "Maroon",
  "Royal Blue",
  "Custom",
];

const GST_OPTIONS = [0, 5, 12, 18, 28];
const PAYMENT_MODES = ["Bank Transfer", "UPI", "Cash", "Cheque"];

function createEmptyProduct(index) {
  return {
    id: `${Date.now()}-${index}`,
    fabric: "",
    gsm: "",
    color: "Black",
    sizes: [
      { size: "S", quantity: "" },
      { size: "M", quantity: "" },
      { size: "L", quantity: "" },
      { size: "XL", quantity: "" },
    ],
    unitPrice: "",
    remarks: "",
    images: [], // { storagePath, fileName, mimeType, previewUrl }
  };
}

function formatInr(n) {
  return `\u20B9 ${Number(n || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

export default function CreateProjectView({
  initialProject = null,
  defaultDeliveryAddress = "",
  existingCount = 0,
  onCancel,
  onSaveProject,
}) {
  const [projectCode, setProjectCode] = useState(
    initialProject?.projectCode ||
      `PRJ-${String(existingCount + 1).padStart(4, "0")}`
  );
  const [projectName, setProjectName] = useState(initialProject?.name || "");
  const [category, setCategory] = useState(initialProject?.category || "");
  const [productType, setProductType] = useState(initialProject?.productType || "");

  const [products, setProducts] = useState(() => {
    if (initialProject?.products?.length) {
      return initialProject.products.map((p, idx) => ({
        id: `${Date.now()}-${idx}`,
        fabric: p.fabric || "",
        gsm: p.gsm || "",
        color: p.color || "Black",
        sizes: p.sizes?.length
          ? p.sizes.map((s) => ({ size: s.size, quantity: Number(s.quantity || 0) }))
          : [
              { size: "S", quantity: p.quantity ?? "" },
              { size: "M", quantity: "" },
              { size: "L", quantity: "" },
              { size: "XL", quantity: "" },
            ],
        unitPrice: Number(p.unitPrice || 0),
        remarks: p.remarks || "",
        images: p.images || [],
      }));
    }
    return [createEmptyProduct(0)];
  });

  const [gstPercent, setGstPercent] = useState(initialProject?.gstPercent ?? 18);
  const [uploadingKey, setUploadingKey] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!initialProject?.products?.length) return;
    let active = true;
    (async () => {
      const updates = await Promise.all(
        initialProject.products.map(async (prod) => {
          const imgs = await Promise.all(
            (prod.images || []).map(async (img) => {
              if (img.previewUrl || !img.storagePath) return img;
              try {
                const res = await apiFetch("/sales/uploads/download-url", {
                  method: "POST",
                  body: JSON.stringify({ storagePath: img.storagePath }),
                });
                return { ...img, previewUrl: res?.signedUrl || "" };
              } catch {
                return img;
              }
            })
          );
          return imgs;
        })
      );
      if (!active) return;
      setProducts((list) =>
        list.map((p, idx) => (updates[idx] ? { ...p, images: updates[idx] } : p))
      );
    })();
    return () => {
      active = false;
    };
  }, [initialProject]);

  useEffect(() => {
    if (initialProject?.projectCode) return;
    let active = true;
    apiFetch("/sales/projects/next-code")
      .then((res) => {
        if (!active || !res?.projectCode) return;
        const sequence = Number.parseInt(String(res.projectCode).split("-").pop(), 10) || existingCount + 1;
        setProjectCode(`PRJ-${String(sequence + existingCount).padStart(4, "0")}`);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialProject?.projectCode, existingCount]);

  const productSubtotal = (prod) => {
    const qty = prod.sizes.reduce((s, item) => s + Math.max(0, Number(item.quantity || 0)), 0);
    return qty * Math.max(0, Number(prod.unitPrice || 0));
  };

  const subtotal = products.reduce((sum, p) => sum + productSubtotal(p), 0);
  const gstAmount = Math.round(((subtotal * Number(gstPercent || 0)) / 100) * 100) / 100;
  const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;
  const uploadFileToStorage = async (file, folder) => {
    const signed = await apiFetch("/sales/uploads/signed-url", {
      method: "POST",
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        folder,
      }),
    });

    const uploadRes = await fetch(signed.signedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "x-upsert": "false",
      },
      body: file,
    });

    if (!uploadRes.ok) {
      throw new Error(`Upload failed for ${file.name}.`);
    }

    return {
      storagePath: signed.storagePath,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : "",
    };
  };

  const handleProductImages = async (prodIdx, filesList) => {
    const files = Array.from(filesList || []);
    if (!files.length) return;
    setError("");
    setUploadingKey(`prod-${prodIdx}`);
    try {
      const uploaded = [];
      for (const file of files) {
        uploaded.push(await uploadFileToStorage(file, "sales-products"));
      }
      setProducts((list) =>
        list.map((p, idx) =>
          idx === prodIdx ? { ...p, images: [...p.images, ...uploaded] } : p
        )
      );
    } catch (err) {
      setError(err?.message || "Unable to upload product photos.");
    } finally {
      setUploadingKey("");
    }
  };

  const addCustomSize = (prodIdx) => {
    const label = window.prompt("Enter size label (e.g. XS, XXL, 3XL):");
    const clean = String(label || "").trim().toUpperCase();
    if (!clean) return;
    setProducts((list) =>
      list.map((p, idx) => {
        if (idx !== prodIdx) return p;
        if (p.sizes.some((s) => s.size.toUpperCase() === clean)) return p;
        return { ...p, sizes: [...p.sizes, { size: clean, quantity: 0 }] };
      })
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    if (!projectName.trim()) {
      setError("Please enter a product name in Project Information.");
      return;
    }

    const normalizedProducts = [];
    for (let i = 0; i < products.length; i += 1) {
      const p = products[i];
      const totalQty = p.sizes.reduce((s, item) => s + Math.max(0, Number(item.quantity || 0)), 0);
      if (totalQty <= 0) {
        setError(`Please enter size quantities (> 0) for Product ${String(i + 1).padStart(2, "0")}.`);
        return;
      }
      normalizedProducts.push({
        name: projectName.trim(),
        fabric: p.fabric.trim() || null,
        gsm: p.gsm.trim() || null,
        color: p.color || null,
        sizes: p.sizes.map((s) => ({ size: s.size, quantity: Math.max(0, Number(s.quantity || 0)) })),
        remarks: p.remarks.trim() || null,
        images: p.images.map((img) => ({
          storagePath: img.storagePath,
          fileName: img.fileName,
          mimeType: img.mimeType,
          previewUrl: img.previewUrl || "",
        })),
        quantity: totalQty,
        unitPrice: Math.max(0, Number(p.unitPrice || 0)),
      });
    }

    onSaveProject?.({
      projectCode,
      name: projectName.trim(),
      category: category || null,
      productType: productType || null,
      gstPercent: Number(gstPercent || 0),
      subtotal,
      gstAmount,
      grandTotal,
      status: "ACTIVE",
      products: normalizedProducts,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="sales-cp sales-animate-enter">
      <div className="sales-cp-inner">
        <div className="sales-cp-ti">
          <button type="button" onClick={onCancel} className="sales-cp-ti-back">
            <ArrowLeft size={16} /> Projects
          </button>
          <h1>{initialProject ? "Edit project" : "Create project"}</h1>
          <p>Set up products, pricing, and delivery.</p>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              marginBottom: 16,
              borderRadius: 12,
              border: "1px solid #f0c2be",
              background: "#fdf2f1",
              padding: "12px 14px",
              fontSize: 14,
              color: "#8f2c27",
            }}
          >
            {error}
          </div>
        )}

        {/* 01 Project Information */}
        <section className="sales-cp-section">
          <h2 className="sales-cp-h2">
            <b>01</b>Project information
          </h2>
          <div className="sales-cp-g">
            <label className="sales-cp-f">
              <span>Project ID</span>
              <div className="sales-cp-in ro">
                <Lock size={17} />
                <input value={projectCode} readOnly />
              </div>
            </label>

            <label className="sales-cp-f">
              <span>Product name</span>
              <div className="sales-cp-in">
                <input
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Enter product name"
                />
              </div>
            </label>

            <label className="sales-cp-f">
              <span>Product category</span>
              <div className="sales-cp-in">
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Enter product category"
                />
              </div>
            </label>

            <label className="sales-cp-f">
              <span>Product type</span>
              <div className="sales-cp-in">
                <input
                  value={productType}
                  onChange={(e) => setProductType(e.target.value)}
                  placeholder="Enter product type"
                />
              </div>
            </label>
          </div>
        </section>

        {/* 02 Product Details */}
        <section className="sales-cp-section">
          <h2 className="sales-cp-h2">
            <b>02</b>Product details
          </h2>

          {products.map((prod, idx) => {
            const totalQty = prod.sizes.reduce(
              (s, item) => s + Math.max(0, Number(item.quantity || 0)),
              0
            );
            const prodTotal = totalQty * Math.max(0, Number(prod.unitPrice || 0));

            return (
              <div
                key={prod.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                  paddingTop: idx > 0 ? 18 : 0,
                  borderTop: idx > 0 ? "1px solid #dce8e3" : "none",
                }}
              >
                <div className="sales-cp-ph-h">
                  <h3>Product {String(idx + 1).padStart(2, "0")}</h3>
                  {products.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Delete product ${idx + 1}`}
                      onClick={() =>
                        setProducts((list) => list.filter((_, pIdx) => pIdx !== idx))
                      }
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "#4f6965",
                        cursor: "pointer",
                        minWidth: 44,
                        minHeight: 44,
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <Trash2 size={19} />
                    </button>
                  )}
                </div>

                {/* Product Image Upload */}
                <div className="sales-cp-ph">
                  <label className="sales-cp-add">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      hidden
                      onChange={(e) => {
                        handleProductImages(idx, e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <Plus size={22} />
                    <span>{uploadingKey === `prod-${idx}` ? "Uploading..." : "Add photos"}</span>
                  </label>

                  {prod.images.map((img, imgIdx) => (
                    <div key={`${img.storagePath}-${imgIdx}`} className="sales-cp-thumb">
                      {img.previewUrl ? (
                        <img src={img.previewUrl} alt={img.fileName} />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            display: "grid",
                            placeItems: "center",
                            padding: 8,
                            fontSize: 12,
                            textAlign: "center",
                            color: "#4f6965",
                          }}
                        >
                          {img.fileName}
                        </div>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${img.fileName}`}
                        onClick={() =>
                          setProducts((list) =>
                            list.map((p, pIdx) =>
                              pIdx === idx
                                ? { ...p, images: p.images.filter((_, iIdx) => iIdx !== imgIdx) }
                                : p
                            )
                          )
                        }
                        className="sales-cp-thumb-del"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="sales-cp-g3">
                  <label className="sales-cp-f sales-cp-fabric-field">
                    <span>Fabric</span>
                    <div className="sales-cp-in">
                      <input
                        value={prod.fabric}
                        onChange={(e) =>
                          setProducts((list) =>
                            list.map((p, pIdx) =>
                              pIdx === idx ? { ...p, fabric: e.target.value } : p
                            )
                          )
                        }
                        placeholder="e.g. 100% Cotton"
                      />
                    </div>
                  </label>

                  <label className="sales-cp-f">
                    <span>GSM</span>
                    <div className="sales-cp-in">
                      <input
                        value={prod.gsm}
                        onChange={(e) =>
                          setProducts((list) =>
                            list.map((p, pIdx) =>
                              pIdx === idx ? { ...p, gsm: e.target.value } : p
                            )
                          )
                        }
                        placeholder="e.g. 180"
                      />
                    </div>
                  </label>

                  <label className="sales-cp-f">
                    <span>Color</span>
                    <div className="sales-cp-in">
                      <input
                        value={prod.color}
                        onChange={(e) =>
                          setProducts((list) =>
                            list.map((p, pIdx) =>
                              pIdx === idx ? { ...p, color: e.target.value } : p
                            )
                          )
                        }
                        placeholder="Enter color"
                      />
                    </div>
                  </label>
                </div>

                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Sizes &amp; quantity</h4>
                <div className="sales-cp-sizes">
                  {prod.sizes.map((sz, sIdx) => (
                    <label key={sz.size} className="sales-cp-sz">
                      <span>{sz.size}</span>
                      <input
                        type="number"
                        min={0}
                        value={sz.quantity}
                        placeholder="0"
                        onChange={(e) => {
                          const val = e.target.value === "" ? "" : Math.max(0, parseInt(e.target.value, 10) || 0);
                          setProducts((list) =>
                            list.map((p, pIdx) =>
                              pIdx === idx
                                ? {
                                    ...p,
                                    sizes: p.sizes.map((item, i) =>
                                      i === sIdx ? { ...item, quantity: val } : item
                                    ),
                                  }
                                : p
                            )
                          );
                        }}
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    onClick={() => addCustomSize(idx)}
                    className="sales-cp-link"
                  >
                    + Add size
                  </button>
                </div>

                <div className="sales-cp-tot">
                  <div>
                    <span>Total quantity</span>
                    <strong>{totalQty}</strong>
                  </div>
                  <div>
                    <span>Rate per piece (₹)</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={prod.unitPrice}
                      placeholder="Enter rate"
                      onChange={(e) => {
                        const val = e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0);
                        setProducts((list) =>
                          list.map((p, pIdx) =>
                            pIdx === idx ? { ...p, unitPrice: val } : p
                          )
                        );
                      }}
                      className="sales-cp-rate-input"
                    />
                  </div>
                  <div className="hl">
                    <span>Product total</span>
                    <strong>{formatInr(prodTotal)}</strong>
                  </div>
                </div>

                <label className="sales-cp-f">
                  <span>Remarks</span>
                  <textarea
                    value={prod.remarks}
                    onChange={(e) =>
                      setProducts((list) =>
                        list.map((p, pIdx) =>
                          pIdx === idx ? { ...p, remarks: e.target.value } : p
                        )
                      )
                    }
                    placeholder="Add any remarks (optional)"
                    className="sales-cp-textarea"
                  />
                </label>
              </div>
            );
          })}

        </section>

        {/* Payment and delivery details are maintained at client level below the Projects section. */}
        <div className="sales-cp-act">
          <button type="submit" className="sales-cp-pri">
            {initialProject ? "Update project" : "Create project"}
          </button>
          <button type="button" onClick={onCancel} className="sales-cp-sec">
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}

