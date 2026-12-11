"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  BookOpenText,
  CheckCircle,
  Eye,
  Lightning,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Kbd,
  ProgressBar,
  StatusPill,
} from "@/components/ui/primitives";
import { CitationDrawer } from "@/components/citation-drawer";
import type { ReviewerSetDetail } from "@/components/types";

const RATINGS = [
  { rating: 1 as const, key: "1", label: "Again", tone: "missed" as const },
  { rating: 2 as const, key: "2", label: "Hard", tone: "partial" as const },
  { rating: 3 as const, key: "3", label: "Good", tone: "recalled" as const },
  { rating: 4 as const, key: "4", label: "Easy", tone: "citation" as const },
];

export function ActiveRecallStudio({ detail }: { detail: ReviewerSetDetail }) {
  const explaining = detail.set.methodType === "self_explanation";
  const items = detail.items;
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState("");
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const itemStartedAt = useRef<number>(Date.now());

  const current = items[index];
  const draftKey = current
    ? `basti:recall-draft:${detail.set.id}:${current.id}`
    : "";

  // Restore saved attempt for current prompt (Strict Mode safe: autosave waits for hydratedKey === draftKey)
  useEffect(() => {
    itemStartedAt.current = Date.now();
    if (!draftKey) {
      setHydratedKey(null);
      setRestoredDraft(false);
      return;
    }
    try {
      const saved = localStorage.getItem(draftKey);
      const hasSaved = Boolean(saved && saved.trim().length > 0);
      setAttempt(saved ?? "");
      setRestoredDraft(hasSaved);
    } catch {
      setAttempt("");
      setRestoredDraft(false);
    }
    setHydratedKey(draftKey);
  }, [draftKey]);

  // Autosave attempt only after hydration completes for the active draftKey
  useEffect(() => {
    if (!draftKey || hydratedKey !== draftKey) return;
    try {
      if (attempt.trim()) {
        localStorage.setItem(draftKey, attempt);
      } else {
        localStorage.removeItem(draftKey);
      }
    } catch {
      // ignore
    }
  }, [attempt, draftKey, hydratedKey]);

  const handleGrade = async (rating: 1 | 2 | 3 | 4) => {
    if (!current || submitting) return;
    setSubmitting(true);
    setError(null);
    const durationMs = Math.max(0, Date.now() - itemStartedAt.current);

    try {
      const res = await fetch("/api/study/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studyItemId: current.id,
          rating,
          durationMs,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Failed to record review (${res.status})`
        );
      }
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      setCompletedCount((c) => c + 1);
      setRevealed(false);
      setDrawerOpen(false);
      setRestoredDraft(false);
      setHydratedKey(null);
      setAttempt("");
      setIndex((i) => i + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save your grade."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Keyboard shortcuts: enforce effort-before-reveal (C opens citations only after reveal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "TEXTAREA" || target?.tagName === "INPUT";

      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !revealed && current && (!explaining || attempt.trim())) {
        e.preventDefault();
        setRevealed(true);
        return;
      }

      if (isTyping) return;

      if (e.code === "Space" && !revealed && current && (!explaining || attempt.trim())) {
        e.preventDefault();
        setRevealed(true);
      } else if (
        e.key.toLowerCase() === "c" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        revealed &&
        current
      ) {
        e.preventDefault();
        setDrawerOpen((o) => !o);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void handleGrade(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Lightning weight="bold" className="h-5 w-5" aria-hidden="true" />}
        title="No active-recall prompts in this set"
        description="This reviewer set does not contain any grounded prompts yet. Return to your library to generate an Active Recall reviewer from your uploaded material."
        action={
          <Link
            href="/library"
            className="inline-flex items-center gap-2 rounded-md bg-cta-bg px-4 py-2 text-sm font-medium text-cta-fg transition-colors hover:bg-cta-hover"
          >
            <ArrowLeft weight="bold" className="h-4 w-4" aria-hidden="true" />
            Return to Library
          </Link>
        }
      />
    );
  }

  if (!current) {
    return (
      <Card padding="lg" className="space-y-4 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-recalled-bg text-recalled-fg">
          <CheckCircle weight="bold" className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="font-editorial text-2xl font-medium text-ink">
          Active Recall Session Complete
        </h2>
        <p className="text-sm text-ink-muted">
          You completed{" "}
          <span className="font-mono font-medium text-ink tabular-nums">
            {completedCount}
          </span>{" "}
          grounded retrieval prompts and updated your FSRS intervals.
        </p>
        <div className="pt-2">
          <Button
            variant="secondary"
            onClick={() => {
              setIndex(0);
              setCompletedCount(0);
              setRevealed(false);
              setDrawerOpen(false);
            }}
          >
            <ArrowCounterClockwise
              weight="bold"
              className="h-4 w-4"
              aria-hidden="true"
            />
            Practice Again
          </Button>
        </div>
      </Card>
    );
  }

  const primaryCitation = current.citations[0];

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span className="font-mono tabular-nums">
            Prompt {index + 1} of {items.length}
          </span>
          {revealed ? (
            <span className="inline-flex items-center gap-1.5">
              <Kbd>C</Kbd> Citation Drawer
            </span>
          ) : (
            <span>Source concealed until reveal</span>
          )}
        </div>
        <ProgressBar
          value={index + (revealed ? 1 : 0)}
          max={items.length}
          label="Active recall progress"
        />
      </div>

      {restoredDraft && (
        <AlertBanner
          tone="info"
          title="Recovered your saved retrieval attempt from local storage"
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setAttempt("");
                setRestoredDraft(false);
                try {
                  localStorage.removeItem(draftKey);
                } catch {
                  // ignore
                }
              }}
            >
              Discard Draft
            </Button>
          }
        />
      )}

      {error && (
        <AlertBanner tone="error" title="Review error" description={error} />
      )}

      <Card padding="lg" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">

          <div className="flex items-center gap-2">
            {current.groundingStatus === "unverified" && (
              <StatusPill
                tone="unverified"
                icon={<WarningCircle weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Unverified
              </StatusPill>
            )}

          </div>
        </div>

        <h2 className="font-editorial prose-measure text-2xl font-medium text-ink">
          {current.prompt}
        </h2>

        <div className="space-y-2">
          <label
            htmlFor="active-recall-attempt"
            className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
          >
            {explaining ? "Your explanation" : "Your retrieval attempt"} (autosaved locally)
          </label>
          <textarea
            id="active-recall-attempt"
            rows={4}
            value={attempt}
            onChange={(e) => setAttempt(e.target.value)}
            placeholder="Write your answer from memory before revealing the reference..."
            className="w-full rounded-lg border border-border-control bg-canvas p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
          />
        </div>

        {!revealed ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> or <Kbd>Space</Kbd> to reveal
            </span>
            <Button variant="primary" disabled={explaining && !attempt.trim()} onClick={() => setRevealed(true)}>
              <Eye weight="bold" className="h-4 w-4" aria-hidden="true" />
              Reveal Reference Answer
            </Button>
          </div>
        ) : (
          <div
            aria-live="polite"
            className="basti-flip-surface space-y-5 border-t border-border-hairline pt-5"
          >
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
                {explaining ? "Check your explanation against the source" : "Grounded reference answer"}
              </p>
              {explaining && <p className="text-sm text-ink-muted">Check that you covered the main idea, explained the connection, and used the terminology correctly.</p>}
              <p className="prose-measure text-base leading-relaxed text-ink">
                {current.answer}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDrawerOpen(true)}
              >
                <BookOpenText
                  weight="bold"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                />
                {primaryCitation?.locationLabel ?? "Inspect Source Citation"}
                <Kbd className="ml-1">C</Kbd>
              </Button>
            </div>

            <div className="space-y-2 border-t border-border-hairline pt-4">
              <p className="text-xs text-ink-muted">
                Rate how accurately you recalled the concept:
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {RATINGS.map((r) => (
                  <Button
                    key={r.rating}
                    variant="secondary"
                    disabled={submitting}
                    onClick={() => void handleGrade(r.rating)}
                    className="justify-between"
                  >
                    <span>{r.label}</span>
                    <Kbd>{r.key}</Kbd>
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Card>

      {revealed && (
        <CitationDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title="Active Recall Citation"
          citations={current.citations}
          groundingStatus={current.groundingStatus}
          generationMode={current.generationMode ?? detail.set.generationMode}
        />
      )}
    </div>
  );
}
