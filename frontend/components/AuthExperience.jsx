"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { notify } from "@/lib/toast";
import {
  getRememberedEmail,
  setRememberedEmail,
  requestPasswordReset,
  confirmPasswordReset,
  validateInvitationToken,
  acceptEmployeeInvitation
} from "@/lib/api";
import FormField from "@/components/ui/FormField";
import {
  AnimatedCheckIcon,
  AnimatedWaveLoader,
  BrandLogoMark,
  EnvelopeArt,
  SecurityShieldArt
} from "./AuthIllustrations";

const MODE_CONFIG = {
  signin: {
    title: "Sign in",
    subtitle: "Enter your credentials to access MFG ERP",
    mobileSubtitle: "Use your work email to continue",
    buttonText: "Sign in",
    successButtonText: "Signed in",
    footerNote: "Need an account? Ask your administrator for an invite.",
    illustration: "shield",
    fields: [
      {
        name: "email",
        id: "auth-email",
        label: "Email address",
        type: "email",
        autoComplete: "username",
        inputMode: "email",
        placeholder: "anita.rao@anvigarments.com"
      },
      {
        name: "password",
        id: "auth-password",
        label: "Password",
        autoComplete: "current-password",
        placeholder: "Enter your password",
        showPasswordToggle: true
      }
    ]
  },
  forgot: {
    title: "Forgot password?",
    subtitle: "We'll email you a secure reset link",
    mobileSubtitle: "We'll email you a secure reset link",
    buttonText: "Send reset link",
    successButtonText: "Reset link requested",
    footerNote: "Remembered it?",
    illustration: "envelope",
    fields: [
      {
        name: "email",
        id: "forgot-email",
        label: "Work email",
        type: "email",
        autoComplete: "email",
        inputMode: "email",
        placeholder: "anita.rao@anvigarments.com"
      }
    ]
  },
  reset: {
    title: "Set your password",
    subtitle: "Create a strong password for your account",
    mobileSubtitle: "Create a strong password for your account",
    buttonText: "Set password",
    successButtonText: "Password updated",
    footerNote: "Passwords need 8+ characters and a symbol",
    illustration: "shield",
    fields: [
      {
        name: "newPassword",
        id: "new-password",
        label: "New password",
        autoComplete: "new-password",
        placeholder: "Minimum 8 characters & symbol",
        showPasswordToggle: true
      },
      {
        name: "confirmPassword",
        id: "confirm-password",
        label: "Confirm password",
        autoComplete: "new-password",
        placeholder: "Re-enter new password",
        showPasswordToggle: true
      }
    ]
  },
  invite: {
    title: "Activate your account",
    subtitle: "Join Meldima Comfort Pvt. Ltd. on MFG ERP",
    mobileSubtitle: "Join Meldima Comfort Pvt. Ltd. on MFG ERP",
    buttonText: "Activate account",
    successButtonText: "Account activated",
    footerNote: "Invitation expires in 48 hours",
    illustration: "envelope",
    fields: [
      {
        name: "password",
        id: "invite-password",
        label: "Create password",
        autoComplete: "new-password",
        placeholder: "Minimum 8 characters",
        showPasswordToggle: true
      },
      {
        name: "confirmPassword",
        id: "invite-confirm-password",
        label: "Confirm password",
        autoComplete: "new-password",
        placeholder: "Re-enter your password",
        showPasswordToggle: true
      }
    ]
  }
};

const PASSWORD_FIELDS = new Set(["password", "newPassword", "confirmPassword"]);

