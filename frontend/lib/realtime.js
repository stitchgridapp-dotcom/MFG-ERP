"use client";

import { io } from "socket.io-client";
import { API_BASE_URL, getSession } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { notify } from "@/lib/toast";

let socket = null;
const seenEvents = new Map();

function getSocketOrigin() {
  return API_BASE_URL.replace(/\/api\/v\d+\/?$/, "");
}

function isDuplicateEvent(eventName, payload) {
  const key = `${eventName}:${payload?.taskId || payload?.leaveId || payload?.reportId || payload?.logId || payload?.timestamp || ""}`;
  const now = Date.now();
  const prev = seenEvents.get(key);
  if (prev && now - prev < 1500) return true;
  seenEvents.set(key, now);
  if (seenEvents.size > 100) {
    const oldest = seenEvents.keys().next().value;
    if (oldest) seenEvents.delete(oldest);
  }
  return false;
}

function dispatchRealtime(eventName, payload) {
  if (typeof window === "undefined") return;
  if (isDuplicateEvent(eventName, payload)) return;
  window.dispatchEvent(new CustomEvent("mfg-realtime", { detail: { event: eventName, payload } }));
}

export async function connectRealtime() {
  if (typeof window === "undefined") return null;

  const { data: { session: supabaseSession } } = await supabase.auth.getSession();
  const legacy = getSession();
  const token = supabaseSession?.access_token || legacy?.accessToken;
  if (!token) return null;

  if (socket && socket.connected) return socket;
  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }

  socket = io(getSocketOrigin(), {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 8000,
  });

  const forwardedEvents = [
    "hr:task:changed",
    "hr:work-report:reviewed",
    "hr:leave:changed",
    "hr:employee:changed",
    "sales:daily-work-log:changed",
    "sales:data:changed",
  ];

  forwardedEvents.forEach((evt) => {
    socket.on(evt, (payload) => dispatchRealtime(evt, payload));
  });

  socket.on("notification:new", (payload) => {
    dispatchRealtime("notification:new", payload);
    if (payload?.title) {
      notify.info(payload.message ? `${payload.title}: ${payload.message}` : payload.title);
    }
  });

  return socket;
}

export function disconnectRealtime() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
