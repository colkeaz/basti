"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sun,
  Moon,
  BookOpen,
} from "@phosphor-icons/react";

const NAV_ITEMS = [
  { href: "/", label: "Today" },
  { href: "/library", label: "Courses" },
  { href: "/settings", label: "Settings" },
] as const;

export function NavHeader() {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");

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
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-0">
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
