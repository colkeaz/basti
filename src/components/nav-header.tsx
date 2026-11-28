"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheck,
  CloudWarning,
  Sun,
  Moon,
  BookOpen,
} from "@phosphor-icons/react";
import type { PrivacyScope } from "@/components/types";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard" },
  { href: "/discover", label: "Discover" },
  { href: "/library", label: "Library" },
] as const;

export const PRIVACY_MODE_EVENT = "basti:privacy-mode-changed";
const PRIVACY_STORAGE_KEY = "basti-privacy-scope";

export function setGlobalPrivacyMode(scope: PrivacyScope) {
  try {
    localStorage.setItem(PRIVACY_STORAGE_KEY, scope);
    window.dispatchEvent(new CustomEvent(PRIVACY_MODE_EVENT, { detail: scope }));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function NavHeader() {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [privacyScope, setPrivacyScope] = useState<PrivacyScope>("local");

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");

    try {
      const savedScope = localStorage.getItem(PRIVACY_STORAGE_KEY);
      if (savedScope === "external" || savedScope === "local") {
        setPrivacyScope(savedScope);
      }
    } catch {
      // default local
    }

    const handlePrivacyChange = (event: Event) => {
      const custom = event as CustomEvent<PrivacyScope>;
      if (custom.detail === "external" || custom.detail === "local") {
        setPrivacyScope(custom.detail);
      }
    };

    window.addEventListener(PRIVACY_MODE_EVENT, handlePrivacyChange);
    return () => {
      window.removeEventListener(PRIVACY_MODE_EVENT, handlePrivacyChange);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("basti-theme", next);
    } catch {
      // ignore
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border-hairline bg-canvas/90 backdrop-blur-sm">
      <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-0">
        <div className="flex min-w-0 items-center gap-3 sm:gap-6">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 text-ink transition-opacity hover:opacity-80 sm:gap-2"
          >
            <BookOpen weight="bold" className="h-5 w-5" aria-hidden="true" />
            <span className="font-editorial text-lg font-semibold tracking-tight sm:text-xl">
              Basti
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-0.5 sm:gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-md px-2 py-1 text-xs transition-colors sm:px-3 sm:py-1.5 sm:text-sm ${
                    active
                      ? "border border-border-hairline bg-surface font-medium text-ink"
                      : "border border-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <span
            role="status"
            aria-live="polite"
            title={
              privacyScope === "local"
                ? "All documents, local models, and reviews stay on this machine."
                : "Opt-in external LLM synthesis used for the active reviewer."
            }
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.05em] ${
              privacyScope === "local"
                ? "bg-recalled-bg text-recalled-fg"
                : "bg-partial-bg text-partial-fg"
            }`}
          >
            {privacyScope === "local" ? (
              <>
                <ShieldCheck weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>100% Local</span>
              </>
            ) : (
              <>
                <CloudWarning weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>External LLM</span>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
            }
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-hairline bg-surface text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
          >
            {theme === "dark" ? (
              <Sun weight="bold" className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon weight="bold" className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
