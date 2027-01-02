"use client";

import { toast } from "sonner";

function normalizeMessage(msg, fallback) {
  if (typeof msg === "string" && msg.trim()) return msg.trim();
  if (msg && typeof msg === "object" && typeof msg.message === "string" && msg.message.trim()) {
    return msg.message.trim();
  }
  return fallback;
}

function buildId(type, message, customId) {
  if (customId) return customId;
  return `${type}:${String(message).slice(0, 140)}`;
}

export const notify = {
  success(message, options = {}) {
    const text = normalizeMessage(message, "Action completed successfully.");
    return toast.success(text, {
      duration: 4000,
      ...options,
      id: buildId("success", text, options.id),
    });
  },

  error(message, options = {}) {
    const text = normalizeMessage(message, "Something went wrong. Please try again.");
    return toast.error(text, {
      duration: 4500,
      ...options,
      id: buildId("error", text, options.id),
    });
  },

  warning(message, options = {}) {
    const text = normalizeMessage(message, "Please check your inputs.");
    return toast.warning(text, {
      duration: 4200,
      ...options,
      id: buildId("warning", text, options.id),
    });
  },

  info(message, options = {}) {
    const text = normalizeMessage(message, "Information updated.");
    return toast.info(text, {
      duration: 3800,
      ...options,
      id: buildId("info", text, options.id),
    });
  },

  loading(message, options = {}) {
    const text = normalizeMessage(message, "Processing...");
    return toast.loading(text, {
      ...options,
      id: buildId("loading", text, options.id),
    });
  },

  dismiss(id) {
    toast.dismiss(id);
  },

  promise(promise, messages, options = {}) {
    return toast.promise(promise, messages, options);
  },
};

export { toast };
