"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookBookmark,
  CheckCircle,
  Clock,
  Compass,
  Sparkle,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  ProgressBar,
  StatusPill,
} from "@/components/ui/primitives";
import type {
  DiagnosticDomain,
  DiagnosticFamiliarity,
  DiagnosticInput,
  DiagnosticMaterialType,
  DiagnosticRecommendation,
} from "@/components/types";

interface OptionItem<T extends string | number> {
  value: T;
  label: string;
  detail: string;
}

const DOMAIN_OPTIONS: OptionItem<DiagnosticDomain>[] = [
  {
    value: "stem",
    label: "STEM & Quantitative",
    detail: "Physics, calculus, computer science, chemistry, engineering.",
  },
  {
    value: "humanities",
    label: "Humanities & Social Sciences",
    detail: "History, literature, philosophy, psychology, economics.",
  },
  {
    value: "medicine_law",
    label: "Medicine, Biology & Law",
    detail: "Anatomy, pathology, pharmacology, case law, dense terminology.",
  },
  {
    value: "languages",
    label: "Languages & Vocabulary",
    detail: "Foreign vocabulary, grammar structures, idioms, reading fluency.",
  },
  {
    value: "general",
    label: "General / Mixed Coursework",
    detail: "Interdisciplinary seminars, certification exams, broad reading.",
  },
];

const MATERIAL_OPTIONS: OptionItem<DiagnosticMaterialType>[] = [
  {
    value: "facts_terms",
    label: "High-volume facts, terms, or vocabulary",
    detail: "Definitions, dates, classifications, anatomical structures, syntax.",
  },
  {
    value: "concepts_prose",
    label: "Conceptual processes, essays, or lecture chapters",
    detail: "Mechanisms, arguments, biological pathways, historical cause-and-effect.",
  },
  {
    value: "problem_solving",
    label: "Problem-solving, formulas, or multi-step derivations",
    detail: "Proofs, worked examples, algorithmic patterns, quantitative exercises.",
  },
];

const TIMELINE_OPTIONS: OptionItem<number>[] = [
  { value: 1, label: "1 to 2 days (Urgent)", detail: "Exam or quiz is imminent; focus on rapid gap discovery." },
  { value: 5, label: "3 to 7 days (Short)", detail: "One week window for retrieval practice and short intervals." },
  { value: 14, label: "2 to 3 weeks (Medium)", detail: "Ideal runway for spaced repetition to compound." },
  { value: 30, label: "30+ days (Long-term)", detail: "Full semester or board exam retention horizon." },
];

const FAMILIARITY_OPTIONS: OptionItem<DiagnosticFamiliarity>[] = [
  {
    value: "beginner",
    label: "First exposure",
    detail: "Just attended lecture or opened the chapter for the first time.",
  },
  {
    value: "intermediate",
    label: "Partially familiar",
    detail: "Understand the outline, but recall breaks down without notes.",
  },
  {
    value: "reviewing",
    label: "Reviewing for mastery",
    detail: "Studied before; need to close subtle gaps and prevent forgetting.",
  },
];

const DAILY_MINUTES_OPTIONS: OptionItem<number>[] = [
  { value: 15, label: "15 minutes / day", detail: "Micro-sessions focused on due cards and quick retrieval." },
  { value: 30, label: "30 minutes / day", detail: "Balanced retrieval block plus targeted spaced review." },
  { value: 60, label: "60 minutes / day", detail: "Full Blurting cycles combined with FSRS card drills." },
  { value: 90, label: "90+ minutes / day", detail: "Deep multi-chapter coverage with interleaved practice." },
];

const TOTAL_STEPS = 5;

function inferRecommendedQuery(rec: DiagnosticRecommendation): string {
  if (rec.primaryMethodKey) return rec.primaryMethodKey;
  const lower = rec.primaryMethod.toLowerCase();
  if (lower.includes("blurt")) return "blurting";
  if (lower.includes("spaced") || lower.includes("fsrs") || lower.includes("flash")) {
    return "flashcards";
  }
  return "active_recall";
}

