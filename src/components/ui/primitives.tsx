"use client";

import React from "react";
import {
  CheckCircle,
  WarningCircle,
  XCircle,
  BookOpenText,
  Info,
} from "@phosphor-icons/react";

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
}

export function Card({
  className,
  interactive = false,
  padding = "md",
  children,
  ...props
}: CardProps) {
  const padClass =
    padding === "none"
      ? ""
      : padding === "sm"
        ? "p-4"
        : padding === "lg"
          ? "p-7 sm:p-9"
          : "p-6";

  return (
    <div
      className={cx(
        "rounded-xl border border-border-hairline bg-surface",
        padClass,
        interactive && "basti-card-interactive",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  const variantClasses = {
    primary:
      "bg-cta-bg text-cta-fg border border-transparent hover:bg-cta-hover active:scale-[0.98]",
    secondary:
      "bg-surface text-ink border border-border-hairline hover:border-border-strong hover:bg-surface-subtle active:scale-[0.98]",
    ghost:
      "bg-transparent text-ink-muted border border-transparent hover:text-ink hover:bg-surface-subtle",
    danger:
      "bg-missed-bg text-missed-fg border border-border-hairline hover:opacity-90 active:scale-[0.98]",
  };

  const sizeClasses = {
    sm: "px-3 py-1.5 text-xs gap-1.5",
    md: "px-4 py-2 text-sm gap-2",
    lg: "px-5 py-2.5 text-sm gap-2",
  };

  return (
    <button
      type={type}
      className={cx(
        "inline-flex items-center justify-center rounded-md font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    />
  );
}

export type StatusPillTone =
  | "recalled"
  | "partial"
  | "missed"
  | "citation"
  | "neutral"
  | "unverified";

export interface StatusPillProps {
  tone: StatusPillTone;
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

export function StatusPill({
  tone,
  children,
  icon,
  className,
}: StatusPillProps) {
  const toneStyles: Record<StatusPillTone, string> = {
    recalled: "bg-recalled-bg text-recalled-fg",
    partial: "bg-partial-bg text-partial-fg",
    missed: "bg-missed-bg text-missed-fg",
    citation: "bg-citation-bg text-citation-fg",
    unverified: "bg-partial-bg text-partial-fg",
    neutral: "bg-surface-subtle text-ink-muted",
  };

  const defaultIcon = () => {
    switch (tone) {
      case "recalled":
        return <CheckCircle weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case "partial":
      case "unverified":
        return <WarningCircle weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case "missed":
        return <XCircle weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      case "citation":
        return <BookOpenText weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
      default:
        return null;
    }
  };

  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em]",
        toneStyles[tone],
        className
      )}
    >
      {icon !== undefined ? icon : defaultIcon()}
      <span>{children}</span>
    </span>
  );
}

export function Kbd({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <kbd className={cx("basti-kbd", className)}>{children}</kbd>;
}

export function ProgressBar({
  value,
  max = 100,
  label,
}: {
  value: number;
  max?: number;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle"
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? "Progress"}
    >
      <div
        className="h-full rounded-full bg-ink transition-[width] duration-300 ease-out"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function AlertBanner({
  tone,
  title,
  description,
  action,
}: {
  tone: "warning" | "error" | "info" | "success";
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  const styles = {
    warning: "bg-partial-bg text-partial-fg border-border-hairline",
    error: "bg-missed-bg text-missed-fg border-border-hairline",
    info: "bg-citation-bg text-citation-fg border-border-hairline",
    success: "bg-recalled-bg text-recalled-fg border-border-hairline",
  };

  const Icon =
    tone === "error"
      ? XCircle
      : tone === "warning"
        ? WarningCircle
        : tone === "success"
          ? CheckCircle
          : Info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        styles[tone]
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon weight="bold" className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5 text-sm">
          <p className="font-medium">{title}</p>
          {description && <p className="opacity-90">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card padding="lg" className="text-center">
      <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-border-hairline bg-canvas text-ink-muted">
        {icon}
      </div>
      <h2 className="font-editorial text-xl font-medium text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">{description}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </Card>
  );
}
