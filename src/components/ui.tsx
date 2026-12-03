"use client";

import { ConvexError } from "convex/values";
import { BadgeCheck, Check, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const CATEGORIES = ["power tools", "hand tools", "garden", "kitchen", "camping", "cleaning", "ladders", "other"];
export const CONDITIONS = ["like new", "good", "fair", "worn"];

export function errorText(e: unknown) {
  if (e instanceof ConvexError) return String(e.data);
  return "Something went wrong. Please try again.";
}

/* ---------------------------------------------------------------- toasts */
type Toast = { id: number; text: string; tone: "ok" | "bad" };
const ToastCtx = createContext<(text: string, tone?: "ok" | "bad") => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const push = useCallback((text: string, tone: "ok" | "bad" = "ok") => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            style={{ animation: "toast-in .25s ease-out both" }}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 text-sm font-medium shadow-lg ${
              t.tone === "ok" ? "bg-navy text-paper" : "bg-bad text-white"
            }`}
          >
            {t.tone === "ok" ? <Check size={16} className="text-peri" /> : <X size={16} />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Runs a mutation: disables while busy, shows the server's message on failure, toasts on success. */
export function useRun() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (success) toast(success);
      return true;
    } catch (e) {
      const msg = errorText(e);
      setError(msg);
      toast(msg, "bad");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, setError };
}

/* ---------------------------------------------------------------- dialog */
export function Dialog({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  // Portal to <body>: an animated (transformed) ancestor would otherwise trap position:fixed.
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-navy/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`rise max-h-[92vh] w-full overflow-y-auto bg-white shadow-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="display text-2xl text-navy">{title}</h2>
          <button onClick={onClose} className="btn-quiet -mr-2" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------------- small pieces */
export function ago(ms: number) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export function fmtDate(iso: string, withYear = false) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

export function dayCount(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
}

export const todayIso = () => new Date().toISOString().slice(0, 10);

const STATUS: Record<string, [string, string]> = {
  requested: ["Pending", "bg-warn-bg text-warn"],
  approved: ["Approved", "bg-ok-bg text-ok"],
  active: ["On loan", "bg-mist text-indigo"],
  declined: ["Declined", "bg-line/70 text-muted"],
  cancelled: ["Cancelled", "bg-line/70 text-muted"],
  returned: ["Returned", "bg-peri-2 text-navy"],
  overdue: ["Overdue", "bg-bad-bg text-bad"],
};

export function StatusBadge({ status }: { status: string }) {
  const [label, cls] = STATUS[status] ?? [status, "bg-mist text-muted"];
  return (
    <span className={`pill ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

export function Availability({ available }: { available: boolean }) {
  return available ? (
    <span className="pill bg-ok-bg text-ok">
      <span className="h-1.5 w-1.5 rounded-full bg-current" /> Available
    </span>
  ) : (
    <span className="pill bg-warn-bg text-warn">
      <span className="h-1.5 w-1.5 rounded-full bg-current" /> On loan
    </span>
  );
}

export function TrustedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className="pill bg-indigo px-2 py-0.5 text-[11px] text-white" title="Verified by a LendLoop admin">
      <BadgeCheck size={12} />
      {!compact && "Trusted Lender"}
    </span>
  );
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  const tones = ["bg-indigo text-white", "bg-navy text-peri", "bg-peri text-navy", "bg-cream text-navy"];
  const tone = tones[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % tones.length];
  return (
    <span style={{ width: size, height: size, fontSize: size * 0.42 }} className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${tone}`}>
      {initial}
    </span>
  );
}

export function ErrorLine({ error }: { error: string | null }) {
  return error ? <p className="mt-2 text-sm font-medium text-bad">{error}</p> : null;
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-mist text-indigo">{icon}</span>
      <p className="display text-2xl text-navy">{title}</p>
      {children && <p className="mt-2 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-24 animate-pulse bg-mist/70" />
      ))}
    </div>
  );
}
