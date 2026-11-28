"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ArrowRight,
  CloudArrowUp,
  DownloadSimple,
  FileText,
  MagnifyingGlass,
  NotePencil,
  ShieldCheck,
  Sparkle,
  Trash,
  WarningCircle,
  CaretDown,
  CaretUp,
  Books,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  StatusPill,
} from "@/components/ui/primitives";
import { setGlobalPrivacyMode } from "@/components/nav-header";
import type {
  DeleteMaterialResponse,
  GenerateReviewerResponse,
  GenerationMode,
  MaterialRecord,
  ReviewerSetSummary,
  StudyMethodType,
} from "@/components/types";

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const ACCEPTED_EXTS = ".pdf,.docx,.pptx,.md,.txt";

const METHOD_META: Record<
  StudyMethodType,
  { label: string; shortDesc: string }
> = {
  blurting: {
    label: "Blurting",
    shortDesc: "Blank-page free recall + concept gap diff",
  },
  active_recall: {
    label: "Active Recall",
    shortDesc: "Prompt -> attempt -> grounded answer reveal",
  },
  flashcards: {
    label: "FSRS / SM-2 Flashcards",
    shortDesc: "Spaced repetition deck with interval scheduling",
  },
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeDisplayName(raw: string, fallback = "Uploaded Material"): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\\/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 200) : fallback;
}

