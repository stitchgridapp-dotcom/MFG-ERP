"use client";

import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { AlertTriangle, Check, Info, Loader2, X } from "lucide-react";

export default function GlobalToaster() {
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <Toaster
      position={isDesktop ? "top-right" : "bottom-center"}
      offset={isDesktop ? { top: 20, right: 20 } : { bottom: 84, left: 14, right: 14 }}
      mobileOffset={{ bottom: 84, left: 14, right: 14 }}
      duration={4000}
      visibleToasts={4}
      expand
      closeButton
      gap={10}
      style={{ zIndex: 99999 }}
      toastOptions={{
        classNames: {
          toast: "mfg-toast",
          title: "mfg-toast-title",
          description: "mfg-toast-desc",
          closeButton: "mfg-toast-close",
          success: "mfg-toast-success",
          error: "mfg-toast-error",
          warning: "mfg-toast-warning",
          info: "mfg-toast-info",
        },
      }}
      icons={{
        success: (
          <span className="mfg-toast-badge mfg-toast-badge-success">
            <Check size={13} strokeWidth={3} />
          </span>
        ),
        error: (
          <span className="mfg-toast-badge mfg-toast-badge-error">
            <X size={13} strokeWidth={3} />
          </span>
        ),
        warning: (
          <span className="mfg-toast-badge mfg-toast-badge-warning">
            <AlertTriangle size={12} strokeWidth={2.6} />
          </span>
        ),
        info: (
          <span className="mfg-toast-badge mfg-toast-badge-info">
            <Info size={13} strokeWidth={2.6} />
          </span>
        ),
        loading: (
          <span className="mfg-toast-badge mfg-toast-badge-info">
            <Loader2 size={13} className="mfg-toast-spin" />
          </span>
        ),
      }}
    />
  );
}
