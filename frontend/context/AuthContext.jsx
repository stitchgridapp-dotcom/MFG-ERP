"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { API_BASE_URL, clearSession, getSession, loginRequest, logoutRequest, refreshAccessToken, setSession } from "@/lib/api";
import { hasPermission as checkPermission } from "@/lib/auth";
import { notify } from "@/lib/toast";
import { connectRealtime, disconnectRealtime } from "@/lib/realtime";

const AuthContext = createContext(null);

async function loadErpProfile(accessToken) {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true || !payload.data?.id) {
    throw new Error(payload.message || "Your Supabase account is not linked to an active MFG ERP employee profile.");
  }
  return payload.data;
}

export function AuthProvider({ children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const initialize = async () => {
      const legacy = getSession();
      if (legacy?.accessToken) {
        try {
          const freshProfile = await loadErpProfile(legacy.accessToken);
          setSession({ ...legacy, user: freshProfile });
          if (alive) setUser(freshProfile);
          if (alive) setLoading(false);
          return;
        } catch {
          try {
            const refreshed = await refreshAccessToken();
            if (alive) setUser(refreshed.user);
            if (alive) setLoading(false);
            return;
          } catch {
            clearSession();
          }
        }
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        try {
          const profile = await loadErpProfile(session.access_token);
          if (alive) setUser(profile);
        } catch {
          await supabase.auth.signOut();
          if (alive) setUser(null);
        }
      } else if (alive) {
        setUser(null);
      }
      if (alive) setLoading(false);
    };

    initialize();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!alive) return;
      if (!session?.access_token) {
        if (!getSession()?.accessToken) {
          setUser(null);
        }
        return;
      }
      try {
        clearSession();
        const profile = await loadErpProfile(session.access_token);
        if (alive) setUser(profile);
      } catch {
        await supabase.auth.signOut();
        if (alive) setUser(null);
      }
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async ({ email, password }) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password
    });
    if (!error && data.session?.access_token) {
      try {
        clearSession();
        const profile = await loadErpProfile(data.session.access_token);
        setUser(profile);
        return profile;
      } catch (profileErr) {
        await supabase.auth.signOut();
        throw profileErr;
      }
    }

    // Transitional fallback keeps existing employees working until their
    // Supabase identities have been provisioned and linked to ERP profiles.
    try {
      await supabase.auth.signOut().catch(() => null);
      const legacySession = await loginRequest({ email, password });
      setUser(legacySession.user);
      return legacySession.user;
    } catch (legacyErr) {
      if (error && /uses supabase authentication/i.test(legacyErr?.message || "")) {
        throw new Error("Invalid email or password.");
      }
      throw legacyErr;
    }
  }, []);

  const signOut = useCallback(async () => {
    disconnectRealtime();
    await supabase.auth.signOut();
    await logoutRequest();
    setUser(null);
    notify.info("You have been logged out.");
    router.replace("/");
  }, [router]);

  useEffect(() => {
    if (user) {
      void connectRealtime();
    } else {
      disconnectRealtime();
    }
  }, [user]);

  const hasPermission = useCallback(
    (code) => checkPermission(user, code),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        signIn,
        signOut,
        hasPermission
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
