"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpenText,
  CheckCircle,
  Clock,
  FloppyDisk,
  MinusCircle,
  PlusCircle,
  XCircle,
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
  BlurtConceptResult,
  BlurtEvaluationResponse,
  ItemCitation,
  ReviewerSetDetail,
} from "@/components/types";

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function BlurtingStudio({ detail }: { detail: ReviewerSetDetail }) {
  const draftKey = `basti:blurt-draft:${detail.set.id}`;

  const [phase, setPhase] = useState<"recall" | "review">("recall");
  const [userText, setUserText] = useState("");
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState(
    "Blurting free-recall session started. Source notes are concealed."
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<BlurtEvaluationResponse | null>(
    null
  );

  // Citation drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeCitations, setActiveCitations] = useState<ItemCitation[]>([]);
  const [drawerTitle, setDrawerTitle] = useState("Source Provenance");

  // Missed -> FSRS scheduling state
  const [sendingToFsrs, setSendingToFsrs] = useState(false);
  const [sentToFsrsCount, setSentToFsrsCount] = useState<number | null>(null);

  // Restore localStorage draft on mount (Strict Mode safe: autosave waits for hydratedKey === draftKey)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved && saved.trim().length > 0) {
        setUserText(saved);
        setRestoredDraft(true);
        setLiveAnnouncement("Recovered unsaved blurt draft from local storage.");
      }
    } catch {
      // Ignore storage access errors
    }
    setHydratedKey(draftKey);
  }, [draftKey]);

  // Autosave draft to localStorage
  useEffect(() => {
    if (phase !== "recall" || hydratedKey !== draftKey) return;
    try {
      if (userText.trim().length > 0) {
        localStorage.setItem(draftKey, userText);
      } else {
        localStorage.removeItem(draftKey);
      }
    } catch {
      // ignore
    }
  }, [draftKey, hydratedKey, phase, userText]);

  // Live timer during Phase 1
  useEffect(() => {
    if (phase !== "recall") return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const wordCount = useMemo(() => {
    const trimmed = userText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [userText]);

  const handleSubmitBlurt = async () => {
    if (!userText.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    setLiveAnnouncement("Submitting blurt and checking concept gaps.");
    try {
      const res = await fetch("/api/study/blurting/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewerSetId: detail.set.id,
          sectionLabel: detail.set.title,
          userText: userText.trim(),
          durationSeconds: elapsedSeconds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Evaluation failed (${res.status})`
        );
      }
      const parsedEval = data as BlurtEvaluationResponse;
      setEvaluation(parsedEval);
      setPhase("review");
      const pct = Math.round(
        parsedEval.coverageScore <= 1
          ? parsedEval.coverageScore * 100
          : parsedEval.coverageScore
      );
      setLiveAnnouncement(
        `Blurt evaluated in ${formatDuration(elapsedSeconds)}. Coverage ${pct} percent: ${parsedEval.recalled.length} recalled, ${parsedEval.partial.length} partial, ${parsedEval.missed.length} missed.`
      );
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not evaluate your blurt. Your draft is safely preserved."
      );
      setLiveAnnouncement("Blurt evaluation failed. Your draft is preserved.");
    } finally {
      setSubmitting(false);
    }
  };

  // Keyboard shortcuts: Ctrl/Cmd+Enter submits in Phase 1; C toggles citation drawer in Phase 2
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === "recall" && (e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void handleSubmitBlurt();
      } else if (
        phase === "review" &&
        e.key.toLowerCase() === "c" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setDrawerOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const openConceptCitation = (concept: BlurtConceptResult) => {
    setDrawerTitle(concept.concept);
    setActiveCitations([
      {
        studyItemId: concept.studyItemId ?? "",
        sourceChunkId: concept.sourceChunkId,
        quoteExcerpt: concept.quoteExcerpt,
        locationLabel: concept.locationLabel,
      },
    ]);
    setDrawerOpen(true);
  };

  const handleSendMissedToFsrs = async () => {
    if (!evaluation || evaluation.missed.length === 0 || sendingToFsrs) return;
    setSendingToFsrs(true);
    setError(null);
    let scheduled = 0;

    try {
      for (const missed of evaluation.missed) {
        // Match missed concept to an existing studyItemId if provided or by chunk/prompt
        const matchedItem =
          (missed.studyItemId
            ? detail.items.find((it) => it.id === missed.studyItemId)
            : undefined) ??
          detail.items.find((it) =>
            it.citations.some((c) => c.sourceChunkId === missed.sourceChunkId)
          ) ??
          detail.items[0];

        if (!matchedItem) continue;

        const res = await fetch("/api/study/srs/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studyItemId: matchedItem.id,
            rating: 1,
            algorithm: "fsrs",
            durationMs: 0,
          }),
        });
        if (res.ok) {
          scheduled += 1;
        }
      }
      setSentToFsrsCount(scheduled);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not schedule missed concepts to FSRS."
      );
    } finally {
      setSendingToFsrs(false);
    }
  };

  const handleNewRound = () => {
    setPhase("recall");
    setUserText("");
    setElapsedSeconds(0);
    setEvaluation(null);
    setSentToFsrsCount(null);
    setRestoredDraft(false);
    setError(null);
    setLiveAnnouncement("Started a new blurting free-recall round. Timer reset.");
  };

  return (
    <div className="space-y-6">
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>
      {phase === "recall" ? (
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4">
            <div className="space-y-1">
              <StatusPill tone="neutral">
                Phase 1 · Effort-Before-Reveal
              </StatusPill>
              <h2 className="font-editorial text-2xl font-medium text-ink">
                Blank-Page Free Recall
              </h2>
            </div>

            <div
              aria-live="off"
              className="inline-flex items-center gap-2 rounded-md border border-border-hairline bg-canvas px-3 py-1.5 font-mono text-sm text-ink tabular-nums"
            >
              <Clock weight="bold" className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span>{formatDuration(elapsedSeconds)}</span>
            </div>
          </div>

          <p className="prose-measure text-sm text-ink-muted">
            Source notes are concealed during this phase to preserve the
            cognitive testing effect. Write everything you remember about{" "}
            <strong className="text-ink">{detail.set.title}</strong> — gaps and
            exact source citations will appear once you submit.
          </p>

          {restoredDraft && (
            <AlertBanner
              tone="info"
              title="Recovered your unsaved blurt draft from local storage"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setUserText("");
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
            <AlertBanner
              tone="error"
              title="Evaluation error"
              description={error}
            />
          )}

          <div>
            <label htmlFor="blurting-canvas" className="sr-only">
              Free-recall writing area
            </label>
            <textarea
              id="blurting-canvas"
              rows={12}
              value={userText}
              onChange={(e) => setUserText(e.target.value)}
              placeholder="Start writing key mechanisms, definitions, relationships, and steps from memory..."
              className="w-full rounded-lg border border-border-control bg-canvas p-4 text-base leading-relaxed text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border-hairline pt-4">
            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <FloppyDisk weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                Draft autosaved locally
              </span>
              <span className="font-mono tabular-nums">{wordCount} words</span>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden items-center gap-1 text-xs text-ink-muted sm:inline-flex">
                <Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd>
              </span>
              <Button
                variant="primary"
                disabled={!userText.trim() || submitting}
                onClick={() => void handleSubmitBlurt()}
              >
                {submitting ? "Checking Gaps..." : "Submit & Check Gaps"}
                <ArrowRight weight="bold" className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        evaluation && (
          <div className="space-y-6">
            <Card padding="lg" className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-hairline pb-5">
                <div className="space-y-2">
                  <StatusPill tone="citation">
                    Phase 2 · Concept Gap Diff
                  </StatusPill>
                  <h2 className="font-editorial text-3xl font-medium text-ink">
                    Coverage:{" "}
                    <span className="font-mono tabular-nums">
                      {Math.round(
                        evaluation.coverageScore <= 1
                          ? evaluation.coverageScore * 100
                          : evaluation.coverageScore
                      )}
                      %
                    </span>
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <StatusPill tone="recalled">
                      {evaluation.recalled.length} Recalled
                    </StatusPill>
                    <StatusPill tone="partial">
                      {evaluation.partial.length} Partial
                    </StatusPill>
                    <StatusPill tone="missed">
                      {evaluation.missed.length} Missed
                    </StatusPill>
                  </div>
                </div>

                <Button variant="secondary" size="sm" onClick={handleNewRound}>
                  <ArrowCounterClockwise
                    weight="bold"
                    className="h-4 w-4"
                    aria-hidden="true"
                  />
                  New Blurt Round
                </Button>
              </div>

              <ProgressBar
                value={
                  evaluation.coverageScore <= 1
                    ? evaluation.coverageScore * 100
                    : evaluation.coverageScore
                }
                label="Concept recall coverage"
              />

              {error && (
                <AlertBanner
                  tone="error"
                  title="Action failed"
                  description={error}
                />
              )}

              {sentToFsrsCount !== null && (
                <AlertBanner
                  tone="success"
                  title={`Scheduled ${sentToFsrsCount} missed concept(s) into your FSRS deck`}
                  description="They are now queued for immediate review in the Flashcards tab."
                />
              )}

              <div className="space-y-3" aria-live="polite">
                {evaluation.recalled.map((item, idx) => (
                  <div
                    key={`rec-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hairline bg-canvas px-4 py-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle
                        weight="bold"
                        className="mt-0.5 h-4 w-4 shrink-0 text-recalled-fg"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-medium text-ink">
                          {item.concept}
                        </p>
                        <p className="text-xs text-recalled-fg">Recalled</p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openConceptCitation(item)}
                    >
                      <BookOpenText
                        weight="bold"
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      {item.locationLabel}
                    </Button>
                  </div>
                ))}

                {evaluation.partial.map((item, idx) => (
                  <div
                    key={`par-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hairline bg-canvas px-4 py-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <MinusCircle
                        weight="bold"
                        className="mt-0.5 h-4 w-4 shrink-0 text-partial-fg"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-medium text-ink">
                          {item.concept}
                        </p>
                        <p className="text-xs text-partial-fg">
                          Partial
                          {item.missingKeywords.length > 0
                            ? ` — missing: ${item.missingKeywords.slice(0, 4).join(", ")}`
                            : " — check supporting details"}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openConceptCitation(item)}
                    >
                      <BookOpenText
                        weight="bold"
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      {item.locationLabel}
                    </Button>
                  </div>
                ))}

                {evaluation.missed.map((item, idx) => (
                  <div
                    key={`mis-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hairline bg-canvas px-4 py-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <XCircle
                        weight="bold"
                        className="mt-0.5 h-4 w-4 shrink-0 text-missed-fg"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-medium text-ink">
                          {item.concept}
                        </p>
                        <p className="text-xs text-missed-fg">
                          Missed — inspect source excerpt
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openConceptCitation(item)}
                    >
                      <BookOpenText
                        weight="bold"
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      {item.locationLabel}
                    </Button>
                  </div>
                ))}
              </div>

              {evaluation.missed.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-5">
                  <p className="text-xs text-ink-muted">
                    Convert gaps directly into spaced repetition reviews.
                  </p>
                  <Button
                    variant="primary"
                    disabled={sendingToFsrs}
                    onClick={() => void handleSendMissedToFsrs()}
                  >
                    <PlusCircle
                      weight="bold"
                      className="h-4 w-4"
                      aria-hidden="true"
                    />
                    {sendingToFsrs
                      ? "Scheduling..."
                      : `Send ${evaluation.missed.length} Missed Concept${
                          evaluation.missed.length === 1 ? "" : "s"
                        } to FSRS Deck`}
                  </Button>
                </div>
              )}
            </Card>
          </div>
        )
      )}

      <CitationDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={drawerTitle}
        citations={activeCitations}
        generationMode={detail.set.generationMode}
      />
    </div>
  );
}
