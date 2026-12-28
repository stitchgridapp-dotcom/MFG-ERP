"use client";

import { AnimatedEyeIcon } from "@/components/AuthIllustrations";

export default function FormField({
  id,
  label,
  type = "text",
  value,
  placeholder,
  autoComplete,
  inputMode,
  focused,
  onChange,
  onFocus,
  onBlur,
  showPasswordToggle = false,
  passwordVisible = false,
  onTogglePassword
}) {
  const resolvedType = showPasswordToggle
    ? passwordVisible
      ? "text"
      : "password"
    : type;

  return (
    <div className="field-group">
      <label htmlFor={id}>{label}</label>
      <div className={`field-shell ${focused ? "field-shell-focused" : ""}`}>
        <input
          id={id}
          type={resolvedType}
          autoComplete={autoComplete}
          inputMode={inputMode}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
        />
        {showPasswordToggle && (
          <button
            type="button"
            className="eye-toggle-btn"
            aria-label={passwordVisible ? "Hide password" : "Show password"}
            onClick={onTogglePassword}
          >
            <AnimatedEyeIcon visible={passwordVisible} />
          </button>
        )}
      </div>
    </div>
  );
}