export default function AuthExperience({ initialMode = "signin" }) {
  const router = useRouter();
  const { signIn, user, loading: authLoading } = useAuth();
  const [mode, setMode] = useState(MODE_CONFIG[initialMode] ? initialMode : "signin");
  const [cardKey, setCardKey] = useState(0);

  const [values, setValues] = useState({
    email: "",
    password: "",
    fullName: "",
    newPassword: "",
    confirmPassword: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [focusedField, setFocusedField] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [shakeCard, setShakeCard] = useState(false);
  const [inviteStatus, setInviteStatus] = useState(null);

  useEffect(() => {
    if (mode !== "signin" || authLoading || !user) return;
    const perms = user.permissions || [];
    const roles = user.roles || [];
    const deptCode = String(user.departmentCode || "").toUpperCase();
    const hasHr = perms.includes("*") || perms.some((p) => p.startsWith("hr.") || p === "employees.manage");
    const isSales =
      !hasHr &&
      (roles.some((r) => r.startsWith("SALES")) ||
        perms.some((p) => p.startsWith("sales.")) ||
        deptCode === "SALES");
    router.replace(hasHr ? "/hr/dashboard" : isSales ? "/sales/dashboard" : "/dashboard");
  }, [mode, authLoading, user, router]);

  useEffect(() => {
    const saved = getRememberedEmail();
    if (saved) {
      setValues((prev) => ({ ...prev, email: saved }));
      setRememberMe(true);
    }
  }, []);

  useEffect(() => {
    if (mode !== "invite" || typeof window === "undefined") return;
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setInviteStatus({ valid: false, status: "INVALID", message: "This invitation link is missing or invalid." });
      return;
    }
    let alive = true;
    validateInvitationToken(token)
      .then((res) => {
        if (!alive) return;
        setInviteStatus(res);
        if (res?.valid && res?.fullName) {
          setInfoMessage(`Invited as ${res.fullName} (${res.email}) — Status: ${res.status}`);
        } else if (res && !res.valid) {
          setError(res.message || "This invitation link is invalid or expired.");
        }
      })
      .catch(() => {
        if (alive) setInviteStatus({ valid: false, status: "INVALID", message: "Unable to validate invitation link." });
      });
    return () => {
      alive = false;
    };
  }, [mode]);

  function updateField(name, val) {
    setValues((prev) => ({ ...prev, [name]: val }));
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setCardKey((k) => k + 1);
    setError("");
    setInfoMessage("");
    setStatus("idle");
    setShowPassword(false);
    setFocusedField("");
  }

  function triggerError(msg) {
    setError(msg);
    notify.error(msg);
    setStatus("idle");
    setShakeCard(true);
    setTimeout(() => setShakeCard(false), 450);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setInfoMessage("");

    if (mode === "signin") {
      if (!values.email.trim() || !values.password) {
        triggerError("Enter your email address and password to sign in.");
        return;
      }
      setStatus("loading");
      try {
        const session = await signIn({ email: values.email.trim(), password: values.password });
        setRememberedEmail(rememberMe ? values.email.trim() : "");
        setStatus("success");
        const name = session?.fullName || session?.user?.fullName || "back";
        notify.success(`Welcome ${name}! Signed in successfully.`);
        const perms = session?.permissions || session?.user?.permissions || [];
        const roles = session?.roles || session?.user?.roles || [];
        const deptCode = String(session?.departmentCode || session?.user?.departmentCode || "").toUpperCase();
        const hasHr = perms.includes("*") || perms.some((p) => p.startsWith("hr.") || p === "employees.manage");
        const isSales =
          !hasHr &&
          (roles.some((r) => r.startsWith("SALES")) ||
            perms.some((p) => p.startsWith("sales.")) ||
            deptCode === "SALES");
        setTimeout(() => router.replace(hasHr ? "/hr/dashboard" : isSales ? "/sales/dashboard" : "/dashboard"), 450);
      } catch (err) {
        triggerError(err.message || "Invalid email or password.");
      }
      return;
    }

    if (mode === "forgot") {
      if (!values.email.trim() || !values.email.includes("@")) {
        triggerError("Enter a valid work email address.");
        return;
      }
      setStatus("loading");
      try {
        await requestPasswordReset(values.email.trim());
        setStatus("success");
        const resetMsg = "If an active account exists for this email, a secure password reset link has been sent. Please check your inbox.";
        setInfoMessage(resetMsg);
        notify.info("Password reset link sent if account exists.");
      } catch (err) {
        triggerError(err.message || "Unable to send the reset email. Please try again later.");
      }
      return;
    }

    if (mode === "reset") {
      if (!values.newPassword || values.newPassword.trim().length < 8) {
        triggerError("Password must be at least 8 characters.");
        return;
      }
      if (values.newPassword !== values.confirmPassword) {
        triggerError("Passwords do not match.");
        return;
      }
      const token = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("token") : null;
      if (!token) {
        triggerError("This password reset link is missing or invalid. Request a new reset link.");
        return;
      }
      setStatus("loading");
      try {
        await confirmPasswordReset(token, values.newPassword);
        setStatus("success");
        setInfoMessage("Your password has been updated successfully. You can now sign in with your new password.");
        notify.success("Password updated successfully.");
      } catch (err) {
        triggerError(err.message || "This reset link is invalid or expired. Request a new one.");
      }
      return;
    }

    if (mode === "invite") {
      const token = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("token") : null;
      if (!token) {
        triggerError("This invitation link is missing or invalid. Ask your administrator to send a new invitation.");
        return;
      }
      if (inviteStatus && !inviteStatus.valid) {
        triggerError(inviteStatus.message || "This invitation is no longer valid.");
        return;
      }
      if (!values.password || values.password.trim().length < 8) {
        triggerError("Password must be at least 8 characters.");
        return;
      }
      if (values.password !== values.confirmPassword) {
        triggerError("Passwords do not match.");
        return;
      }
      setStatus("loading");
      try {
        await acceptEmployeeInvitation(token, values.password);
        setStatus("success");
        setInfoMessage("Your account is activated! Redirecting to login...");
        notify.success("Account activated! Redirecting to login...");
        setTimeout(() => router.push("/"), 1500);
      } catch (err) {
        triggerError(err.message || "This invitation is invalid or expired. Ask HR to resend it.");
      }
    }
  }

  const config = MODE_CONFIG[mode];
  const isPasswordActive = PASSWORD_FIELDS.has(focusedField);

  if (mode === "forgot" || mode === "reset") {
    return (
      <main className="auth-flow-page">
        <div className="auth-flow-brand">
          <BrandLogoMark size={42} />
          <strong>MFG ERP</strong>
          <span>Employee Management Portal</span>
        </div>

        <section className="auth-flow-card">
          <div className="auth-flow-badge">
            <span className="auth-flow-badge-dot" />
            {mode === "reset" ? "SECURE PASSWORD SETUP" : "ACCOUNT RECOVERY"}
          </div>

          <div className="auth-flow-heading">
            <h1>{mode === "reset" ? "Set Password" : "Forgot Password"}</h1>
            <p>
              {mode === "reset"
                ? "Create a new password for your first-time login."
                : "Enter your registered work email to receive password reset assistance."}
            </p>
          </div>

          <form className="auth-flow-form" onSubmit={handleSubmit} noValidate>
            {config.fields.map((field) => (
              <FormField
                key={field.id}
                id={field.id}
                label={field.label}
                type={field.type}
                value={values[field.name]}
                placeholder={field.placeholder}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                focused={focusedField === field.name}
                onChange={(val) => updateField(field.name, val)}
                onFocus={() => {
                  setFocusedField(field.name);
                  setError("");
                }}
                onBlur={() => setFocusedField("")}
                showPasswordToggle={Boolean(field.showPasswordToggle)}
                passwordVisible={showPassword}
                onTogglePassword={() => setShowPassword((v) => !v)}
              />
            ))}

            {mode === "reset" && (
              <div className="password-requirements">
                <strong>Password requirements</strong>
                <ul>
                  <li>At least 14 characters long</li>
                  <li>Include at least one uppercase and lowercase letter</li>
                  <li>Include at least one number (0–9)</li>
                  <li>Include at least one special symbol</li>
                  <li>Both passwords must match</li>
                </ul>
              </div>
            )}

            {error && <p className="auth-feedback auth-feedback-error" role="alert">{error}</p>}
            {infoMessage && <p className="auth-feedback auth-feedback-info" role="status">{infoMessage}</p>}

            <button
              type="submit"
              disabled={status === "loading" || status === "success"}
              className="auth-flow-submit"
            >
              {status === "idle" && (mode === "reset" ? "Set Password" : "Send Reset Link")}
              {status === "loading" && "Please wait…"}
              {status === "success" && (mode === "reset" ? "Password Updated" : "Request Submitted")}
            </button>
          </form>

          <div className="auth-flow-footer">
            <span>Authorized company employees only.</span>
            <button type="button" onClick={() => switchMode("signin")}>Back to Sign In</button>
          </div>
        </section>

        <footer className="auth-flow-page-footer">
          © 2026 MFG ERP. All rights reserved.
        </footer>
      </main>
    );
  }

  return (
    <main className="auth-viewport">
      {/* Desktop Left Brand Panel (exact match to v1.mp4) */}
      <section className="auth-left-panel">
        <div className="left-ambient-glow" aria-hidden="true" />
        <header className="left-brand-header">
          <a
            href="/"
            className="left-brand-link"
            onClick={(e) => {
              e.preventDefault();
              switchMode("signin");
            }}
          >
            <BrandLogoMark size={44} />
            <span className="left-brand-wordmark">MFG ERP</span>
          </a>
        </header>

        <div className="left-hero-copy">
          <h1>Welcome back.</h1>
          <p>
            Plan, produce and deliver from one
            <br />
            connected manufacturing workspace.
          </p>
        </div>

        <div className="left-illustration-stage" key={`art-${mode}`}>
          {config.illustration === "shield" ? (
            <SecurityShieldArt active={isPasswordActive} revealed={showPassword} />
          ) : (
            <EnvelopeArt />
          )}
        </div>
      </section>

      {/* Mobile Top Hero Header (exact match to v3.mp4) */}
      <header className="mobile-hero-header">
        <div className="mobile-hero-sheen" aria-hidden="true" />
        <div className="mobile-header-top">
          <BrandLogoMark size={34} />
          <span className="mobile-header-wordmark">MFG ERP</span>
          {isPasswordActive && !showPassword && (
            <span className="mobile-header-shield" aria-hidden="true">
              <SecurityShieldArt active revealed={false} />
            </span>
          )}
          {showPassword && (
            <span className="mobile-header-wave" aria-hidden="true">
              <AnimatedWaveLoader />
            </span>
          )}
        </div>
        <div className="mobile-hero-copy">
          <h1>Welcome back.</h1>
          <p>
            Plan, produce and deliver from one
            <br />
            connected manufacturing workspace.
          </p>
        </div>
      </header>

      {/* Right Panel (Desktop Card) / Bottom Sheet (Mobile) */}
      <section className="auth-right-panel">
        <div key={cardKey} className={`auth-card ${shakeCard ? "auth-card-shake" : ""}`}>
          <div className="auth-card-header">
            <h2>{config.title}</h2>
            <p className="desktop-subtitle">{config.subtitle}</p>
            <p className="mobile-subtitle">{config.mobileSubtitle}</p>
          </div>

          <form className="auth-card-form" onSubmit={handleSubmit} noValidate>
            {config.fields.map((field) => (
              <FormField
                key={field.id}
                id={field.id}
                label={field.label}
                type={field.type}
                value={values[field.name]}
                placeholder={field.placeholder}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                focused={focusedField === field.name}
                onChange={(val) => updateField(field.name, val)}
                onFocus={() => {
                  setFocusedField(field.name);
                  setError("");
                }}
                onBlur={() => setFocusedField("")}
                showPasswordToggle={Boolean(field.showPasswordToggle)}
                passwordVisible={showPassword}
                onTogglePassword={() => setShowPassword((v) => !v)}
              />
            ))}

            {mode === "signin" && (
              <div className="field-aux-row">
                <label className="remember-check">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => switchMode("forgot")}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {error && (
              <p className="auth-feedback auth-feedback-error" role="alert">
                {error}
              </p>
            )}

            {infoMessage && (
              <p className="auth-feedback auth-feedback-info" role="status">
                {infoMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={status === "loading" || status === "success"}
              className={`auth-primary-btn ${
                status === "loading" ? "auth-primary-btn-loading" : ""
              } ${status === "success" ? "auth-primary-btn-success" : ""}`}
            >
              <span className="btn-top-highlight" aria-hidden="true" />
              {status === "idle" && <span>{config.buttonText}</span>}
              {status === "loading" && (
                <span className="btn-loading-content">
                  <span className="desktop-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="mobile-wave">
                    <AnimatedWaveLoader />
                  </span>
                </span>
              )}
              {status === "success" && (
                <span className="btn-success-content">
                  <AnimatedCheckIcon />
                  <span className="desktop-success-label">{config.successButtonText}</span>
                </span>
              )}
            </button>
          </form>

          {status === "success" && mode === "signin" && (
            <p className="success-redirect-msg">Signed in. Opening your workspace…</p>
          )}

          <div className="auth-card-footer">
            {mode === "signin" ? (
              <>
                <span className="desktop-footer-note">{config.footerNote}</span>
                <button
                  type="button"
                  className="inline-link-btn mobile-invite-link"
                  onClick={() => switchMode("invite")}
                >
                  New employee? Accept invitation
                </button>
              </>
            ) : (
              <span>
                {config.footerNote} {mode !== "forgot" && "· "}
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => switchMode("signin")}
                >
                  Back to sign in
                </button>
              </span>
            )}
          </div>
        </div>

        <footer className="mobile-bottom-footer">Secured by MFG ERP · SSO ready</footer>
      </section>
    </main>
  );
}