function clearMaterialDrafts(setIds: Iterable<string>) {
  try {
    const idList = [...new Set(setIds)].filter(Boolean);
    if (idList.length === 0) return;

    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      for (const setId of idList) {
        if (
          key === `basti:blurt-draft:${setId}` ||
          key.startsWith(`basti:recall-draft:${setId}:`)
        ) {
          keysToRemove.push(key);
          break;
        }
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function LibraryWorkspace() {
  const searchParams = useSearchParams();
  const recommendedParam = searchParams.get("recommended");
  const initialMethod: StudyMethodType =
    recommendedParam === "blurting" ||
    recommendedParam === "active_recall" ||
    recommendedParam === "flashcards"
      ? recommendedParam
      : "blurting";

  const [inputTab, setInputTab] = useState<"upload" | "paste">("upload");
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [scannedWarning, setScannedWarning] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [expandedMaterialId, setExpandedMaterialId] = useState<string | null>(
    null
  );

  // Per-material reviewer generator state
  const [selectedMethods, setSelectedMethods] = useState<
    Record<string, StudyMethodType>
  >({});
  const [generationModes, setGenerationModes] = useState<
    Record<string, GenerationMode>
  >({});
  const [llmConsent, setLlmConsent] = useState<Record<string, boolean>>({});
  const [maxItemsMap, setMaxItemsMap] = useState<Record<string, number>>({});
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [generatedBanner, setGeneratedBanner] = useState<{
    materialId: string;
    reviewerSetId: string;
    itemCount: number;
    unverifiedCount: number;
    methodType: StudyMethodType;
  } | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // Hard delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<MaterialRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchMaterials = useCallback(async (query = "") => {
    setLoadingMaterials(true);
    setLoadError(null);
    try {
      const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
      const res = await fetch(`/api/materials${qs}`);
      if (!res.ok) {
        throw new Error(`Failed to load materials (${res.status})`);
      }
      const data = await res.json();
      setMaterials(Array.isArray(data?.materials) ? data.materials : []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Unable to load local library."
      );
    } finally {
      setLoadingMaterials(false);
    }
  }, []);

  useEffect(() => {
    void fetchMaterials();
  }, [fetchMaterials]);

  const handleFileSubmit = async (file: File) => {
    setUploadError(null);
    setScannedWarning(null);
    setUploadSuccess(null);

    if (file.size > MAX_FILE_BYTES) {
      setUploadError(
        `File exceeds the 25 MB limit (${formatBytes(file.size)}). Split chapters into smaller files before uploading.`
      );
      return;
    }

    const safeFileName = sanitizeDisplayName(file.name, "Uploaded File");
    const safeTitle = sanitizeDisplayName(
      safeFileName.replace(/\.[^.]+$/, ""),
      "Uploaded Material"
    );

    setUploading(true);
    setUploadProgress(25);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("title", safeTitle);

      setUploadProgress(55);
      const res = await fetch("/api/materials", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Upload failed (${res.status})`
        );
      }

      setUploadProgress(100);
      const warnings: string[] = Array.isArray(data?.warnings)
        ? data.warnings
        : [];
      if (data?.status === "needs_ocr_warning" || warnings.length > 0) {
        setScannedWarning(
          warnings[0] ||
            "This PDF has very little selectable text and may be a scanned image. Paste the chapter text directly or run OCR before generating reviewers."
        );
      } else {
        setUploadSuccess(
          `Ingested "${safeFileName}" (${data.chunkCount ?? 0} citation-anchored chunks).`
        );
      }
      await fetchMaterials(searchQuery);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Could not parse uploaded file."
      );
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 400);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setScannedWarning(null);
    setUploadSuccess(null);

    if (!pasteText.trim()) {
      setUploadError("Paste lecture notes or chapter text before saving.");
      return;
    }

    setUploading(true);
    setUploadProgress(40);
    try {
      const formData = new FormData();
      formData.append(
        "title",
        sanitizeDisplayName(pasteTitle, "Pasted Lecture Notes")
      );
      formData.append("rawText", pasteText.trim());

      const res = await fetch("/api/materials", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Could not ingest pasted notes (${res.status})`
        );
      }

      setUploadProgress(100);
      setPasteTitle("");
      setPasteText("");
      setUploadSuccess(
        `Saved pasted notes locally (${data.chunkCount ?? 0} citation-anchored chunks).`
      );
      await fetchMaterials(searchQuery);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Could not ingest pasted notes."
      );
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 400);
    }
  };

  const handleGenerateReviewer = async (material: MaterialRecord) => {
    const methodType = selectedMethods[material.id] ?? initialMethod;
    const generationMode = generationModes[material.id] ?? "offline";
    const allowExternalLlm =
      generationMode === "llm" && Boolean(llmConsent[material.id]);
    const maxItems = maxItemsMap[material.id] ?? 15;

    if (generationMode === "llm" && !allowExternalLlm) {
      setGenerateError(
        "Check the per-material external LLM consent box before running LLM-Assisted synthesis."
      );
      return;
    }

    setGeneratingId(material.id);
    setGenerateError(null);
    setGeneratedBanner(null);

    try {
      const res = await fetch("/api/reviewers/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialId: material.id,
          methodType,
          generationMode,
          maxItems,
          allowExternalLlm,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<
        GenerateReviewerResponse & { error?: string }
      >;
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Reviewer generation failed (${res.status})`
        );
      }

      // Only update the persistent privacy badge after generation succeeds, driven by backend privacyScope
      const resolvedScope =
        data.privacyScope === "external" ? "external" : "local";
      setGlobalPrivacyMode(resolvedScope);

      setGeneratedBanner({
        materialId: material.id,
        reviewerSetId: data.reviewerSetId ?? "",
        itemCount: data.itemCount ?? 0,
        unverifiedCount: data.unverifiedCount ?? 0,
        methodType,
      });
      await fetchMaterials(searchQuery);
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : "Could not generate reviewer."
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/materials/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(`Delete failed (${res.status})`);
      }
      const data = (await res.json().catch(() => ({}))) as Partial<DeleteMaterialResponse>;
      const returnedSetIds = Array.isArray(data?.deletedReviewerSetIds)
        ? data.deletedReviewerSetIds.filter(
            (id): id is string => typeof id === "string"
          )
        : [];
      const loadedSetIds = (deleteTarget.reviewerSets ?? []).map((s) => s.id);
      clearMaterialDrafts([...returnedSetIds, ...loadedSetIds]);
      setDeleteTarget(null);
      await fetchMaterials(searchQuery);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not delete material."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Ingestion Card with accessible Radix Tabs */}
      <Card padding="lg" className="space-y-5">
        <Tabs.Root
          value={inputTab}
          onValueChange={(value) => setInputTab(value as "upload" | "paste")}
          className="space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4">
            <div>
              <h2 className="font-editorial text-2xl font-medium text-ink">
                Ingest Study Material
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Parsed locally into page- and section-anchored chunks. Files never
                leave your machine by default.
              </p>
            </div>
            <Tabs.List
              aria-label="Material input mode"
              className="inline-flex rounded-md border border-border-hairline bg-canvas p-0.5"
            >
              <Tabs.Trigger
                value="upload"
                className="inline-flex items-center gap-1.5 rounded border border-transparent px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:border-border-hairline data-[state=active]:bg-surface data-[state=active]:text-ink"
              >
                <CloudArrowUp weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                Upload File
              </Tabs.Trigger>
              <Tabs.Trigger
                value="paste"
                className="inline-flex items-center gap-1.5 rounded border border-transparent px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:border-border-hairline data-[state=active]:bg-surface data-[state=active]:text-ink"
              >
                <NotePencil weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                Paste Lecture Notes
              </Tabs.Trigger>
            </Tabs.List>
          </div>

          {uploading && (
            <div className="space-y-2" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Validating file signature and extracting provenance chunks...</span>
                <span className="font-mono tabular-nums">{uploadProgress}%</span>
              </div>
              <ProgressBar value={uploadProgress} label="Parsing study material" />
            </div>
          )}

          {uploadError && (
            <AlertBanner
              tone="error"
              title="Ingestion error"
              description={uploadError}
            />
          )}

          {scannedWarning && (
            <AlertBanner
              tone="warning"
              title="Low-text / Scanned PDF detected"
              description={scannedWarning}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setInputTab("paste")}
                >
                  Switch to Paste Fallback
                </Button>
              }
            />
          )}

          {uploadSuccess && (
            <AlertBanner tone="success" title={uploadSuccess} />
          )}

          <Tabs.Content value="upload" className="focus:outline-none">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleFileSubmit(file);
              }}
              className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
                dragActive
                  ? "border-ink bg-surface-subtle"
                  : "border-border-control bg-canvas"
              }`}
            >
              <CloudArrowUp
                weight="bold"
                className="h-7 w-7 text-ink-muted"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-medium text-ink">
                Drop .pdf, .docx, .pptx, .md, or .txt here
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Max 25 MB / 300 pages. Magic-byte verified locally.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_EXTS}
                className="sr-only"
                aria-label="Choose study material file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleFileSubmit(file);
                    e.target.value = "";
                  }
                }}
              />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Choose File
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setInputTab("paste")}
                >
                  Paste Lecture Notes Instead
                </Button>
              </div>
            </div>
          </Tabs.Content>

          <Tabs.Content value="paste" className="focus:outline-none">
            <form onSubmit={handlePasteSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="paste-title"
                  className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
                >
                  Material Title
                </label>
                <input
                  id="paste-title"
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder="e.g., Biology Ch. 4 — Cellular Respiration"
                  className="w-full rounded-md border border-border-control bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="paste-content"
                  className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
                >
                  Lecture Notes or Chapter Text (Markdown headings supported)
                </label>
                <textarea
                  id="paste-content"
                  rows={7}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="# Glycolysis&#10;Glycolysis occurs in the cytoplasm and breaks glucose into two pyruvate molecules..."
                  className="w-full rounded-md border border-border-control bg-canvas p-3 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {pasteText.trim()
                    ? `${pasteText.trim().split(/\s+/).length} words`
                    : "0 words"}
                </span>
                <Button type="submit" variant="primary" disabled={uploading}>
                  {uploading ? "Saving..." : "Save & Chunk Locally"}
                </Button>
              </div>
            </form>
          </Tabs.Content>
        </Tabs.Root>
      </Card>

      {/* Library List & Reviewer Generator */}
      <section className="space-y-4" aria-labelledby="uploaded-materials-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="uploaded-materials-heading"
              className="font-editorial text-2xl font-medium text-ink"
            >
              Uploaded Materials
            </h2>
            <p className="text-xs text-ink-muted">
              Stored in local SQLite with cascading hard-delete.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchMaterials(searchQuery);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <MagnifyingGlass
                weight="bold"
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter materials..."
                aria-label="Filter materials"
                className="w-52 rounded-md border border-border-control bg-surface py-1.5 pr-3 pl-8 text-xs text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>
        </div>

        {generateError && (
          <AlertBanner
            tone="error"
            title="Could not generate reviewer"
            description={generateError}
          />
        )}

        {generatedBanner && (
          <AlertBanner
            tone={generatedBanner.unverifiedCount > 0 ? "warning" : "success"}
            title={`Generated ${generatedBanner.itemCount} ${METHOD_META[generatedBanner.methodType].label} items`}
            description={
              generatedBanner.unverifiedCount > 0
                ? `${generatedBanner.unverifiedCount} item(s) flagged as unverified grounding and marked with a warning badge.`
                : "100% of items passed verbatim source-grounding verification."
            }
            action={
              <div className="flex items-center gap-2">
                <Link
                  href={`/study/${generatedBanner.reviewerSetId}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-cta-bg px-3 py-1.5 text-xs font-medium text-cta-fg hover:bg-cta-hover"
                >
                  Open Study Studio
                  <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            }
          />
        )}

        {loadError && (
          <AlertBanner
            tone="error"
            title="Could not load library"
            description={loadError}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void fetchMaterials(searchQuery)}
              >
                Retry
              </Button>
            }
          />
        )}

        {loadingMaterials ? (
          <Card className="space-y-3">
            <div className="h-4 w-48 animate-pulse rounded bg-surface-subtle" />
            <div className="h-3 w-72 animate-pulse rounded bg-surface-subtle" />
          </Card>
        ) : materials.length === 0 ? (
          <EmptyState
            icon={<Books weight="bold" className="h-5 w-5" aria-hidden="true" />}
            title="Your local library is empty"
            description="Upload a lecture PDF, slide deck, Word document, or paste Markdown notes above to build grounded study reviewers."
          />
        ) : (
          <div className="space-y-4">
            {materials.map((material) => {
              const method = selectedMethods[material.id] ?? initialMethod;
              const mode = generationModes[material.id] ?? "offline";
              const consentChecked = Boolean(llmConsent[material.id]);
              const maxItems = maxItemsMap[material.id] ?? 15;
              const isExpanded = expandedMaterialId === material.id;
              const sets: ReviewerSetSummary[] = material.reviewerSets ?? [];

              return (
                <Card key={material.id} className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-hairline pb-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText
                          weight="bold"
                          className="h-4 w-4 text-ink-muted"
                          aria-hidden="true"
                        />
                        <h3 className="text-base font-medium text-ink">
                          {material.title}
                        </h3>
                        <StatusPill tone="neutral">
                          {material.fileType.toUpperCase()}
                        </StatusPill>
                        {material.status === "needs_ocr_warning" && (
                          <StatusPill tone="partial">Needs OCR</StatusPill>
                        )}
                      </div>
                      <p className="font-mono text-xs text-ink-muted tabular-nums">
                        {material.pageCount ? `${material.pageCount} pages · ` : ""}
                        {material.chunkCount} chunks ·{" "}
                        {formatBytes(material.fileSizeBytes)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {material.chunks && material.chunks.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setExpandedMaterialId(isExpanded ? null : material.id)
                          }
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? (
                            <>
                              Hide Provenance
                              <CaretUp weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              Preview Chunks
                              <CaretDown weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                            </>
                          )}
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setDeleteTarget(material)}
                        aria-label={`Delete ${material.title}`}
                      >
                        <Trash weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  </div>

                  {/* Provenance chunk preview */}
                  {isExpanded && material.chunks && (
                    <div className="space-y-2 rounded-lg border border-border-hairline bg-canvas p-4">
                      <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
                        Citation-Anchored Source Chunks (Preview)
                      </p>
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {material.chunks.slice(0, 8).map((chunk) => (
                          <div
                            key={chunk.id}
                            className="rounded border border-border-hairline bg-surface p-3 text-xs"
                          >
                            <div className="mb-1 flex items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                              <span>
                                {chunk.pageOrSlide
                                  ? `Page/Slide ${chunk.pageOrSlide}`
                                  : `Chunk ${chunk.chunkIndex + 1}`}
                                {chunk.sectionHeading
                                  ? ` · ${chunk.sectionHeading}`
                                  : ""}
                              </span>
                              <span>
                                chars {chunk.charStart}-{chunk.charEnd}
                              </span>
                            </div>
                            <p className="line-clamp-3 text-ink-body">
                              {chunk.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Reviewer Generator Controls */}
                  <div className="grid gap-4 lg:grid-cols-12">
                    <div className="space-y-2 lg:col-span-6">
                      <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
                        Study Method
                      </p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {(
                          Object.keys(METHOD_META) as StudyMethodType[]
                        ).map((key) => {
                          const active = method === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setSelectedMethods((prev) => ({
                                  ...prev,
                                  [material.id]: key,
                                }))
                              }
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
                          aria-pressed={mode === "offline"}
                          onClick={() =>
                            setGenerationModes((prev) => ({
                              ...prev,
                              [material.id]: "offline",
                            }))
                          }
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                            mode === "offline"
                              ? "border-ink bg-canvas font-medium text-ink"
                              : "border-border-hairline bg-surface text-ink-muted"
                          }`}
                        >
                          <ShieldCheck weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                          100% Offline
                        </button>
                        <button
                          type="button"
                          aria-pressed={mode === "llm"}
                          onClick={() =>
                            setGenerationModes((prev) => ({
                              ...prev,
                              [material.id]: "llm",
                            }))
                          }
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                            mode === "llm"
                              ? "border-ink bg-canvas font-medium text-ink"
                              : "border-border-hairline bg-surface text-ink-muted"
                          }`}
                        >
                          <Sparkle weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                          LLM (Opt-In)
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 lg:col-span-2">
                      <label
                        htmlFor={`max-items-${material.id}`}
                        className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
                      >
                        Max Items
                      </label>
                      <select
                        id={`max-items-${material.id}`}
                        value={maxItems}
                        onChange={(e) =>
                          setMaxItemsMap((prev) => ({
                            ...prev,
                            [material.id]: Number.parseInt(e.target.value, 10),
                          }))
                        }
                        className="w-full rounded-md border border-border-control bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
                      >
                        <option value={10}>10</option>
                        <option value={15}>15</option>
                        <option value={25}>25</option>
                        <option value={40}>40</option>
                      </select>
                    </div>
                  </div>

                  {mode === "llm" && (
                    <label className="flex items-start gap-2.5 rounded-lg border border-border-hairline bg-partial-bg p-3 text-xs text-partial-fg">
                      <input
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) =>
                          setLlmConsent((prev) => ({
                            ...prev,
                            [material.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 h-4 w-4 accent-ink"
                      />
                      <span>
                        <strong>Explicit Opt-In:</strong> I consent to sending
                        chunks from &ldquo;{material.title}&rdquo; to the
                        configured LLM endpoint. Every generated item will still
                        be checked by the programmatic grounding validator.
                      </span>
                    </label>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-ink-muted">
                      {METHOD_META[method].shortDesc}
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={generatingId === material.id}
                      onClick={() => void handleGenerateReviewer(material)}
                    >
                      {generatingId === material.id
                        ? "Generating..."
                        : "Generate Grounded Reviewer"}
                      <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  {/* Existing Reviewer Sets for this material */}
                  {sets.length > 0 && (
                    <div className="space-y-2 border-t border-border-hairline pt-4">
                      <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
                        Saved Reviewers ({sets.length})
                      </p>
                      <div className="grid gap-2">
                        {sets.map((set) => (
                          <div
                            key={set.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hairline bg-canvas px-3.5 py-2.5"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-ink">
                                {set.title}
                              </span>
                              <StatusPill tone="citation">
                                {METHOD_META[set.methodType]?.label ?? set.methodType}
                              </StatusPill>
                              {(() => {
                                const isExternal = set.privacyScope === "external";
                                const label =
                                  set.generationMode === "llm"
                                    ? isExternal
                                      ? "External LLM"
                                      : "Local LLM"
                                    : "Offline";
                                return (
                                  <StatusPill
                                    tone={isExternal ? "partial" : "recalled"}
                                  >
                                    {label}
                                  </StatusPill>
                                );
                              })()}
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
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Hard-Delete Confirmation Dialog */}
      <Dialog.Root
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-hairline bg-surface p-6 focus:outline-none">
            <div className="flex items-start gap-3">
              <WarningCircle
                weight="bold"
                className="mt-0.5 h-5 w-5 shrink-0 text-missed-fg"
                aria-hidden="true"
              />
              <div className="space-y-2">
                <Dialog.Title className="font-editorial text-xl font-medium text-ink">
                  Hard-delete material?
                </Dialog.Title>
                <Dialog.Description className="text-sm text-ink-muted">
                  This permanently erases{" "}
                  <strong className="text-ink">{deleteTarget?.title}</strong> and
                  cascades across all extracted chunks, reviewer sets, study
                  items, citations, SRS states, blurt attempts, and saved local
                  drafts. This cannot be undone.
                </Dialog.Description>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button variant="secondary" size="sm" disabled={deleting}>
                  Cancel
                </Button>
              </Dialog.Close>
              <Button
                variant="danger"
                size="sm"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? "Erasing..." : "Permanently Delete"}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
