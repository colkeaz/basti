"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  BookOpenText,
  CheckCircle,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  Kbd,
  ProgressBar,
  StatusPill,
} from "@/components/ui/primitives";
import { CitationDrawer } from "@/components/citation-drawer";
import type {
  ReviewerSetDetail,
  SrsAlgorithm,
  SrsReviewResponse,
} from "@/components/types";

const GRADE_BUTTONS = [
  { rating: 1 as const, key: "1", label: "Again", hint: "Reset" },
  { rating: 2 as const, key: "2", label: "Hard", hint: "Shorter" },
  { rating: 3 as const, key: "3", label: "Good", hint: "Standard" },
  { rating: 4 as const, key: "4", label: "Easy", hint: "Longer" },
];

export function FlashcardStudio({ detail }: { detail: ReviewerSetDetail }) {
  const items = detail.items;
  const [algorithm, setAlgorithm] = useState<SrsAlgorithm>("fsrs");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastIntervalMsg, setLastIntervalMsg] = useState<string | null>(null);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const cardShownAt = useRef<number>(Date.now());
  const current = items[index];

  useEffect(() => {
    cardShownAt.current = Date.now();
  }, [index]);

  const handleGrade = async (rating: 1 | 2 | 3 | 4) => {
    if (!current || submitting) return;
    setSubmitting(true);
    setError(null);
    const durationMs = Math.max(0, Date.now() - cardShownAt.current);

    try {
      const res = await fetch("/api/study/srs/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studyItemId: current.id,
          rating,
          algorithm,
          durationMs,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<
        SrsReviewResponse & { error?: string }
      >;
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Review failed (${res.status})`
        );
      }

      if (typeof data.intervalDays === "number") {
        setLastIntervalMsg(
          `Scheduled next review in ${
            data.intervalDays < 1
              ? "< 1 day"
              : `${data.intervalDays} day${data.intervalDays === 1 ? "" : "s"}`
          } (${algorithm.toUpperCase()}).`
        );
      }
      setReviewedCount((c) => c + 1);
      setFlipped(false);
      setDrawerOpen(false);
      setIndex((i) => i + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not record card rating."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Keyboard shortcuts: Space flip, 1-4 grade, C citation drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT"
      ) {
        return;
      }

      if (!current) return;

      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key.toLowerCase() === "c") {
        e.preventDefault();
        setDrawerOpen((o) => !o);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void handleGrade(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (items.length === 0) {
    return (
      <Card padding="lg" className="text-center">
        <p className="text-sm text-ink-muted">
          This reviewer set does not contain any flashcards yet.
        </p>
      </Card>
    );
  }

  if (!current) {
    return (
      <Card padding="lg" className="space-y-4 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-recalled-bg text-recalled-fg">
          <CheckCircle weight="bold" className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="font-editorial text-2xl font-medium text-ink">
          Deck Complete
        </h2>
        <p className="text-sm text-ink-muted">
          Reviewed{" "}
          <span className="font-mono font-medium text-ink tabular-nums">
            {reviewedCount}
          </span>{" "}
          card{reviewedCount === 1 ? "" : "s"} using{" "}
          <span className="font-mono uppercase">{algorithm}</span>.
        </p>
        <div className="pt-2">
          <Button
            variant="secondary"
            onClick={() => {
              setIndex(0);
              setReviewedCount(0);
              setFlipped(false);
              setLastIntervalMsg(null);
            }}
          >
            <ArrowCounterClockwise
              weight="bold"
              className="h-4 w-4"
              aria-hidden="true"
            />
            Review Deck Again
          </Button>
        </div>
      </Card>
    );
  }

  const primaryCitation = current.citations[0];
  const remaining = items.length - index;

  return (
    <div className="space-y-5">
      {/* Top status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-ink-muted tabular-nums">
          <span>
            Card {index + 1} of {items.length}
          </span>
          <span>·</span>
          <span>Remaining: {remaining}</span>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="srs-algorithm-select"
            className="text-xs text-ink-muted"
          >
            Algorithm:
          </label>
          <select
            id="srs-algorithm-select"
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value as SrsAlgorithm)}
            className="rounded-md border border-border-control bg-surface px-2.5 py-1 font-mono text-xs text-ink"
          >
            <option value="fsrs">FSRS (Default)</option>
            <option value="sm2">Classic SM-2</option>
          </select>
        </div>
      </div>

      <ProgressBar
        value={index + (flipped ? 0.5 : 0)}
        max={items.length}
        label="Flashcard deck progress"
      />

      {error && (
        <AlertBanner tone="error" title="Could not save review" description={error} />
      )}

      {lastIntervalMsg && (
        <p aria-live="polite" className="font-mono text-xs text-ink-muted">
          {lastIntervalMsg}
        </p>
      )}

      {/* Flashcard Surface */}
      <Card padding="lg" className="min-h-[280px] flex flex-col justify-between space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusPill tone="neutral">
            {flipped ? "Answer Revealed" : "Recall Prompt"}
          </StatusPill>
          <div className="flex items-center gap-2">
            {current.groundingStatus === "unverified" && (
              <StatusPill
                tone="unverified"
                icon={<WarningCircle weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Unverified
              </StatusPill>
            )}
            <StatusPill
              tone={detail.set.generationMode === "llm" ? "partial" : "recalled"}
            >
              {detail.set.generationMode === "llm"
                ? "LLM-Assisted"
                : "Offline-Extracted"}
            </StatusPill>
          </div>
        </div>

        <div className="space-y-6 py-4">
          <h2 className="font-editorial prose-measure text-2xl font-medium text-ink sm:text-3xl">
            {current.prompt}
          </h2>

          {flipped && (
            <div
              aria-live="polite"
              className="basti-flip-surface space-y-4 border-t border-border-hairline pt-5"
            >
              <p className="prose-measure text-base leading-relaxed text-ink">
                {current.answer}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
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
                  <span>
                    Source: {primaryCitation?.locationLabel ?? "View Excerpt"}
                  </span>
                  <Kbd className="ml-1">C</Kbd>
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border-hairline pt-4">
          {!flipped ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                Press <Kbd>Space</Kbd> to flip · <Kbd>C</Kbd> for citation
              </span>
              <Button variant="primary" onClick={() => setFlipped(true)}>
                Show Answer
                <Kbd className="ml-1 border-white/20 bg-white/10 text-cta-fg">
                  Space
                </Kbd>
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GRADE_BUTTONS.map((btn) => (
                <button
                  key={btn.rating}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleGrade(btn.rating)}
                  className="flex flex-col items-start gap-1 rounded-md border border-border-hairline bg-canvas px-3.5 py-2.5 text-left transition-colors hover:border-border-strong hover:bg-surface-subtle active:scale-[0.98] disabled:opacity-50"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-sm font-medium text-ink">
                      {btn.label}
                    </span>
                    <Kbd>{btn.key}</Kbd>
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {btn.hint}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Card>

      <CitationDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Flashcard Source Provenance"
        citations={current.citations}
        groundingStatus={current.groundingStatus}
        generationMode={current.generationMode ?? detail.set.generationMode}
      />
    </div>
  );
}