export function DiagnosticWizard() {
  const [step, setStep] = useState<number>(1);
  const [input, setInput] = useState<DiagnosticInput>({
    domain: "stem",
    materialType: "concepts_prose",
    daysUntilExam: 7,
    familiarity: "intermediate",
    dailyMinutes: 30,
  });
  const [result, setResult] = useState<DiagnosticRecommendation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEvaluate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/diagnostic/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          typeof errData?.error === "string"
            ? errData.error
            : `Diagnostic request failed (${res.status})`
        );
      }
      const data = (await res.json()) as DiagnosticRecommendation;
      setResult(data);
      try {
        const date = new Date();
        date.setDate(date.getDate() + input.daysUntilExam);
        const examDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        const key = "basti:study-settings:unfiled";
        const previous = JSON.parse(localStorage.getItem(key) ?? "{}");
        localStorage.setItem(key, JSON.stringify({
          ...previous, domain: input.domain, materialType: input.materialType, familiarity: input.familiarity,
          date: examDate, minutes: input.dailyMinutes,
        }));
      } catch { /* The recommendation still works through the Library link. */ }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not evaluate study profile. Try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setStep(1);
    setError(null);
  };

  if (result) {
    const recommendedMethod = inferRecommendedQuery(result);
    return (
      <div className="space-y-6">
        <Card padding="lg" className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-hairline pb-5">
            <div className="space-y-2">
              <StatusPill tone="recalled">Evidence-Based Study Stack</StatusPill>
              <h2 className="font-editorial text-3xl font-medium text-ink">
                {result.primaryMethod}
              </h2>
              <p className="text-sm text-ink-muted">
                Complementary method:{" "}
                <span className="font-medium text-ink">
                  {result.secondaryMethod}
                </span>
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={handleReset}>
              <ArrowCounterClockwise weight="bold" className="h-4 w-4" aria-hidden="true" />
              Retake Diagnostic
            </Button>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
                <Compass weight="bold" className="h-4 w-4" aria-hidden="true" />
                Why this stack fits
              </h3>
              <p className="prose-measure text-sm leading-relaxed text-ink-body">
                {result.rationale}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
                <Clock weight="bold" className="h-4 w-4" aria-hidden="true" />
                Recommended cadence
              </h3>
              <p className="prose-measure text-sm leading-relaxed text-ink-body">
                {result.cadence}
              </p>
            </div>
          </div>

          <div className="space-y-3 border-t border-border-hairline pt-5">
            <h3 className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
              <BookBookmark weight="bold" className="h-4 w-4" aria-hidden="true" />
              Cognitive-science citations
            </h3>
            <ul className="space-y-2">
              {result.citations.map((cite, index) => {
                if (typeof cite === "string") {
                  return (
                    <li
                      key={index}
                      className="rounded-lg border border-border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink-body"
                    >
                      {cite}
                    </li>
                  );
                }
                return (
                  <li
                    key={`${cite.authors}-${index}`}
                    className="rounded-lg border border-border-hairline bg-canvas px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-medium text-ink">
                      {cite.authors} ({cite.year})
                    </span>
                    <span className="text-ink-muted"> — {cite.title}</span>
                    {cite.finding && (
                      <p className="mt-1 text-xs text-ink-muted">{cite.finding}</p>
                    )}
                    {cite.doiOrUrl && (
                      <a
                        href={cite.doiOrUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block font-mono text-[11px] text-citation-fg hover:underline"
                      >
                        {cite.doiOrUrl}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline pt-5">
            <p className="text-xs text-ink-muted">
              Next: upload your lecture slides or notes to generate a grounded
              reviewer for this method.
            </p>
            <Link
              href={`/library?recommended=${recommendedMethod}`}
              className="inline-flex items-center gap-2 rounded-md bg-cta-bg px-4 py-2.5 text-sm font-medium text-cta-fg transition-colors hover:bg-cta-hover"
            >
              <span>Apply Stack to Library Upload</span>
              <ArrowRight weight="bold" className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <Card padding="lg" className="space-y-7">
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
          <span className="font-mono tabular-nums">
            Step {step} of {TOTAL_STEPS}
          </span>
          <span className="font-mono tabular-nums">
            {Math.round((step / TOTAL_STEPS) * 100)}%
          </span>
        </div>
        <ProgressBar value={step} max={TOTAL_STEPS} label="Diagnostic progress" />
      </div>

      {error && (
        <AlertBanner
          tone="error"
          title="Could not evaluate diagnostic"
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={handleEvaluate}>
              Retry
            </Button>
          }
        />
      )}

      {step === 1 && (
        <fieldset className="space-y-4">
          <legend className="font-editorial text-2xl font-medium text-ink">
            What subject area are you studying?
          </legend>
          <div className="grid gap-3">
            {DOMAIN_OPTIONS.map((opt) => {
              const selected = input.domain === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setInput({ ...input, domain: opt.value })}
                  aria-pressed={selected}
                  className={`flex items-start justify-between gap-4 rounded-lg border p-4 text-left transition-colors ${
                    selected
                      ? "border-ink bg-canvas"
                      : "border-border-hairline bg-surface hover:border-border-strong"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{opt.detail}</p>
                  </div>
                  {selected && (
                    <CheckCircle
                      weight="bold"
                      className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {step === 2 && (
        <fieldset className="space-y-4">
          <legend className="font-editorial text-2xl font-medium text-ink">
            What best describes your study material?
          </legend>
          <div className="grid gap-3">
            {MATERIAL_OPTIONS.map((opt) => {
              const selected = input.materialType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setInput({ ...input, materialType: opt.value })}
                  aria-pressed={selected}
                  className={`flex items-start justify-between gap-4 rounded-lg border p-4 text-left transition-colors ${
                    selected
                      ? "border-ink bg-canvas"
                      : "border-border-hairline bg-surface hover:border-border-strong"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{opt.detail}</p>
                  </div>
                  {selected && (
                    <CheckCircle
                      weight="bold"
                      className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {step === 3 && (
        <fieldset className="space-y-4">
          <legend className="font-editorial text-2xl font-medium text-ink">
            How many days until your exam or assessment?
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {TIMELINE_OPTIONS.map((opt) => {
              const selected = input.daysUntilExam === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setInput({ ...input, daysUntilExam: opt.value })}
                  aria-pressed={selected}
                  className={`flex items-start justify-between gap-3 rounded-lg border p-4 text-left transition-colors ${
                    selected
                      ? "border-ink bg-canvas"
                      : "border-border-hairline bg-surface hover:border-border-strong"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{opt.detail}</p>
                  </div>
                  {selected && (
                    <CheckCircle
                      weight="bold"
                      className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 pt-2">
            <label
              htmlFor="custom-days-input"
              className="text-xs font-medium text-ink-muted"
            >
              Or enter exact days:
            </label>
            <input
              id="custom-days-input"
              type="number"
              min={1}
              max={365}
              value={input.daysUntilExam}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (!Number.isNaN(parsed) && parsed >= 1) {
                  setInput({ ...input, daysUntilExam: Math.min(365, parsed) });
                }
              }}
              className="w-24 rounded-md border border-border-control bg-canvas px-2.5 py-1.5 font-mono text-sm text-ink tabular-nums"
            />
          </div>
        </fieldset>
      )}

      {step === 4 && (
        <fieldset className="space-y-4">
          <legend className="font-editorial text-2xl font-medium text-ink">
            How familiar are you with this material today?
          </legend>
          <div className="grid gap-3">
            {FAMILIARITY_OPTIONS.map((opt) => {
              const selected = input.familiarity === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setInput({ ...input, familiarity: opt.value })}
                  aria-pressed={selected}
                  className={`flex items-start justify-between gap-4 rounded-lg border p-4 text-left transition-colors ${
                    selected
                      ? "border-ink bg-canvas"
                      : "border-border-hairline bg-surface hover:border-border-strong"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{opt.detail}</p>
                  </div>
                  {selected && (
                    <CheckCircle
                      weight="bold"
                      className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {step === 5 && (
        <fieldset className="space-y-4">
          <legend className="font-editorial text-2xl font-medium text-ink">
            How much focused study time can you commit daily?
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {DAILY_MINUTES_OPTIONS.map((opt) => {
              const selected = input.dailyMinutes === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setInput({ ...input, dailyMinutes: opt.value })}
                  aria-pressed={selected}
                  className={`flex items-start justify-between gap-3 rounded-lg border p-4 text-left transition-colors ${
                    selected
                      ? "border-ink bg-canvas"
                      : "border-border-hairline bg-surface hover:border-border-strong"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{opt.detail}</p>
                  </div>
                  {selected && (
                    <CheckCircle
                      weight="bold"
                      className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="flex items-center justify-between border-t border-border-hairline pt-5">
        <Button
          variant="secondary"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1 || loading}
        >
          <ArrowLeft weight="bold" className="h-4 w-4" aria-hidden="true" />
          Back
        </Button>

        {step < TOTAL_STEPS ? (
          <Button
            variant="primary"
            onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
          >
            Continue
            <ArrowRight weight="bold" className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={handleEvaluate}
            disabled={loading}
          >
            <Sparkle weight="bold" className="h-4 w-4" aria-hidden="true" />
            {loading ? "Evaluating..." : "Get Recommended Stack"}
          </Button>
        )}
      </div>
    </Card>
  );
}
