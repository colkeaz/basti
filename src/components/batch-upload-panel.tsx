"use client";

import React, { useCallback, useRef, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import {
  CheckCircle,
  CloudArrowUp,
  NotePencil,
  SpinnerGap,
  Trash,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  ProgressBar,
  StatusPill,
} from "@/components/ui/primitives";
import type { MaterialUploadResponse } from "@/components/types";

export const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const ACCEPTED_EXTS = ".pdf,.docx,.pptx,.md,.txt";
const MAX_CONCURRENCY = 2;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeDisplayName(
  raw: string,
  fallback = "Uploaded Material"
): string {
  const cleaned = raw
    .replace(
      /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g,
      ""
    )
    .replace(/[\\/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 200) : fallback;
}

type QueueItemStatus =
  | "queued"
  | "uploading"
  | "ingested"
  | "needs_ocr"
  | "failed";

interface BatchQueueItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  status: QueueItemStatus;
  chunkCount?: number;
  message?: string;
}

interface UploadTask {
  id: string;
  file: File;
  safeTitle: string;
  targetSpaceId: string | null;
}

export interface BatchUploadPanelProps {
  spaceId: string | null;
  spaceTitle: string | null;
  onBatchComplete: () => Promise<void> | void;
}

export function BatchUploadPanel({
  spaceId,
  spaceTitle,
  onBatchComplete,
}: BatchUploadPanelProps) {
  const [inputTab, setInputTab] = useState<"upload" | "paste">("upload");
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);

  // Global component-scoped worker pool enforcing MAX_CONCURRENCY across overlapping drops/selections
  const pendingTasksRef = useRef<UploadTask[]>([]);
  const activeWorkersRef = useRef(0);
  const onBatchCompleteRef = useRef(onBatchComplete);
  onBatchCompleteRef.current = onBatchComplete;

  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [pasteSaving, setPasteSaving] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pasteSuccess, setPasteSuccess] = useState<string | null>(null);

  const updateItem = useCallback(
    (id: string, patch: Partial<BatchQueueItem>) => {
      setQueue((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const pumpQueue = useCallback(() => {
    while (
      activeWorkersRef.current < MAX_CONCURRENCY &&
      pendingTasksRef.current.length > 0
    ) {
      activeWorkersRef.current += 1;
      setBatchRunning(true);

      void (async () => {
        try {
          while (pendingTasksRef.current.length > 0) {
            const task = pendingTasksRef.current.shift();
            if (!task) break;

            updateItem(task.id, { status: "uploading", message: undefined });

            try {
              const formData = new FormData();
              formData.append("file", task.file);
              formData.append("title", task.safeTitle);
              if (task.targetSpaceId) {
                formData.append("spaceId", task.targetSpaceId);
              }

              const res = await fetch("/api/materials", {
                method: "POST",
                body: formData,
              });
              const data = (await res.json().catch(() => ({}))) as Partial<
                MaterialUploadResponse & { error?: string }
              >;

              if (!res.ok) {
                throw new Error(
                  typeof data?.error === "string"
                    ? data.error
                    : `Upload failed (${res.status})`
                );
              }

              const warnings = Array.isArray(data?.warnings)
                ? data.warnings
                : [];
              if (data?.status === "needs_ocr_warning" || warnings.length > 0) {
                updateItem(task.id, {
                  status: "needs_ocr",
                  chunkCount: data.chunkCount ?? 0,
                  message:
                    warnings[0] ||
                    "Low selectable text detected. Paste chapter text directly or run OCR.",
                });
              } else {
                updateItem(task.id, {
                  status: "ingested",
                  chunkCount: data.chunkCount ?? 0,
                });
              }
            } catch (err) {
              updateItem(task.id, {
                status: "failed",
                message:
                  err instanceof Error
                    ? err.message
                    : "Could not parse uploaded file.",
              });
            }
          }
        } finally {
          activeWorkersRef.current = Math.max(0, activeWorkersRef.current - 1);
          if (
            activeWorkersRef.current === 0 &&
            pendingTasksRef.current.length === 0
          ) {
            setBatchRunning(false);
            void onBatchCompleteRef.current();
          } else if (pendingTasksRef.current.length > 0) {
            pumpQueue();
          }
        }
      })();
    }
  }, [updateItem]);

  const enqueueFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;

      const entries = files.map((file, idx) => {
        const safeFileName = sanitizeDisplayName(file.name, "Uploaded File");
        const id = `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
        const tooLarge = file.size > MAX_FILE_BYTES;
        return {
          task: {
            id,
            file,
            safeTitle: sanitizeDisplayName(
              safeFileName.replace(/\.[^.]+$/, ""),
              "Uploaded Material"
            ),
            targetSpaceId: spaceId,
          } satisfies UploadTask,
          item: {
            id,
            fileName: safeFileName,
            sizeBytes: file.size,
            status: (tooLarge ? "failed" : "queued") as QueueItemStatus,
            message: tooLarge
              ? `Exceeds 25 MB limit (${formatBytes(file.size)}). Split chapters before uploading.`
              : undefined,
          } satisfies BatchQueueItem,
        };
      });

      setQueue((prev) => [...entries.map((e) => e.item), ...prev]);

      const uploadable = entries
        .filter((e) => e.item.status === "queued")
        .map((e) => e.task);
      if (uploadable.length === 0) return;

      pendingTasksRef.current.push(...uploadable);
      pumpQueue();
    },
    [pumpQueue, spaceId]
  );

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasteError(null);
    setPasteSuccess(null);

    if (!pasteText.trim()) {
      setPasteError("Paste lecture notes or chapter text before saving.");
      return;
    }

    setPasteSaving(true);
    try {
      const formData = new FormData();
      formData.append(
        "title",
        sanitizeDisplayName(pasteTitle, "Pasted Lecture Notes")
      );
      formData.append("rawText", pasteText.trim());
      if (spaceId) {
        formData.append("spaceId", spaceId);
      }

      const res = await fetch("/api/materials", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as Partial<
        MaterialUploadResponse & { error?: string }
      >;
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Could not ingest pasted notes (${res.status})`
        );
      }

      setPasteTitle("");
      setPasteText("");
      setPasteSuccess(
        `Saved pasted notes locally (${data.chunkCount ?? 0} citation-anchored chunks).`
      );
      await onBatchComplete();
    } catch (err) {
      setPasteError(
        err instanceof Error ? err.message : "Could not ingest pasted notes."
      );
    } finally {
      setPasteSaving(false);
    }
  };

  const completedCount = queue.filter(
    (q) =>
      q.status === "ingested" || q.status === "needs_ocr" || q.status === "failed"
  ).length;
  const hasCompleted = completedCount > 0;
  const latestNeedsOcr = queue.find((item) => item.status === "needs_ocr");
  const targetLabel = spaceTitle ? `Space: ${spaceTitle}` : "Unfiled / Quick Notes";

  return (
    <Card padding="lg" className="space-y-5">
      <Tabs.Root
        value={inputTab}
        onValueChange={(value) => setInputTab(value as "upload" | "paste")}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-2xl font-medium text-ink">
                Ingest Study Material
              </h2>
              <StatusPill tone="neutral">{targetLabel}</StatusPill>
            </div>
            <p className="text-xs text-ink-muted">
              Drop one or multiple lectures at once. Parsed locally into page-
              and section-anchored chunks.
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
              Upload Files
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

        <Tabs.Content value="upload" className="space-y-4 focus:outline-none">
          {latestNeedsOcr && (
            <AlertBanner
              tone="warning"
              title="Low-text / Scanned PDF detected"
              description={
                latestNeedsOcr.message ||
                "This PDF has very little selectable text and may be a scanned image. Paste the chapter text directly or run OCR before generating reviewers."
              }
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

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const dropped = Array.from(e.dataTransfer.files ?? []);
              if (dropped.length > 0) void enqueueFiles(dropped);
            }}
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-9 text-center transition-colors ${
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
              Drop one or multiple .pdf, .docx, .pptx, .md, or .txt files here
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Max 25 MB / 300 pages per file. Magic-byte verified locally (2
              concurrent uploads).
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_EXTS}
              className="sr-only"
              aria-label="Choose study material files"
              onChange={(e) => {
                const selected = Array.from(e.target.files ?? []);
                if (selected.length > 0) {
                  void enqueueFiles(selected);
                  e.target.value = "";
                }
              }}
            />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose Files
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

          {queue.length > 0 && (
            <div className="space-y-3 rounded-lg border border-border-hairline bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5" aria-live="polite">
                  <p className="font-mono text-xs font-medium text-ink tabular-nums">
                    Uploaded {completedCount} of {queue.length} file
                    {queue.length === 1 ? "" : "s"}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Partial-failure safe: valid files finish even if another
                    file fails validation.
                  </p>
                </div>
                {hasCompleted && !batchRunning && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setQueue((prev) =>
                        prev.filter(
                          (item) =>
                            item.status === "queued" ||
                            item.status === "uploading"
                        )
                      )
                    }
                  >
                    <Trash weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear completed
                  </Button>
                )}
              </div>

              <ProgressBar
                value={completedCount}
                max={queue.length}
                label="Batch upload progress"
              />

              <ul className="space-y-2">
                {queue.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2 rounded-md border border-border-hairline bg-surface px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-xs font-medium text-ink">
                        {item.fileName}
                      </p>
                      <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {formatBytes(item.sizeBytes)}
                      </p>
                      {item.message && (
                        <p
                          className={`text-xs ${
                            item.status === "failed"
                              ? "text-missed-fg"
                              : "text-partial-fg"
                          }`}
                        >
                          {item.status === "failed"
                            ? `Failed: ${item.message}`
                            : item.message}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {item.status === "queued" && (
                        <StatusPill tone="neutral">Queued</StatusPill>
                      )}
                      {item.status === "uploading" && (
                        <StatusPill
                          tone="citation"
                          icon={
                            <SpinnerGap
                              weight="bold"
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          }
                        >
                          Uploading
                        </StatusPill>
                      )}
                      {item.status === "ingested" && (
                        <StatusPill
                          tone="recalled"
                          icon={
                            <CheckCircle
                              weight="bold"
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          }
                        >
                          Ingested ({item.chunkCount ?? 0} chunks)
                        </StatusPill>
                      )}
                      {item.status === "needs_ocr" && (
                        <>
                          <StatusPill
                            tone="partial"
                            icon={
                              <WarningCircle
                                weight="bold"
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            }
                          >
                            Needs OCR
                          </StatusPill>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setInputTab("paste")}
                          >
                            Paste Fallback
                          </Button>
                        </>
                      )}
                      {item.status === "failed" && (
                        <StatusPill
                          tone="missed"
                          icon={
                            <XCircle
                              weight="bold"
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          }
                        >
                          Failed
                        </StatusPill>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content value="paste" className="space-y-4 focus:outline-none">
          {pasteError && (
            <AlertBanner
              tone="error"
              title="Ingestion error"
              description={pasteError}
            />
          )}
          {pasteSuccess && <AlertBanner tone="success" title={pasteSuccess} />}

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
              <Button type="submit" variant="primary" disabled={pasteSaving}>
                {pasteSaving ? "Saving..." : "Save & Chunk Locally"}
              </Button>
            </div>
          </form>
        </Tabs.Content>
      </Tabs.Root>
    </Card>
  );
}
