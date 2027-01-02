"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Briefcase,
  Camera,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { notify } from "@/lib/toast";
import { useAuth } from "@/context/AuthContext";

function initialsFor(name) {
  return String(name || "S")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase() || "S";
}

function formatDateTime(value) {
  if (!value) return "Never";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AvatarCircle({ src, name, size = 76 }) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (src && !broken) {
    return (
      <img
        src={src}
        alt={name || "Profile photo"}
        onError={() => setBroken(true)}
        className="sales-prof-avatar-img"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <div
      className="sales-prof-avatar-fallback"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}
      aria-label={name || "Profile avatar"}
    >
      {initialsFor(name)}
    </div>
  );
}

export default function SalesProfileModule({ onProfileUpdated, onModeChange }) {
  const router = useRouter();
  const { signOut } = useAuth();
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState("view"); // "view" | "edit"

  // Edit form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState("");
  const [saving, setSaving] = useState(false);

  // Account & Security modals
  const [modal, setModal] = useState(null); // "password" | "security" | "notifications" | null
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [prefsDraft, setPrefsDraft] = useState({
    emailNotifications: true,
    inAppNotifications: true,
    orderAlerts: true,
    followUpAlerts: true,
    taskAlerts: true,
  });

  const syncMode = useCallback(
    (nextMode) => {
      setMode(nextMode);
      onModeChange?.(nextMode);
    },
    [onModeChange]
  );

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch("/sales/profile");
      setProfile(data);
      setFullName(data.fullName || "");
      setEmail(data.email || "");
      setPhone(data.phone || "");
      setPrefsDraft({
        emailNotifications: data.preferences?.emailNotifications ?? true,
        inAppNotifications: data.preferences?.inAppNotifications ?? true,
        orderAlerts: data.preferences?.orderAlerts ?? true,
        followUpAlerts: data.preferences?.followUpAlerts ?? true,
        taskAlerts: data.preferences?.taskAlerts ?? true,
      });
      onProfileUpdated?.(data);
    } catch (err) {
      setError(err?.message || "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }, [onProfileUpdated]);

  useEffect(() => {
    loadProfile();
    return () => {
      onModeChange?.("view");
    };
  }, [loadProfile, onModeChange]);

  useEffect(() => {
    return () => {
      if (pendingPhotoPreview) {
        URL.revokeObjectURL(pendingPhotoPreview);
      }
    };
  }, [pendingPhotoPreview]);

  const openEdit = () => {
    if (!profile) return;
    setError("");
    setNotice("");
    setFullName(profile.fullName || "");
    setEmail(profile.email || "");
    setPhone(profile.phone || "");
    if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
    setPendingPhotoFile(null);
    setPendingPhotoPreview("");
    syncMode("edit");
  };

  const cancelEdit = () => {
    if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
    setPendingPhotoFile(null);
    setPendingPhotoPreview("");
    if (profile) {
      setFullName(profile.fullName || "");
      setEmail(profile.email || "");
      setPhone(profile.phone || "");
    }
    setError("");
    syncMode("view");
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      const msg = "Please select a JPG, PNG, or WEBP image.";
      setError(msg);
      notify.warning(msg);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      const msg = "Profile photo must be 2 MB or smaller.";
      setError(msg);
      notify.warning(msg);
      return;
    }
    setError("");
    if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
    setPendingPhotoFile(file);
    setPendingPhotoPreview(URL.createObjectURL(file));
  };

  const handleSaveProfile = async (e) => {
    e?.preventDefault?.();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      const msg = "Full Name must be at least 2 characters.";
      setError(msg);
      notify.warning(msg);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      const msg = "Please enter a valid email address.";
      setError(msg);
      notify.warning(msg);
      return;
    }
    if (trimmedPhone && trimmedPhone.length < 6) {
      const msg = "Please enter a valid phone number.";
      setError(msg);
      notify.warning(msg);
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      let nextAvatarPath;
      if (pendingPhotoFile) {
        const signed = await apiFetch("/sales/profile/avatar-upload-url", {
          method: "POST",
          body: JSON.stringify({
            fileName: pendingPhotoFile.name,
            mimeType: pendingPhotoFile.type,
            sizeBytes: pendingPhotoFile.size,
            folder: "sales-avatars",
          }),
        });
        const uploadRes = await fetch(signed.signedUrl, {
          method: "PUT",
          headers: { "Content-Type": pendingPhotoFile.type },
          body: pendingPhotoFile,
        });
        if (!uploadRes.ok) {
          throw new Error("Unable to upload profile photo. Please try again.");
        }
        nextAvatarPath = signed.storagePath;
      }

      const payload = {
        fullName: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone || null,
        ...(nextAvatarPath ? { avatarPath: nextAvatarPath } : {}),
      };

      const updated = await apiFetch("/sales/profile", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });

      if (pendingPhotoPreview) URL.revokeObjectURL(pendingPhotoPreview);
      setPendingPhotoFile(null);
      setPendingPhotoPreview("");
      setProfile(updated);
      setFullName(updated.fullName || "");
      setEmail(updated.email || "");
      setPhone(updated.phone || "");
      onProfileUpdated?.(updated);
      setNotice("Profile updated successfully.");
      notify.success("Profile updated successfully.");
      syncMode("view");
    } catch (err) {
      const msg = err?.message || "Unable to save profile changes.";
      setError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setModalError("");
    if (!currentPassword) {
      setModalError("Please enter your current password.");
      return;
    }
    if (newPassword.trim().length < 8) {
      setModalError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setModalError("New password and confirm password do not match.");
      return;
    }

    setModalBusy(true);
    try {
      await apiFetch("/sales/profile/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword: newPassword.trim() }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setModal(null);
      setNotice("Password updated successfully.");
      notify.success("Password updated successfully.");
    } catch (err) {
      const msg = err?.message || "Unable to update password.";
      setModalError(msg);
      notify.error(msg);
    } finally {
      setModalBusy(false);
    }
  };

  const handleRevokeSessions = async () => {
    setModalBusy(true);
    setModalError("");
    try {
      const res = await apiFetch("/sales/profile/revoke-sessions", { method: "POST" });
      await loadProfile();
      const msg = res?.message || "Other active sessions have been revoked.";
      setNotice(msg);
      notify.info(msg);
    } catch (err) {
      const msg = err?.message || "Unable to revoke sessions.";
      setModalError(msg);
      notify.error(msg);
    } finally {
      setModalBusy(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setModalBusy(true);
    setModalError("");
    try {
      const updated = await apiFetch("/sales/profile", {
        method: "PATCH",
        body: JSON.stringify({ preferences: prefsDraft }),
      });
      setProfile(updated);
      setModal(null);
      setNotice("Notification preferences saved.");
      notify.success("Notification preferences saved.");
    } catch (err) {
      const msg = err?.message || "Unable to save notification preferences.";
      setModalError(msg);
      notify.error(msg);
    } finally {
      setModalBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    router.replace("/");
  };

  if (loading && !profile) {
    return (
      <div className="sales-prof-wrap">
        <div className="sales-prof-card" style={{ padding: 24, color: "var(--sales-muted)" }}>
          Loading profile…
        </div>
      </div>
    );
  }

  const displayAvatar = pendingPhotoPreview || profile?.avatarUrl || "";
  const statusLabel =
    profile?.status === "ACTIVE"
      ? "Active"
      : profile?.status === "ON_LEAVE"
      ? "On Leave"
      : profile?.status || "Active";

  return (
    <div className="sales-prof-wrap">
      {error && (
        <div className="sales-prof-alert sales-prof-alert-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      {notice && (
        <div className="sales-prof-alert sales-prof-alert-success" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice">
            <X size={16} />
          </button>
        </div>
      )}

      {mode === "view" ? (
        <div className="sales-prof-view">
          {/* Hero Profile Card */}
          <section className="sales-prof-card sales-prof-hero">
            <div className="sales-prof-hero-left">
              <AvatarCircle src={profile?.avatarUrl} name={profile?.fullName} size={72} />
              <div className="sales-prof-hero-info">
                <h2 className="sales-prof-name">{profile?.fullName || "Sales User"}</h2>
                <p className="sales-prof-sub">
                  {profile?.designation || "Sales Executive"} · MFG ERP
                </p>
                <span className="sales-prof-status-pill">
                  <span className="sales-prof-status-dot" />
                  {statusLabel}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={openEdit}
              className="sales-prof-edit-btn sales-tap"
              aria-label="Edit Profile"
            >
              <Pencil size={15} />
              <span className="sales-prof-edit-label">Edit Profile</span>
            </button>
          </section>

          {/* Personal + Work Information 2-col desktop / stacked mobile */}
          <div className="sales-prof-grid-2">
            <section className="sales-prof-card sales-prof-section">
              <div className="sales-prof-section-head">
                <span className="sales-prof-head-icon">
                  <User size={16} />
                </span>
                <h3>Personal Information</h3>
              </div>
              <div className="sales-prof-kv-list">
                <div className="sales-prof-kv-row">
                  <span className="sales-prof-kv-label">Full Name</span>
                  <span className="sales-prof-kv-val">{profile?.fullName || "—"}</span>
                </div>
                <div className="sales-prof-kv-row">
                  <span className="sales-prof-kv-label">Email</span>
                  <span className="sales-prof-kv-val">{profile?.email || "—"}</span>
                </div>
                <div className="sales-prof-kv-row">
                  <span className="sales-prof-kv-label">Phone</span>
                  <span className="sales-prof-kv-val">{profile?.phone || "—"}</span>
                </div>
                <div className="sales-prof-kv-row">
                  <span className="sales-prof-kv-label">Employee ID</span>
                  <span className="sales-prof-kv-val">{profile?.employeeCode || "—"}</span>
                </div>
              </div>
            </section>

            <section className="sales-prof-card sales-prof-section">
              <div className="sales-prof-section-head">
                <span className="sales-prof-head-icon">
                  <Briefcase size={16} />
                </span>
                <h3>Work Information</h3>
              </div>
              <div className="sales-prof-kv-list">
                <div className="sales-prof-kv-row">
                  <span className="sales-prof-kv-label">Department</span>
                  <span className="sales-prof-kv-val">{profile?.departmentName || "Sales"}</span>
                </div>
                <div className="sales-prof-kv-row">
                  <span className="sales-prof-kv-label">Designation</span>
                  <span className="sales-prof-kv-val">{profile?.designation || "Sales Executive"}</span>
                </div>
                <div className="sales-prof-kv-row">
                  <span className="sales-prof-kv-label">Reporting Manager</span>
                  <span className="sales-prof-kv-val">{profile?.reportingManager || "Sales Manager"}</span>
                </div>
              </div>
            </section>
          </div>

          {/* Account & Security */}
          <section className="sales-prof-card sales-prof-section">
            <div className="sales-prof-section-head">
              <span className="sales-prof-head-icon">
                <Lock size={16} />
              </span>
              <h3>Account &amp; Security</h3>
            </div>
            <div className="sales-prof-action-list">
              <button
                type="button"
                className="sales-prof-action-row sales-tap"
                onClick={() => {
                  setModalError("");
                  setModal("password");
                }}
              >
                <span className="sales-prof-action-left">
                  <KeyRound size={17} />
                  <span>Change Password</span>
                </span>
                <ChevronRight size={18} className="sales-prof-chevron" />
              </button>

              <button
                type="button"
                className="sales-prof-action-row sales-tap"
                onClick={() => {
                  setModalError("");
                  setModal("security");
                }}
              >
                <span className="sales-prof-action-left">
                  <ShieldCheck size={17} />
                  <span>Login &amp; Security</span>
                </span>
                <ChevronRight size={18} className="sales-prof-chevron" />
              </button>

              <button
                type="button"
                className="sales-prof-action-row sales-tap"
                onClick={() => {
                  setModalError("");
                  setModal("notifications");
                }}
              >
                <span className="sales-prof-action-left">
                  <Bell size={17} />
                  <span>Notification Preferences</span>
                </span>
                <ChevronRight size={18} className="sales-prof-chevron" />
              </button>
            </div>
          </section>

          {/* Log out */}
          <button type="button" onClick={handleLogout} className="sales-prof-logout-card sales-tap">
            <span className="sales-prof-logout-left">
              <LogOut size={18} />
              <span>Log out</span>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      ) : (
        <form onSubmit={handleSaveProfile} className="sales-prof-edit-wrap" noValidate>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoSelect}
            style={{ display: "none" }}
          />

          {/* Back header */}
          <div className="sales-prof-edit-topbar">
            <button
              type="button"
              onClick={cancelEdit}
              className="sales-prof-back-btn sales-tap"
              aria-label="Back to Profile"
            >
              <ArrowLeft size={20} />
            </button>
            <h2 className="sales-prof-edit-title">Edit Profile</h2>
          </div>

          {/* Outer container on mobile; separate cards on desktop */}
          <div className="sales-prof-edit-surface">
            {/* Photo Card */}
            <section className="sales-prof-card sales-prof-photo-card">
              <div className="sales-prof-photo-avatar-wrap">
                <AvatarCircle src={displayAvatar} name={fullName || profile?.fullName} size={84} />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="sales-prof-cam-badge sales-tap"
                  aria-label="Upload new profile photo"
                >
                  <Camera size={15} />
                </button>
              </div>
              <div className="sales-prof-photo-meta">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="sales-prof-change-photo-btn"
                >
                  Change Photo
                </button>
                <p className="sales-prof-photo-hint">
                  Upload a new profile photo (JPG, PNG up to 2 MB)
                </p>
              </div>
            </section>

            {/* Personal + Work Information */}
            <div className="sales-prof-grid-2">
              <section className="sales-prof-card sales-prof-section">
                <div className="sales-prof-section-head">
                  <span className="sales-prof-head-icon">
                    <User size={16} />
                  </span>
                  <h3>Personal Information</h3>
                </div>
                <div className="sales-prof-form-rows">
                  <label className="sales-prof-form-row">
                    <span className="sales-prof-field-label">
                      Full Name <span className="sales-prof-req">*</span>
                    </span>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="sales-prof-input"
                      placeholder="Enter full name"
                      required
                    />
                  </label>

                  <label className="sales-prof-form-row">
                    <span className="sales-prof-field-label">
                      Email Address <span className="sales-prof-req">*</span>
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="sales-prof-input"
                      placeholder="Enter email address"
                      required
                    />
                  </label>

                  <label className="sales-prof-form-row">
                    <span className="sales-prof-field-label">
                      Phone Number <span className="sales-prof-req">*</span>
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="sales-prof-input"
                      placeholder="+91 98765 43210"
                    />
                  </label>
                </div>
              </section>

              <section className="sales-prof-card sales-prof-section">
                <div className="sales-prof-section-head">
                  <span className="sales-prof-head-icon">
                    <Briefcase size={16} />
                  </span>
                  <h3>Work Information</h3>
                </div>
                <div className="sales-prof-form-rows">
                  <div className="sales-prof-form-row">
                    <span className="sales-prof-field-label">Employee ID</span>
                    <div className="sales-prof-readonly-box">
                      <span>{profile?.employeeCode || "—"}</span>
                      <span className="sales-prof-readonly-tag">
                        <Lock size={13} /> Read only
                      </span>
                    </div>
                  </div>

                  <div className="sales-prof-form-row">
                    <span className="sales-prof-field-label">Department</span>
                    <div className="sales-prof-readonly-box">
                      <span>{profile?.departmentName || "Sales"}</span>
                      <span className="sales-prof-readonly-tag">
                        <Lock size={13} /> Read only
                      </span>
                    </div>
                  </div>

                  <div className="sales-prof-form-row">
                    <span className="sales-prof-field-label">Designation</span>
                    <div className="sales-prof-readonly-box">
                      <span>{profile?.designation || "Sales Executive"}</span>
                      <span className="sales-prof-readonly-tag">
                        <Lock size={13} /> Read only
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Save & Cancel buttons */}
            <div className="sales-prof-edit-actions">
              <button
                type="submit"
                disabled={saving}
                className="sales-prof-save-btn sales-tap"
              >
                <Check size={17} />
                <span>{saving ? "Saving..." : "Save Changes"}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={cancelEdit}
                className="sales-prof-cancel-btn sales-tap"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Account & Security Modals */}
      {modal && (
        <div
          className="sales-prof-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !modalBusy) setModal(null);
          }}
        >
          <div className="sales-prof-modal">
            <div className="sales-prof-modal-head">
              <h3>
                {modal === "password"
                  ? "Change Password"
                  : modal === "security"
                  ? "Login & Security"
                  : "Notification Preferences"}
              </h3>
              <button
                type="button"
                onClick={() => !modalBusy && setModal(null)}
                className="sales-prof-modal-close"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="sales-prof-alert sales-prof-alert-error" style={{ marginBottom: 12 }}>
                <span>{modalError}</span>
              </div>
            )}

            {modal === "password" && (
              <form onSubmit={handleChangePassword} className="sales-prof-modal-body">
                <label className="sales-prof-modal-field">
                  <span>Current Password</span>
                  <div className="sales-prof-password-wrap">
                    <input
                      type={showCurrentPassword ? "text" : "password"}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="sales-prof-input"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="sales-prof-password-toggle"
                      onClick={() => setShowCurrentPassword((value) => !value)}
                      aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                      aria-pressed={showCurrentPassword}
                    >
                      {showCurrentPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </label>
                <label className="sales-prof-modal-field">
                  <span>New Password (min 8 characters)</span>
                  <div className="sales-prof-password-wrap">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="sales-prof-input"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className="sales-prof-password-toggle"
                      onClick={() => setShowNewPassword((value) => !value)}
                      aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                      aria-pressed={showNewPassword}
                    >
                      {showNewPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </label>
                <label className="sales-prof-modal-field">
                  <span>Confirm New Password</span>
                  <div className="sales-prof-password-wrap">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="sales-prof-input"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className="sales-prof-password-toggle"
                      onClick={() => setShowConfirmPassword((value) => !value)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      aria-pressed={showConfirmPassword}
                    >
                      {showConfirmPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </label>
                <div className="sales-prof-modal-footer">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    disabled={modalBusy}
                    className="sales-prof-cancel-btn"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={modalBusy} className="sales-prof-save-btn">
                    {modalBusy ? "Updating..." : "Update Password"}
                  </button>
                </div>
              </form>
            )}

            {modal === "security" && (
              <div className="sales-prof-modal-body">
                <div className="sales-prof-sec-list">
                  <div className="sales-prof-kv-row">
                    <span className="sales-prof-kv-label">Authentication</span>
                    <span className="sales-prof-kv-val">{profile?.authProvider || "Supabase Auth"}</span>
                  </div>
                  <div className="sales-prof-kv-row">
                    <span className="sales-prof-kv-label">Account Status</span>
                    <span className="sales-prof-kv-val">{profile?.verified ? "Verified & Active" : statusLabel}</span>
                  </div>
                  <div className="sales-prof-kv-row">
                    <span className="sales-prof-kv-label">Last Login</span>
                    <span className="sales-prof-kv-val">{formatDateTime(profile?.lastLoginAt)}</span>
                  </div>
                  <div className="sales-prof-kv-row">
                    <span className="sales-prof-kv-label">Active Refresh Sessions</span>
                    <span className="sales-prof-kv-val">{profile?.activeSessionsCount ?? 0}</span>
                  </div>
                </div>
                <div className="sales-prof-modal-footer">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    disabled={modalBusy}
                    className="sales-prof-cancel-btn"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleRevokeSessions}
                    disabled={modalBusy}
                    className="sales-prof-save-btn"
                  >
                    {modalBusy ? "Revoking..." : "Revoke Active Sessions"}
                  </button>
                </div>
              </div>
            )}

            {modal === "notifications" && (
              <form onSubmit={handleSavePreferences} className="sales-prof-modal-body">
                {[
                  { key: "emailNotifications", label: "Email Notifications" },
                  { key: "inAppNotifications", label: "In-App Notifications" },
                  { key: "orderAlerts", label: "Order & Project Updates" },
                  { key: "followUpAlerts", label: "Client Follow-up Reminders" },
                  { key: "taskAlerts", label: "Daily Task Reminders" },
                ].map((item) => (
                  <label key={item.key} className="sales-prof-toggle-row">
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(prefsDraft[item.key])}
                      onChange={(e) =>
                        setPrefsDraft((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                    />
                  </label>
                ))}
                <div className="sales-prof-modal-footer">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    disabled={modalBusy}
                    className="sales-prof-cancel-btn"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={modalBusy} className="sales-prof-save-btn">
                    {modalBusy ? "Saving..." : "Save Preferences"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
