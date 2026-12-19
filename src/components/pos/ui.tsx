"use client";

import Image from "next/image";
import { cloneElement, isValidElement, useEffect, useId, useRef } from "react";
import { initials } from "@/lib/pos/select";
import { formatCentavos } from "@/lib/pos/money";
import type { SalesTotals } from "@/lib/pos/types";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Logo({
  height,
  className,
  sizes = "(max-width: 768px) 80vw, 360px",
}: {
  height?: number;
  className?: string;
  sizes?: string;
}) {
  return (
    <Image
      src="/thai-taaras-logo.png"
      alt="Thai Taaras"
      width={1024}
      height={512}
      sizes={sizes}
      className={cn("h-auto w-auto max-w-full object-contain", className)}
      style={height ? { height, width: "auto", maxWidth: "100%" } : undefined}
      preload
    />
  );
}

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · Thai Taaras POS`;
  }, [title]);
}

export function PosButton({
  variant = "primary",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const styles = {
    primary: "bg-violet text-white hover:bg-[#68448a]",
    secondary: "border border-line bg-white text-plum hover:bg-soft",
    ghost: "bg-transparent text-plum hover:bg-soft",
    danger: "border border-magenta/40 bg-white text-magenta hover:bg-[#fff5f8]",
  };
  return (
    <button
      type="button"
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
        styles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function PageIntro({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-wide text-magenta">{eyebrow}</p> : null}
        <h1 className="font-display text-lg font-semibold leading-tight text-plum sm:text-xl">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm leading-5 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-line bg-white p-4", className)}>
      {title ? <h2 className="mb-3 text-sm font-semibold text-plum">{title}</h2> : null}
      {children}
    </section>
  );
}

export function LoadingState({ label = "Loading your workspace…" }: { label?: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-soft px-4 py-10">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        <div className="h-[3px] bg-gold" />
        <div className="flex flex-col items-center gap-4 px-6 py-8 text-center">
          <Logo className="h-auto w-full max-w-[14rem]" sizes="224px" />
          <p className="text-xs font-semibold uppercase tracking-wide text-magenta">Thai Taaras POS</p>
          <p role="status" className="text-sm text-muted">
            {label}
          </p>
          <div className="h-1 w-24 overflow-hidden rounded-full bg-soft" aria-hidden="true">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-violet/70" />
          </div>
        </div>
      </div>
    </main>
  );
}

export function ScreenSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl animate-pulse space-y-4" aria-hidden="true">
      <div className="h-8 w-48 rounded-lg bg-soft" />
      <div className="h-4 w-full max-w-md rounded bg-soft" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-28 rounded-xl bg-soft" />
        <div className="h-28 rounded-xl bg-soft" />
        <div className="h-28 rounded-xl bg-soft sm:col-span-2 lg:col-span-1" />
      </div>
    </div>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-soft px-4 py-8 text-center">
      <p className="font-semibold text-plum">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{message}</p>
    </div>
  );
}

export function ErrorState({
  title = "This could not be loaded",
  message,
  onRetry,
  retryLabel = "Try again",
  onReset,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  onReset?: () => void;
}) {
  return (
    <div role="alert" className="mx-auto flex min-h-[40vh] max-w-lg flex-col items-start justify-center gap-3 px-4">
      <h1 className="font-display text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted">{message}</p>
      <div className="flex flex-wrap gap-2">
        {onRetry ? <PosButton onClick={onRetry}>{retryLabel}</PosButton> : null}
        {onReset ? (
          <PosButton variant="secondary" onClick={onReset}>
            Reset demo data
          </PosButton>
        ) : null}
      </div>
    </div>
  );
}

export function SampleBadge() {
  return (
    <span className="inline-flex items-center rounded bg-soft px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-magenta">
      Sample
    </span>
  );
}

export function StatusText({ children }: { children: React.ReactNode }) {
  return <span className="text-sm font-medium text-plum">{children}</span>;
}

export function TherapistAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  if (photoUrl) {
    return (
      <Image
        src={photoUrl}
        alt=""
        width={44}
        height={44}
        className="h-11 w-11 shrink-0 rounded-full border border-gold/70 object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-plum text-sm font-semibold text-white"
    >
      {initials(name)}
    </span>
  );
}

export function MoneyText({
  sales,
  testId,
}: {
  sales: SalesTotals;
  testId?: string;
}) {
  const zeroCopy = sales.paidTickets === 0 ? "No paid sales" : "Net sales are zero";
  return (
    <span className="inline min-w-0">
      <span data-testid={testId} data-centavos={sales.netCentavos} className="font-semibold text-plum">
        {formatCentavos(sales.netCentavos)}
      </span>
      {sales.status === "zero" ? <span className="text-sm text-muted"> · {zeroCopy}</span> : null}
    </span>
  );
}

export function LowStockText({ value }: { value: number | "unavailable" }) {
  if (value === "unavailable") {
    return (
      <span>
        <span className="font-semibold text-plum">Unavailable</span>
        <span className="text-muted"> · Count not available</span>
      </span>
    );
  }
  return (
    <span>
      Low stock <span className="font-semibold">{value}</span>
    </span>
  );
}

export function Dialog({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("button, [href], input, select, textarea")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-plum/45 p-4 sm:items-center" onMouseDown={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl bg-white p-4 shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="font-display text-lg font-semibold">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
  error,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  error?: string;
}) {
  const id = useId();
  return (
    <label className="block text-sm font-medium text-plum" htmlFor={id}>
      {label}
      <div className="mt-1">{cloneWithId(children, id, error)}</div>
      {hint ? <span className="mt-1 block text-xs font-normal text-muted">{hint}</span> : null}
      {error ? (
        <span className="mt-1 block text-xs font-semibold text-magenta" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}

function cloneWithId(children: React.ReactNode, id: string, error?: string) {
  if (!isValidElement<{ className?: string; id?: string; "aria-invalid"?: boolean }>(children)) return children;
  return cloneElement(children, {
    id,
    "aria-invalid": error ? true : undefined,
    className: cn("pos-input", children.props.className),
  });
}
