"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  DownloadSimple,
  ShieldCheck,
  Sparkle,
  Stack,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  StatusPill,
} from "@/components/ui/primitives";
import type {
  GenerateReviewerResponse,
  GenerationMode,
  SpaceMaterialOption,
  SpaceSummary,
  StudyMethodType,
} from "@/components/types";

const METHOD_META: Record<
  StudyMethodType,
  { label: string; shortDesc: string }
> = {
  self_explanation: { label: "Self-Explanation", shortDesc: "Teach the concept in your own words, then compare with the source." },
  blurting: {
    label: "Blurting",
    shortDesc: "Blank-page free recall + cross-lecture concept gap diff",
  },
  active_recall: {
    label: "Active Recall",
    shortDesc: "Prompt -> attempt -> grounded answer reveal across lectures",
  },
  flashcards: {
    label: "FSRS / SM-2 Flashcards",
    shortDesc: "Spaced repetition deck spanning selected lectures",
  },
};

export interface SpaceReviewerGeneratorProps {
  space: SpaceSummary;
  materials: SpaceMaterialOption[];
  initialMethod: StudyMethodType;
  onGenerated: () => Promise<void> | void;
}

export function SpaceReviewerGenerator({
  space,
  materials,
  initialMethod,
  onGenerated,
}: SpaceReviewerGeneratorProps) {
  const readyMaterials = useMemo(
    () => materials.filter((m) => m.status === "ready"),
    [materials]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [knownMaterialIds, setKnownMaterialIds] = useState<string[]>([]);
  const [methodType, setMethodType] = useState<StudyMethodType>(initialMethod);
  const [generationMode, setGenerationMode] =
    useState<GenerationMode>("offline");
  const [consentedSelectionKey, setConsentedSelectionKey] = useState<
    string | null
  >(null);
  const [focus, setFocus] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [maxItems, setMaxItems] = useState(20);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedBanner, setGeneratedBanner] = useState<{
    reviewerSetId: string;
    itemCount: number;
    unverifiedCount: number;
    excerptCount: number;
    requestedCount: number;
    methodType: StudyMethodType;
  } | null>(null);

  const selectionKey = useMemo(
    () => [...selectedIds].sort().join(","),
    [selectedIds]
  );
  const llmConsent =
    consentedSelectionKey !== null &&
    consentedSelectionKey === selectionKey &&
    selectedIds.length > 0;

  // Reset selection cleanly when switching Spaces
  useEffect(() => {
    const initialReady = materials
      .filter((m) => m.status === "ready")
      .map((m) => m.id);
    setSelectedIds(initialReady);
    setKnownMaterialIds(materials.map((m) => m.id));
    setConsentedSelectionKey(null);
    setCustomTitle("");
    setError(null);
    setGeneratedBanner(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space.id]);

  // Auto-check newly uploaded ready lectures while preserving user unchecks
  useEffect(() => {
    const currentReadyIds = new Set(readyMaterials.map((m) => m.id));
    const prevKnown = new Set(knownMaterialIds);
    const newlyAddedReady = readyMaterials
      .filter((m) => !prevKnown.has(m.id))
      .map((m) => m.id);

    setSelectedIds((prev) => {
      const kept = prev.filter((id) => currentReadyIds.has(id));
      return [...new Set([...kept, ...newlyAddedReady])];
    });
    setKnownMaterialIds(materials.map((m) => m.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materials]);

  const toggleLecture = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    setError(null);
    setGeneratedBanner(null);

    if (selectedIds.length === 0) {
      setError("Select at least one ready lecture to generate a Space reviewer.");
      return;
    }

    if (generationMode === "llm" && !llmConsent) {
      setError(
        `Check the explicit opt-in consent box for the ${selectedIds.length} selected lecture(s) in "${space.title}".`
      );
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch("/api/reviewers/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId: space.id,
          materialIds: selectedIds,
          title: customTitle.trim() || undefined,
          methodType,
          generationMode,
          maxItems,
          focus,
          allowExternalLlm: generationMode === "llm" && llmConsent,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<
        GenerateReviewerResponse & { error?: string }
      >;
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Space reviewer generation failed (${res.status})`
        );
      }

      setGeneratedBanner({
        reviewerSetId: data.reviewerSetId ?? "",
        itemCount: data.itemCount ?? 0,
        unverifiedCount: data.unverifiedCount ?? 0,
        excerptCount: data.excerptCount ?? 0,
        requestedCount: data.requestedCount ?? maxItems,
        methodType,
      });
      setCustomTitle("");
      await onGenerated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate Space reviewer."
      );
    } finally {
      setGenerating(false);
    }
  };

  const savedSets = space.reviewerSets ?? [];

  return (
    <Card padding="lg" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-hairline pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Stack weight="bold" className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="font-editorial text-2xl font-medium text-ink">
              Synthesize Space Reviewer
            </h2>
          </div>
          <p className="text-xs text-ink-muted">
            Combine multiple lectures in{" "}
            <strong className="text-ink">{space.title}</strong> into one
            grounded Blurting, Active Recall, or FSRS/SM-2 study session.
          </p>
        </div>
        <StatusPill tone="citation">
          {selectedIds.length} of {readyMaterials.length} lectures selected
        </StatusPill>
      </div>

      {/* Optional Lecture Checkboxes */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
            Included Lectures
          </p>
          {readyMaterials.length > 0 && (
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSelectedIds(readyMaterials.map((m) => m.id))
                }
              >
                Select all
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
            </div>
          )}
        </div>

        {materials.length === 0 ? (
          <div className="rounded-lg border border-border-hairline bg-canvas p-4 text-xs text-ink-muted">
            Upload or paste lectures above to start synthesizing reviewers for
            this Space.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {materials.map((mat) => {
              const isReady = mat.status === "ready";
              const checked = isReady && selectedIds.includes(mat.id);
              return (
                <label
                  key={mat.id}
                  className={`flex items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs transition-colors ${
                    !isReady
                      ? "cursor-not-allowed border-border-hairline bg-canvas/60 opacity-75"
                      : checked
                        ? "cursor-pointer border-ink bg-canvas"
                        : "cursor-pointer border-border-hairline bg-surface hover:border-border-strong"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!isReady}
                      onChange={() => toggleLecture(mat.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-medium text-ink">
                        {mat.title}
                      </p>
                      <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {mat.chunkCount} chunks
                      </p>
                    </div>
                  </div>
                  {!isReady && (
                    <StatusPill tone="partial" className="shrink-0">
                      Needs OCR
                    </StatusPill>
                  )}
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Controls Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-6">
          <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
            Study Method
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(METHOD_META) as StudyMethodType[]).map((key) => {
              const active = methodType === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMethodType(key)}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? "border-ink bg-canvas font-medium text-ink"
                      : "border-border-hairline bg-surface text-ink-muted hover:border-border-strong"
                  }`}
                >
                  {METHOD_META[key].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 lg:col-span-4">
          <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
            Extraction Mode
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={generationMode === "offline"}
              onClick={() => setGenerationMode("offline")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                generationMode === "offline"
                  ? "border-ink bg-canvas font-medium text-ink"
                  : "border-border-hairline bg-surface text-ink-muted"
              }`}
            >
              <ShieldCheck weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
              Quick extraction
            </button>
            <button
              type="button"
              aria-pressed={generationMode === "llm"}
              onClick={() => setGenerationMode("llm")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                generationMode === "llm"
                  ? "border-ink bg-canvas font-medium text-ink"
                  : "border-border-hairline bg-surface text-ink-muted"
              }`}
            >
              <Sparkle weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
              AI generation
            </button>
          </div>
        </div>

        <div className="space-y-2 lg:col-span-2">
          <label
            htmlFor={`space-max-items-${space.id}`}
            className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
          >
            Max Items
          </label>
          <select
            id={`space-max-items-${space.id}`}
            value={maxItems}
            onChange={(e) => setMaxItems(Number.parseInt(e.target.value, 10))}
            className="w-full rounded-md border border-border-control bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
          >
            <option value={10}>10</option>
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={40}>40</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`space-reviewer-title-${space.id}`}
          className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
        >
          Custom Reviewer Title (Optional)
        </label>
        <input
          id={`space-reviewer-title-${space.id}`}
          type="text"
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          placeholder={`e.g., ${space.title} — Midterm ${METHOD_META[methodType].label}`}
          className="w-full rounded-md border border-border-control bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
        />
      </div>

      {generationMode === "llm" && (
        <label className="flex items-start gap-2.5 rounded-lg border border-border-hairline bg-partial-bg p-3 text-xs text-partial-fg">
          <input
            type="checkbox"
            checked={llmConsent}
            onChange={(e) =>
              setConsentedSelectionKey(e.target.checked ? selectionKey : null)
            }
            className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
          />
          <span>
            <strong>Explicit Multi-Material Opt-In:</strong> I consent to
            sending chunks from{" "}
            <strong>
              {selectedIds.length} selected lecture
              {selectedIds.length === 1 ? "" : "s"}
            </strong>{" "}
            in Space &ldquo;{space.title}&rdquo; to the configured LLM endpoint.
            Every generated item will still pass programmatic grounding checks.
          </span>
        </label>
      )}

      {error && (
        <AlertBanner
          tone="error"
          title="Could not generate Space reviewer"
          description={error}
        />
      )}

      {generatedBanner && (
        <AlertBanner
          tone={generatedBanner.itemCount < generatedBanner.requestedCount ? "warning" : "success"}
          title={`Generated ${generatedBanner.itemCount} ${METHOD_META[generatedBanner.methodType].label} items for ${space.title} from ${generatedBanner.excerptCount} source passages`}
          description={
            generatedBanner.itemCount < generatedBanner.requestedCount
              ? `Requested ${generatedBanner.requestedCount} items. Try a different focus or use offline generation for more practice.`
              : undefined
          }
          action={
            <Link
              href={`/study/${generatedBanner.reviewerSetId}`}
              className="inline-flex items-center gap-1.5 rounded-md bg-cta-bg px-3 py-1.5 text-xs font-medium text-cta-fg hover:bg-cta-hover"
            >
              Open Study Studio
              <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-xs text-ink-muted">
          <label className="mb-2 grid gap-1 text-sm">Focus topic (optional)
            <input className="rounded border border-border-control bg-canvas p-2" maxLength={200} value={focus}
              onChange={(e) => setFocus(e.target.value)} />
          </label>
          {METHOD_META[methodType].shortDesc}
        </span>
        <Button
          variant="primary"
          disabled={generating || selectedIds.length === 0}
          onClick={() => void handleGenerate()}
        >
          {generating ? "Synthesizing..." : "Generate Space Reviewer"}
          <ArrowRight weight="bold" className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {/* Saved Space Reviewers */}
      {savedSets.length > 0 && (
        <div className="space-y-2.5 border-t border-border-hairline pt-5">
          <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
            Saved Space Reviewers ({savedSets.length})
          </p>
          <div className="grid gap-2">
            {savedSets.map((set) => {
              const isExternal = set.privacyScope === "external";
              const scopeLabel =
                set.generationMode === "llm"
                  ? isExternal
                    ? "External LLM"
                    : "Local LLM"
                  : "Offline";

              return (
                <div
                  key={set.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hairline bg-canvas px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">
                      {set.title}
                    </span>
                    <StatusPill tone="citation">
                      {(METHOD_META as Partial<Record<string, { label: string }>>)[set.methodType]?.label ?? set.methodType}
                    </StatusPill>
                    <StatusPill tone={isExternal ? "partial" : "recalled"}>
                      {scopeLabel}
                    </StatusPill>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {set.itemCount} items
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/export/${set.id}?format=json`}
                      download
                      className="inline-flex items-center gap-1 rounded-md border border-border-hairline bg-surface px-2.5 py-1 text-xs text-ink-muted hover:border-border-strong hover:text-ink"
                    >
                      <DownloadSimple weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                      JSON
                    </a>
                    <a
                      href={`/api/export/${set.id}?format=anki_csv`}
                      download
                      className="inline-flex items-center gap-1 rounded-md border border-border-hairline bg-surface px-2.5 py-1 text-xs text-ink-muted hover:border-border-strong hover:text-ink"
                    >
                      <DownloadSimple weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                      Anki CSV
                    </a>
                    <Link
                      href={`/study/${set.id}`}
                      className="inline-flex items-center gap-1.5 rounded-md bg-cta-bg px-3 py-1 text-xs font-medium text-cta-fg hover:bg-cta-hover"
                    >
                      Study
                      <ArrowRight weight="bold" className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
