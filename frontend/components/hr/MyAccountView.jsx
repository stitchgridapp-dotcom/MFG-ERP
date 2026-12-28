"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Settings,
  UserRound,
  Users,
  X
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";
import "@/components/hr/account.css";

const HR_SHORTCUTS = [
  {
    href: "/hr/employees",
    label: "Employees",
    subtitle: "Manage employee records",
    icon: Users
  },
  {
    href: "/hr/leaves",
    label: "Leave Requests",
    subtitle: "Review and approve leaves",
    icon: Calendar
  },
  {
    href: "/hr/recruitment",
    label: "Recruitment",
    subtitle: "Manage job openings & hiring",
    icon: Briefcase
  }
];

const getInitials = (name = "", email = "") => {
  const source = name || email || "HR";
  return (
    source
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase() || "HR"
  );
};

export default function MyAccountView() {
  const { user, signOut } = useAuth();
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [modal, setModal] = useState(null); // null | "profile" | "password" | "notifications" | "app"
  const [saving, setSaving] = useState(false);

  const [profileForm, setProfileForm] = useState({ fullName: "", phone: "" });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [prefsForm, setPrefsForm] = useState({
    emailNotifications: true,
    inAppNotifications: true,
    leaveAlerts: true,
    recruitmentAlerts: true,
    language: "en",
    theme: "light",
    compactView: false
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch("/hr/account");
      setAccount(data);
      setProfileForm({
        fullName: data.fullName || "",
        phone: data.employee?.phone || ""
      });
      if (data.preferences) {
        setPrefsForm((prev) => ({ ...prev, ...data.preferences }));
      }
    } catch (err) {
      setError(err.message || "Unable to load account details.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    function handleEsc(e) {
      if (e.key === "Escape") setModal(null);
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await apiFetch("/hr/account", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: profileForm.fullName.trim(),
          phone: profileForm.phone.trim() || null
        })
      });
      setAccount(updated);
      setModal(null);
      setNotice("Profile details updated.");
    } catch (err) {
      setError(err.message || "Unable to update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError("New password and confirm password do not match.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiFetch("/hr/account/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword
        })
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setModal(null);
      setNotice("Password updated successfully.");
    } catch (err) {
      setError(err.message || "Unable to update password.");
    } finally {
      setSaving(false);
    }
  }

  async function savePreferences(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await apiFetch("/hr/account", {
        method: "PATCH",
        body: JSON.stringify({ preferences: prefsForm })
      });
      setAccount(updated);
      setModal(null);
      setNotice("Preferences saved.");
    } catch (err) {
      setError(err.message || "Unable to save preferences.");
    } finally {
      setSaving(false);
    }
  }

  const displayName = account?.fullName || user?.fullName || "HR User";
  const displayEmail = account?.email || user?.email || "";
  const displayPhone = account?.employee?.phone || "";
  const displayDept = account?.employee?.department?.code || "HR";
  const displayDesignation =
    account?.employee?.designationRef?.title ||
    account?.employee?.designation ||
    account?.roles?.[0]?.role?.name ||
    "HR Manager";
  const isVerified = account?.verified ?? true;

  return (
    <HRAppShell
      title="My Account"
      subtitle="Manage your profile, account settings and HR workspace preferences."
    >
      <div className="acc-wrap">
        <ErrorBanner message={error} onRetry={load} />
        {notice && <div className="acc-success-banner">{notice}</div>}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <>
            {/* Profile Summary Card */}
            <section className="acc-profile-card" aria-label="HR profile">
              <div className="acc-profile-main">
                <span className="acc-avatar-lg">{getInitials(displayName, displayEmail)}</span>
                <div className="acc-profile-info">
                  <div className="acc-name-row">
                    <h2>{displayName}</h2>
                    <span className="acc-dept-badge">{displayDept}</span>
                  </div>
                  <p className="acc-designation">{displayDesignation}</p>
                  <div className="acc-meta-row">
                    <span className="acc-meta-item">
                      <Mail size={14} />
                      <span>{displayEmail}</span>
                    </span>
                    {displayPhone && (
                      <>
                        <span className="acc-meta-sep">|</span>
                        <span className="acc-meta-item acc-phone-desktop">
                          <Phone size={14} />
                          <span>{displayPhone}</span>
                        </span>
                      </>
                    )}
                    <span className="acc-meta-sep">|</span>
                    <span className="acc-verified-badge">
                      <CheckCircle2 size={13} />
                      <span>{isVerified ? "Verified" : "Pending"}</span>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="acc-edit-btn"
                onClick={() => setModal("profile")}
              >
                <Pencil size={14} />
                <span>Edit Profile</span>
              </button>
            </section>

            {/* HR Shortcuts: Employees, Leave Requests, Recruitment ONLY */}
            <section className="acc-section-card" aria-label="HR Shortcuts">
              <h3 className="acc-section-heading">HR Shortcuts</h3>
              <div className="acc-shortcuts-grid">
                {HR_SHORTCUTS.map(({ href, label, subtitle, icon: Icon }) => (
                  <Link href={href} className="acc-shortcut-card" key={href}>
                    <span className="acc-shortcut-icon">
                      <Icon size={20} />
                    </span>
                    <div className="acc-shortcut-copy">
                      <strong>{label}</strong>
                      <span>{subtitle}</span>
                    </div>
                    <ChevronRight size={17} className="acc-shortcut-arrow" />
                  </Link>
                ))}
              </div>
            </section>

            {/* Account Settings */}
            <section className="acc-section-card" aria-label="Account Settings">
              <h3 className="acc-section-heading">Account Settings</h3>
              <div className="acc-settings-list">
                <button type="button" className="acc-setting-row" onClick={() => setModal("profile")}>
                  <div className="acc-setting-left">
                    <span className="acc-setting-icon"><UserRound size={17} /></span>
                    <div className="acc-setting-text">
                      <strong>My Profile</strong>
                      <span>View and update your personal details</span>
                    </div>
                  </div>
                  <ChevronRight size={17} color="#6f867f" />
                </button>

                <button type="button" className="acc-setting-row" onClick={() => setModal("password")}>
                  <div className="acc-setting-left">
                    <span className="acc-setting-icon"><Lock size={17} /></span>
                    <div className="acc-setting-text">
                      <strong>Change Password</strong>
                      <span>Update your account password</span>
                    </div>
                  </div>
                  <ChevronRight size={17} color="#6f867f" />
                </button>

                <button type="button" className="acc-setting-row" onClick={() => setModal("notifications")}>
                  <div className="acc-setting-left">
                    <span className="acc-setting-icon"><Bell size={17} /></span>
                    <div className="acc-setting-text">
                      <strong>Notification Settings</strong>
                      <span>Manage email and in-app notifications</span>
                    </div>
                  </div>
                  <ChevronRight size={17} color="#6f867f" />
                </button>

                <button type="button" className="acc-setting-row" onClick={() => setModal("app")}>
                  <div className="acc-setting-left">
                    <span className="acc-setting-icon"><Settings size={17} /></span>
                    <div className="acc-setting-text">
                      <strong>App Settings</strong>
                      <span>Themes, language and preferences</span>
                    </div>
                  </div>
                  <ChevronRight size={17} color="#6f867f" />
                </button>
              </div>
            </section>

            {/* Log Out */}
            <button type="button" className="acc-logout-btn" onClick={signOut}>
              <LogOut size={17} />
              <span>Log Out</span>
            </button>
          </>
        )}
      </div>

      {/* Modal: My Profile / Edit Profile */}
      {modal === "profile" && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="My Profile">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>My Profile</h3>
              <button type="button" className="leave-popover-close" onClick={() => setModal(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveProfile} className="dt-modal-form">
              <label className="leave-popover-field">
                <span className="leave-popover-label">Full Name *</span>
                <input
                  type="text"
                  required
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                />
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Email</span>
                <input type="email" value={displayEmail} disabled />
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Phone Number</span>
                <input
                  type="text"
                  placeholder="+91 98765 43210"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Change Password */}
      {modal === "password" && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Change Password">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Change Password</h3>
              <button type="button" className="leave-popover-close" onClick={() => setModal(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={savePassword} className="dt-modal-form">
              <label className="leave-popover-field">
                <span className="leave-popover-label">Current Password *</span>
                <input
                  type="password"
                  required
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                />
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">New Password (min 14 chars, upper, lower, number, symbol) *</span>
                <input
                  type="password"
                  required
                  minLength={14}
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                />
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Confirm New Password *</span>
                <input
                  type="password"
                  required
                  minLength={14}
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>
                  {saving ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Notification Settings */}
      {modal === "notifications" && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Notification Settings">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Notification Settings</h3>
              <button type="button" className="leave-popover-close" onClick={() => setModal(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={savePreferences} className="dt-modal-form">
              <label className="acc-toggle-row">
                <div>
                  <strong>Email Notifications</strong>
                  <span>Receive HR alerts and updates by email</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefsForm.emailNotifications}
                  onChange={(e) => setPrefsForm({ ...prefsForm, emailNotifications: e.target.checked })}
                />
              </label>
              <label className="acc-toggle-row">
                <div>
                  <strong>In-App Notifications</strong>
                  <span>Show real-time alerts in the HR workspace</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefsForm.inAppNotifications}
                  onChange={(e) => setPrefsForm({ ...prefsForm, inAppNotifications: e.target.checked })}
                />
              </label>
              <label className="acc-toggle-row">
                <div>
                  <strong>Leave Request Alerts</strong>
                  <span>Notify when employees apply for leave</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefsForm.leaveAlerts}
                  onChange={(e) => setPrefsForm({ ...prefsForm, leaveAlerts: e.target.checked })}
                />
              </label>
              <label className="acc-toggle-row">
                <div>
                  <strong>Recruitment Alerts</strong>
                  <span>Notify on new applicants and interview updates</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefsForm.recruitmentAlerts}
                  onChange={(e) => setPrefsForm({ ...prefsForm, recruitmentAlerts: e.target.checked })}
                />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>
                  {saving ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: App Settings */}
      {modal === "app" && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="App Settings">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>App Settings</h3>
              <button type="button" className="leave-popover-close" onClick={() => setModal(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={savePreferences} className="dt-modal-form">
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Language</span>
                  <select
                    className="hr-select"
                    value={prefsForm.language}
                    onChange={(e) => setPrefsForm({ ...prefsForm, language: e.target.value })}
                  >
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                  </select>
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Theme</span>
                  <select
                    className="hr-select"
                    value={prefsForm.theme}
                    onChange={(e) => setPrefsForm({ ...prefsForm, theme: e.target.value })}
                  >
                    <option value="light">Light (Mint Aqua)</option>
                    <option value="mint">Soft Mint Surface</option>
                  </select>
                </label>
              </div>
              <label className="acc-toggle-row">
                <div>
                  <strong>Compact Table Density</strong>
                  <span>Use tighter row spacing in desktop tables</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefsForm.compactView}
                  onChange={(e) => setPrefsForm({ ...prefsForm, compactView: e.target.checked })}
                />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>
                  {saving ? "Saving..." : "Save Preferences"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </HRAppShell>
  );
}
