import type { ReactNode } from "react";
import { Icon } from "./Icon";

/** Every screen handles loading, empty, error and success. These are the shared looks. */

export function LoadingState({ label = "Loading…", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-16 animate-pulse rounded-lg bg-border" />
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border-strong bg-surface p-6 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-ink-muted">{children}</div>}
    </div>
  );
}

/** `icon` adds the warning sign used on customer screens. */
export function ErrorState({ title, children, icon = false }: { title: string; children?: ReactNode; icon?: boolean }) {
  return (
    <div role="alert" className="flex gap-2 rounded-lg border border-danger-600/30 bg-danger-50 p-4 text-danger-700">
      {icon && <Icon name="alert" className="mt-0.5" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1">{children}</div>}
      </div>
    </div>
  );
}
