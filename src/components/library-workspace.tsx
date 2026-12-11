"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowRight,
  Books,
  CaretDown,
  CaretUp,
  DownloadSimple,
  FileText,
  FolderOpen,
  FolderPlus,
  MagnifyingGlass,
  PencilSimple,
  ShieldCheck,
  Sparkle,
  Trash,
  Tray,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  StatusPill,
} from "@/components/ui/primitives";
import { AskBasti, SavedWork } from "@/components/ask-basti";
import {
  BatchUploadPanel,
  formatBytes,
} from "@/components/batch-upload-panel";
import { GuidedStudy } from "@/components/guided-study";
import { SpaceReviewerGenerator } from "@/components/space-reviewer-generator";
import type {
  DeleteMaterialResponse,
  DeleteSpaceResponse,
  GenerateReviewerResponse,
  GenerationMode,
  MaterialRecord,
  ReviewerSetSummary,
  SpacesResponse,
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

function clearMaterialDrafts(
  setIds: Iterable<string>,
  itemIds?: Iterable<string>
) {
  try {
    const idList = [...new Set(setIds)].filter(Boolean);
    const itemIdSet = new Set(
      itemIds ? [...itemIds].filter(Boolean) : []
    );
    if (idList.length === 0 && itemIdSet.size === 0) return;

    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;

      let matched = false;
      for (const setId of idList) {
        if (
          key === `basti:blurt-draft:${setId}` ||
          key.startsWith(`basti:recall-draft:${setId}:`)
        ) {
          matched = true;
          break;
        }
      }

      if (!matched && itemIdSet.size > 0 && key.startsWith("basti:recall-draft:")) {
        const suffix = key.slice("basti:recall-draft:".length);
        const sepIdx = suffix.indexOf(":");
        if (sepIdx !== -1) {
          const itemId = suffix.slice(sepIdx + 1);
          if (itemIdSet.has(itemId)) {
            matched = true;
          }
        }
      }

      if (matched) {
        keysToRemove.push(key);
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
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const defaultTab = requestedTab === "notes" || requestedTab === "saved" ? requestedTab
    : searchParams.get("recommended") || (searchParams.get("material") && requestedTab !== "ask") ? "notes" : "ask";
  const [tab, setTab] = useState<"ask" | "notes" | "saved">(defaultTab);
  useEffect(() => setTab(defaultTab), [defaultTab]);
  const spaceParam = searchParams.get("space");
  const recommendedParam = searchParams.get("recommended");
  const initialMethod: StudyMethodType =
    recommendedParam === "blurting" ||
    recommendedParam === "active_recall" ||
    recommendedParam === "self_explanation" ||
    recommendedParam === "flashcards"
      ? recommendedParam
      : "blurting";

  // Spaces state
  const [spaces, setSpaces] = useState<SpaceSummary[]>([]);
  const [unfiledCount, setUnfiledCount] = useState(0);
  const [spacesLoaded, setSpacesLoaded] = useState(false);
  const [selectedSpaceKey, setSelectedSpaceKey] = useState<string>(
    spaceParam || "unfiled"
  );

  // Create Space dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newSpaceTitle, setNewSpaceTitle] = useState("");
  const [newSpaceDesc, setNewSpaceDesc] = useState("");
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [spaceActionError, setSpaceActionError] = useState<string | null>(null);

  // Edit Space dialog
  const [editOpen, setEditOpen] = useState(false);
  const [editSpaceTitle, setEditSpaceTitle] = useState("");
  const [editSpaceDesc, setEditSpaceDesc] = useState("");
  const [savingSpace, setSavingSpace] = useState(false);

  // Delete Space dialog
  const [deleteSpaceTarget, setDeleteSpaceTarget] =
    useState<SpaceSummary | null>(null);
  const [deletingSpace, setDeletingSpace] = useState(false);

  // Materials state
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [movingMaterialId, setMovingMaterialId] = useState<string | null>(null);

  const [expandedChunksId, setExpandedChunksId] = useState<string | null>(null);
  const [expandedSingleGenId, setExpandedSingleGenId] = useState<string | null>(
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
  const [focusByMaterial, setFocusByMaterial] = useState<Record<string, string>>({});
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [generatedBanner, setGeneratedBanner] = useState<{
    materialId: string;
    reviewerSetId: string;
    itemCount: number;
    unverifiedCount: number;
    excerptCount: number;
    requestedCount: number;
    methodType: StudyMethodType;
  } | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // Hard delete material confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<MaterialRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeSpace = useMemo(
    () =>
      selectedSpaceKey === "unfiled"
        ? null
        : spaces.find((s) => s.id === selectedSpaceKey) ?? null,
    [selectedSpaceKey, spaces]
  );

  const selectSpace = useCallback(
    (key: string) => {
      setMaterials([]);
      setSelectedSpaceKey(key);
      const next = new URLSearchParams(searchParams.toString());
      next.set("space", key);
      router.replace(`/library?${next.toString()}`, { scroll: false });
    },
    [router, searchParams]
  );

  const fetchSpaces = useCallback(async (): Promise<SpacesResponse | null> => {
    try {
      const res = await fetch("/api/spaces");
      if (!res.ok) {
        throw new Error(`Failed to load spaces (${res.status})`);
      }
      const data = (await res.json()) as SpacesResponse;
      const list = Array.isArray(data?.spaces) ? data.spaces : [];
      setSpaces(list);
      setUnfiledCount(data?.unfiledMaterialCount ?? 0);
      setSpacesLoaded(true);
      return {
        spaces: list,
        totalCount: data?.totalCount ?? list.length,
        unfiledMaterialCount: data?.unfiledMaterialCount ?? 0,
      };
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Unable to load Course Spaces."
      );
      setSpacesLoaded(true);
      return null;
    }
  }, []);

  const fetchMaterials = useCallback(
    async (spaceKey: string, query = "") => {
      setLoadingMaterials(true);
      setLoadError(null);
      try {
        const params = new URLSearchParams();
        params.set("spaceId", spaceKey);
        if (query.trim()) {
          params.set("q", query.trim());
        }
        const res = await fetch(`/api/materials?${params.toString()}`);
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
    },
    []
  );

  // Initial load of Spaces + resolve default active selection
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetchSpaces();
      if (cancelled || !res) return;

      if (spaceParam) {
        if (
          spaceParam === "unfiled" ||
          res.spaces.some((s) => s.id === spaceParam)
        ) {
          setSelectedSpaceKey(spaceParam);
        } else {
          setSelectedSpaceKey(res.spaces[0]?.id ?? "unfiled");
        }
      } else {
        setSelectedSpaceKey(res.spaces[0]?.id ?? "unfiled");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchSpaces, spaceParam]);

  // Load materials whenever selected space changes
  useEffect(() => {
    if (!spacesLoaded) return;
    void fetchMaterials(selectedSpaceKey, searchQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSpaceKey, spacesLoaded]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      fetchSpaces(),
      fetchMaterials(selectedSpaceKey, searchQuery),
    ]);
  }, [fetchMaterials, fetchSpaces, searchQuery, selectedSpaceKey]);

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpaceActionError(null);
    if (!newSpaceTitle.trim()) {
      setSpaceActionError("Enter a title for the new Space.");
      return;
    }

    setCreatingSpace(true);
    try {
      const res = await fetch("/api/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newSpaceTitle.trim(),
          description: newSpaceDesc.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Could not create Space (${res.status})`
        );
      }

      setNewSpaceTitle("");
      setNewSpaceDesc("");
      setCreateOpen(false);
      await fetchSpaces();
      if (typeof data?.id === "string") {
        selectSpace(data.id);
      }
    } catch (err) {
      setSpaceActionError(
        err instanceof Error ? err.message : "Could not create Space."
      );
    } finally {
      setCreatingSpace(false);
    }
  };

  const openEditSpaceDialog = (space: SpaceSummary) => {
    setEditSpaceTitle(space.title);
    setEditSpaceDesc(space.description);
    setSpaceActionError(null);
    setEditOpen(true);
  };

  const handleSaveSpaceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSpace) return;
    setSpaceActionError(null);

    if (!editSpaceTitle.trim()) {
      setSpaceActionError("Space title cannot be empty.");
      return;
    }

    setSavingSpace(true);
    try {
      const res = await fetch(`/api/spaces/${activeSpace.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editSpaceTitle.trim(),
          description: editSpaceDesc.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Could not update Space (${res.status})`
        );
      }
      setEditOpen(false);
      await fetchSpaces();
    } catch (err) {
      setSpaceActionError(
        err instanceof Error ? err.message : "Could not update Space."
      );
    } finally {
      setSavingSpace(false);
    }
  };

  const handleConfirmDeleteSpace = async () => {
    if (!deleteSpaceTarget) return;
    setDeletingSpace(true);
    try {
      const res = await fetch(`/api/spaces/${deleteSpaceTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(`Delete Space failed (${res.status})`);
      }
      const data = (await res
        .json()
        .catch(() => ({}))) as Partial<DeleteSpaceResponse>;
      const returnedSetIds = Array.isArray(data?.deletedReviewerSetIds)
        ? data.deletedReviewerSetIds.filter(
            (id): id is string => typeof id === "string"
          )
        : [];
      const returnedItemIds = Array.isArray(data?.deletedStudyItemIds)
        ? data.deletedStudyItemIds.filter(
            (id): id is string => typeof id === "string"
          )
        : [];
      const loadedSpaceSetIds = (deleteSpaceTarget.reviewerSets ?? []).map(
        (s) => s.id
      );
      const loadedMatSetIds = materials
        .filter((m) => m.spaceId === deleteSpaceTarget.id)
        .flatMap((m) => (m.reviewerSets ?? []).map((s) => s.id));
      clearMaterialDrafts(
        [...returnedSetIds, ...loadedSpaceSetIds, ...loadedMatSetIds],
        returnedItemIds
      );

      const deletedId = deleteSpaceTarget.id;
      setDeleteSpaceTarget(null);
      const updated = await fetchSpaces();
      const remaining = (updated?.spaces ?? []).filter(
        (s) => s.id !== deletedId
      );
      selectSpace(remaining[0]?.id ?? "unfiled");
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not delete Space."
      );
    } finally {
      setDeletingSpace(false);
    }
  };

  const handleMoveMaterial = async (
    material: MaterialRecord,
    targetSpaceId: string | null
  ) => {
    setMovingMaterialId(material.id);
    setLoadError(null);
    try {
      const res = await fetch(`/api/materials/${material.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: targetSpaceId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Could not move lecture (${res.status})`
        );
      }
      await refreshAll();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not move lecture."
      );
    } finally {
      setMovingMaterialId(null);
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
          focus: focusByMaterial[material.id],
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

      setGeneratedBanner({
        materialId: material.id,
        reviewerSetId: data.reviewerSetId ?? "",
        itemCount: data.itemCount ?? 0,
        unverifiedCount: data.unverifiedCount ?? 0,
        excerptCount: data.excerptCount ?? 0,
        requestedCount: data.requestedCount ?? maxItems,
        methodType,
      });
      await refreshAll();
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : "Could not generate reviewer."
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const handleConfirmDeleteMaterial = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/materials/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(`Delete failed (${res.status})`);
      }
      const data = (await res
        .json()
        .catch(() => ({}))) as Partial<DeleteMaterialResponse>;
      const returnedSetIds = Array.isArray(data?.deletedReviewerSetIds)
        ? data.deletedReviewerSetIds.filter(
            (id): id is string => typeof id === "string"
          )
        : [];
      const returnedItemIds = Array.isArray(data?.deletedStudyItemIds)
        ? data.deletedStudyItemIds.filter(
            (id): id is string => typeof id === "string"
          )
        : [];
      const loadedSetIds = (deleteTarget.reviewerSets ?? []).map((s) => s.id);
      clearMaterialDrafts([...returnedSetIds, ...loadedSetIds], returnedItemIds);
      setDeleteTarget(null);
      await refreshAll();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not delete material."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
      <section aria-label="Course Spaces" className="space-y-3 md:border-r md:border-border-hairline md:pr-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-editorial text-xl">Courses</h1>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setSpaceActionError(null);
              setCreateOpen(true);
            }}
          >
            <FolderPlus weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            New Space
          </Button>
        </div>

        <div className="flex flex-wrap gap-2 md:flex-col">
          {spaces.map((space) => {
            const active = selectedSpaceKey === space.id;
            return (
              <button
                key={space.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectSpace(space.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? "border-ink bg-surface font-medium text-ink"
                    : "border-border-hairline bg-canvas text-ink-muted hover:border-border-strong hover:text-ink"
                }`}
              >
                <FolderOpen weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="max-w-[180px] truncate">{space.title}</span>

              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={selectedSpaceKey === "unfiled"}
            onClick={() => selectSpace("unfiled")}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-left text-xs transition-colors ${
              selectedSpaceKey === "unfiled"
                ? "border-ink bg-surface font-medium text-ink"
                : "border-border-hairline bg-canvas text-ink-muted hover:border-border-strong hover:text-ink"
            }`}
          >
            <Tray weight="bold" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Unfiled / Quick Notes</span>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              {unfiledCount}
            </span>
          </button>
        </div>
      </section>

      <div className="min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <h2 className="font-editorial text-3xl">{activeSpace?.title ?? "Unfiled notes"}</h2>
        {activeSpace && <details className="relative text-sm">
          <summary className="cursor-pointer rounded-md px-2 py-1 text-ink-muted">Course settings</summary>
          <div className="absolute right-0 z-20 mt-1 grid min-w-40 gap-2 rounded-lg border border-border-hairline bg-surface p-2 shadow-sm">
            <Button variant="ghost" size="sm" onClick={() => openEditSpaceDialog(activeSpace)}>Rename / Edit</Button>
            <Button variant="danger" size="sm" onClick={() => setDeleteSpaceTarget(activeSpace)}>Delete Space</Button>
          </div>
        </details>}
      </header>
      <nav aria-label="Course workspace" className="flex gap-5 border-b border-border-hairline">
        {(["ask", "notes", "saved"] as const).map((pane) => <button key={pane} type="button"
          aria-current={tab === pane ? "page" : undefined} onClick={() => setTab(pane)}
          className={`border-b-2 px-1 pb-2 text-sm transition-colors ${tab === pane ? "border-cta-bg font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}>
          {{ ask: "Ask", notes: "Notes", saved: "Saved" }[pane]}
        </button>)}
      </nav>
      {tab === "ask" && selectedSpaceKey !== "unfiled" && !activeSpace && <p role="status" className="py-8 text-sm text-ink-muted">Loading course?</p>}
      {tab === "ask" && (selectedSpaceKey === "unfiled" || activeSpace) && <AskBasti key={activeSpace?.id ?? "unfiled"} space={activeSpace} materials={materials}
        initialPrompt={searchParams.get("draft") ?? undefined} initialFocus={searchParams.get("focus") ?? undefined}
        initialSources={searchParams.getAll("source")} onGenerated={refreshAll} onNotes={() => setTab("notes")} />}
      {tab === "saved" && <div className="basti-pane py-5"><SavedWork sets={[
        ...(activeSpace?.reviewerSets ?? []), ...materials.flatMap((material) => material.reviewerSets),
      ]} /></div>}
      <div hidden={tab !== "notes"} className="basti-pane space-y-6 py-5">
      <GuidedStudy key={activeSpace?.id ?? "unfiled"} space={activeSpace} materials={materials}
        initialMaterial={searchParams.get("material")} suggested={recommendedParam ? initialMethod : undefined} />

      {/* Multi-File Batch Upload & Paste Panel */}
      <BatchUploadPanel
        spaceId={activeSpace?.id ?? null}
        spaceTitle={activeSpace?.title ?? null}
        onBatchComplete={refreshAll}
      />

      {/* Primary Space Reviewer Synthesis Card (inside an active Space) */}
      {activeSpace && (
        <SpaceReviewerGenerator
          space={activeSpace}
          materials={
            activeSpace.materials?.length
              ? activeSpace.materials
              : materials.filter((m) => m.spaceId === activeSpace.id)
          }
          initialMethod={initialMethod}
          onGenerated={refreshAll}
        />
      )}

      {/* Lectures / Materials List */}
      <section className="space-y-4" aria-labelledby="uploaded-materials-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="uploaded-materials-heading"
              className="font-editorial text-2xl font-medium text-ink"
            >
              {activeSpace
                ? `Lectures in ${activeSpace.title}`
                : "Unfiled Materials"}
            </h2>
            <p className="text-xs text-ink-muted">
              Stored in local SQLite with cascading hard-delete.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchMaterials(selectedSpaceKey, searchQuery);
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
                placeholder="Filter lectures..."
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
            tone={generatedBanner.itemCount < generatedBanner.requestedCount ? "warning" : "success"}
            title={`Generated ${generatedBanner.itemCount} ${METHOD_META[generatedBanner.methodType].label} items from ${generatedBanner.excerptCount} source passages`}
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

        {loadError && (
          <AlertBanner
            tone="error"
            title="Could not load library"
            description={loadError}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void refreshAll()}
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
            title={
              activeSpace
                ? `No lectures in ${activeSpace.title} yet`
                : "No unfiled materials yet"
            }
            description={
              activeSpace
                ? "Drop one or multiple PDFs, slide decks, or Markdown notes above to populate this Space."
                : "Upload files or paste lecture notes above, or create a Course Space to group lectures together."
            }
          />
        ) : (
          <div className="space-y-4">
            {materials.map((material) => {
              const method = selectedMethods[material.id] ?? initialMethod;
              const mode = generationModes[material.id] ?? "offline";
              const consentChecked = Boolean(llmConsent[material.id]);
              const maxItems = maxItemsMap[material.id] ?? 15;
              const isExpanded = expandedChunksId === material.id;
              const showSingleGen =
                !activeSpace || expandedSingleGenId === material.id;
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

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Move to Space select */}
                      <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                        <span className="sr-only">
                          Move {material.title} to Space
                        </span>
                        <select
                          aria-label={`Move ${material.title} to Space`}
                          value={material.spaceId ?? ""}
                          disabled={movingMaterialId === material.id}
                          onChange={(e) =>
                            void handleMoveMaterial(
                              material,
                              e.target.value || null
                            )
                          }
                          className="rounded-md border border-border-control bg-canvas px-2 py-1 text-xs text-ink"
                        >
                          <option value="">Unfiled / Quick Notes</option>
                          {spaces.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              Space: {sp.title}
                            </option>
                          ))}
                        </select>
                      </label>

                      {material.chunks && material.chunks.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setExpandedChunksId(isExpanded ? null : material.id)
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

                      {activeSpace && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setExpandedSingleGenId(
                              expandedSingleGenId === material.id
                                ? null
                                : material.id
                            )
                          }
                          aria-expanded={expandedSingleGenId === material.id}
                        >
                          Single-Lecture Reviewer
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

                  {/* Per-Material Reviewer Generator Controls */}
                  {showSingleGen && (
                    <div className="space-y-4">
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
                              Quick extraction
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
                              AI generation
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
                                [material.id]: Number.parseInt(
                                  e.target.value,
                                  10
                                ),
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
                            <strong>Explicit Opt-In:</strong> I consent to
                            sending chunks from &ldquo;{material.title}&rdquo;
                            to the configured LLM endpoint. Every generated item
                            will still be checked by the programmatic grounding
                            validator.
                          </span>
                        </label>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-ink-muted">
                          <label className="mb-2 grid gap-1 text-sm">Focus topic (optional)
                            <input className="rounded border border-border-control bg-canvas p-2" maxLength={200}
                              value={focusByMaterial[material.id] ?? ""}
                              onChange={(e) => setFocusByMaterial((all) => ({ ...all, [material.id]: e.target.value }))} />
                          </label>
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
                    </div>
                  )}

                  {/* Existing Reviewer Sets for this material */}
                  {sets.length > 0 && (
                    <div className="space-y-2 border-t border-border-hairline pt-4">
                      <p className="text-xs font-medium uppercase tracking-[0.05em] text-ink-muted">
                        Saved Reviewers ({sets.length})
                      </p>
                      <div className="grid gap-2">
                        {sets.map((set) => {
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
                                  {(METHOD_META as Partial<Record<string, { label: string }>>)[set.methodType]?.label ??
                                    set.methodType}
                                </StatusPill>
                                <StatusPill
                                  tone={isExternal ? "partial" : "recalled"}
                                >
                                  {scopeLabel}
                                </StatusPill>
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
            })}
          </div>
        )}
      </section>

      </div>
      </div>

      {/* New Space Dialog */}
      <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-hairline bg-surface p-6 focus:outline-none">
            <Dialog.Title className="font-editorial text-xl font-medium text-ink">
              Create Course Space
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-xs text-ink-muted">
              Group related lecture slides, PDFs, and notes under one subject so
              you can synthesize combined reviewers.
            </Dialog.Description>

            {spaceActionError && (
              <div className="mt-3">
                <AlertBanner tone="error" title={spaceActionError} />
              </div>
            )}

            <form onSubmit={handleCreateSpace} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-space-title"
                  className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
                >
                  Space Title
                </label>
                <input
                  id="new-space-title"
                  type="text"
                  required
                  value={newSpaceTitle}
                  onChange={(e) => setNewSpaceTitle(e.target.value)}
                  placeholder="e.g., Biology 101 — Cell Biology"
                  className="w-full rounded-md border border-border-control bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-space-desc"
                  className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
                >
                  Description (Optional)
                </label>
                <textarea
                  id="new-space-desc"
                  rows={3}
                  value={newSpaceDesc}
                  onChange={(e) => setNewSpaceDesc(e.target.value)}
                  placeholder="Midterm 1 chapters, lecture slides, and lab notes"
                  className="w-full rounded-md border border-border-control bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button variant="secondary" size="sm" disabled={creatingSpace}>
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" variant="primary" size="sm" disabled={creatingSpace}>
                  {creatingSpace ? "Creating..." : "Create Space"}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Edit Space Dialog */}
      <Dialog.Root open={editOpen} onOpenChange={setEditOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-hairline bg-surface p-6 focus:outline-none">
            <Dialog.Title className="font-editorial text-xl font-medium text-ink">
              Edit Course Space
            </Dialog.Title>

            {spaceActionError && (
              <div className="mt-3">
                <AlertBanner tone="error" title={spaceActionError} />
              </div>
            )}

            <form onSubmit={handleSaveSpaceEdit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-space-title"
                  className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
                >
                  Space Title
                </label>
                <input
                  id="edit-space-title"
                  type="text"
                  required
                  value={editSpaceTitle}
                  onChange={(e) => setEditSpaceTitle(e.target.value)}
                  className="w-full rounded-md border border-border-control bg-canvas px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-space-desc"
                  className="block text-xs font-medium uppercase tracking-[0.05em] text-ink-muted"
                >
                  Description
                </label>
                <textarea
                  id="edit-space-desc"
                  rows={3}
                  value={editSpaceDesc}
                  onChange={(e) => setEditSpaceDesc(e.target.value)}
                  className="w-full rounded-md border border-border-control bg-canvas p-3 text-sm text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button variant="secondary" size="sm" disabled={savingSpace}>
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" variant="primary" size="sm" disabled={savingSpace}>
                  {savingSpace ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete Space Confirmation Dialog */}
      <Dialog.Root
        open={Boolean(deleteSpaceTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteSpaceTarget(null);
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
                  Hard-delete Space?
                </Dialog.Title>
                <Dialog.Description className="text-sm text-ink-muted">
                  This permanently erases{" "}
                  <strong className="text-ink">
                    {deleteSpaceTarget?.title}
                  </strong>{" "}
                  and cascades across all {deleteSpaceTarget?.materialCount ?? 0}{" "}
                  lectures, chunks, Space & lecture reviewers, study items, SRS
                  states, and saved local drafts. This cannot be undone.
                </Dialog.Description>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button variant="secondary" size="sm" disabled={deletingSpace}>
                  Cancel
                </Button>
              </Dialog.Close>
              <Button
                variant="danger"
                size="sm"
                disabled={deletingSpace}
                onClick={() => void handleConfirmDeleteSpace()}
              >
                {deletingSpace ? "Erasing..." : "Permanently Delete Space"}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Hard-Delete Material Confirmation Dialog */}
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
                onClick={() => void handleConfirmDeleteMaterial()}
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
