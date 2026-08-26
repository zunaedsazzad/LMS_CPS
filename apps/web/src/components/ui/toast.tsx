"use client";

import { CheckCircle2, Info, TriangleAlert, X, XCircle } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error" | "warning" | "info";

interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastContextValue {
  add: (tone: ToastTone, message: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

/**
 * Throws rather than returning a no-op: a component that thinks it reported an
 * error but silently dropped it is worse than one that fails at mount.
 */
export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}

const TONE: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: {
    icon: CheckCircle2,
    className: "border-status-success-border bg-status-success-soft text-status-success-foreground",
  },
  error: {
    icon: XCircle,
    className: "border-status-danger-border bg-status-danger-soft text-status-danger-foreground",
  },
  warning: {
    icon: TriangleAlert,
    className: "border-status-warning-border bg-status-warning-soft text-status-warning-foreground",
  },
  info: {
    icon: Info,
    className: "border-status-info-border bg-status-info-soft text-status-info-foreground",
  },
};

const DISMISS_AFTER_MS = 5000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  // A plain counter, not Date.now(): two toasts raised in the same millisecond
  // would collide on a timestamp key and React would drop one.
  const nextId = React.useRef(0);

  const dismiss = React.useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const add = React.useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current++;
      setToasts((current) => [...current, { id, tone, message }]);
      window.setTimeout(() => dismiss(id), DISMISS_AFTER_MS);
    },
    [dismiss],
  );

  const value = React.useMemo(() => ({ add }), [add]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-100 flex flex-col items-center gap-2 p-4 sm:items-end"
      >
        {toasts.map((toast) => {
          const { icon: Icon, className } = TONE[toast.tone];
          return (
            <div
              key={toast.id}
              role="alert"
              className={cn(
                "anim-fade-up pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-lg",
                className,
              )}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="min-w-0 flex-1 text-sm leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss"
                className="shrink-0 cursor-pointer rounded transition-opacity hover:opacity-70"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
