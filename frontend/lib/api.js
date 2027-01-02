export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1";
const API_BASE = API_BASE_URL;

import { supabase } from "@/lib/supabase";

const SESSION_KEY = "mfg-erp-session";
const REMEMBER_KEY = "mfg-erp-remembered-email";

export function getSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(session) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(SESSION_KEY);
}

export function getRememberedEmail() {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(REMEMBER_KEY) || "";
  } catch {
    return "";
  }
}

export function setRememberedEmail(email) {
  if (typeof window === "undefined") return;
  if (email) {
    localStorage.setItem(REMEMBER_KEY, email);
  } else {
    localStorage.removeItem(REMEMBER_KEY);
  }
}

let refreshPromise = null;

export async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const session = getSession();
    if (!session?.refreshToken) {
      throw new Error("No refresh token available");
    }

    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken })
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok || payload.success !== true || !payload.data?.accessToken) {
      if (res.status === 401 || res.status === 403) {
        clearSession();
      }
      const err = new Error(payload.message || "Session expired. Please sign in again.");
      err.status = res.status;
      throw err;
    }

    const nextSession = {
      accessToken: payload.data.accessToken,
      refreshToken: payload.data.refreshToken,
      tokenType: payload.data.tokenType || "Bearer",
      expiresIn: payload.data.expiresIn,
      user: payload.data.user
    };
    setSession(nextSession);
    return nextSession;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function loginRequest({ email, password }) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password })
  });

  const payload = await res.json().catch(() => ({}));
  if (
    !res.ok ||
    payload.success !== true ||
    !payload.data?.accessToken ||
    !payload.data?.refreshToken
  ) {
    throw new Error(
      payload.message ||
        payload.error?.message ||
        "Invalid email or password. Please try again."
    );
  }

  const session = {
    accessToken: payload.data.accessToken,
    refreshToken: payload.data.refreshToken,
    tokenType: payload.data.tokenType || "Bearer",
    expiresIn: payload.data.expiresIn,
    user: payload.data.user
  };
  setSession(session);
  return session;
}

export async function requestPasswordReset(email) {
  return apiFetch('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
}

export async function confirmPasswordReset(token, password) {
  return apiFetch('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) });
}

export async function validateInvitationToken(token) {
  return apiFetch(`/auth/invitation-status?token=${encodeURIComponent(token)}`);
}

export async function acceptEmployeeInvitation(token, password) {
  return apiFetch('/auth/accept-invite', { method: 'POST', body: JSON.stringify({ token, password }) });
}

export async function logoutRequest() {
  const session = getSession();
  const refreshToken = session?.refreshToken;
  clearSession();

  if (!refreshToken) return;
  await fetch(`${API_BASE}/auth/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
    keepalive: true
  }).catch(() => {});
}

export async function apiFetch(path, options = {}) {
  const session = getSession();
  const { data: { session: supabaseSession } } = await supabase.auth.getSession();
  const accessToken = session?.accessToken || supabaseSession?.access_token;
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  if (res.status === 401 && !supabaseSession && session?.refreshToken && !options._retried) {
    const refreshed = await refreshAccessToken();
    headers.set("Authorization", `${refreshed.tokenType || "Bearer"} ${refreshed.accessToken}`);
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      _retried: true
    });
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.success === false) {
    const err = new Error(payload.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }

  return payload.data !== undefined ? payload.data : payload;
}
