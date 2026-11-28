"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Books,
  Cards,
  Compass,
  FileText,
  FolderOpen,
  Lightning,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  StatusPill,
} from "@/components/ui/primitives";
import type {
  DueItemsResponse,
  MaterialRecord,
  SpacesResponse,
  SpaceSummary,
} from "@/components/types";

export function DashboardView() {
  const [dueData, setDueData] = useState<DueItemsResponse | null>(null);
  const [spaces, setSpaces] = useState<SpaceSummary[]>([]);
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dueRes, spacesRes, matRes] = await Promise.all([
        fetch("/api/study/srs/due?limit=20"),
        fetch("/api/spaces"),
        fetch("/api/materials"),
      ]);

      if (!dueRes.ok || !spacesRes.ok || !matRes.ok) {
        throw new Error("Could not load local study status.");
      }

      const dueJson = (await dueRes.json()) as DueItemsResponse;
      const spacesJson = (await spacesRes.json()) as SpacesResponse;
      const matJson = await matRes.json();

      setDueData({
        dueCount: dueJson?.dueCount ?? 0,
        items: Array.isArray(dueJson?.items) ? dueJson.items : [],
      });
      setSpaces(Array.isArray(spacesJson?.spaces) ? spacesJson.spaces : []);
      setMaterials(Array.isArray(matJson?.materials) ? matJson.materials : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to local SQLite study store."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const weakItems = (dueData?.items ?? [])
    .filter(
      (item) =>
        (item.srsState?.lapses ?? 0) > 0 ||
        (item.srsState?.difficulty ?? 0) >= 6.5
    )
    .slice(0, 5);

  const firstResumeSetId =
    dueData?.items[0]?.reviewerSetId ??
    spaces.find((s) => (s.reviewerSets?.length ?? 0) > 0)?.reviewerSets?.[0]
      ?.id ??
    materials.find((m) => (m.reviewerSets?.length ?? 0) > 0)?.reviewerSets?.[0]
      ?.id ??
    null;

  return (
    <div className="space-y-10">
      {/* Editorial Hero Header */}
      <section className="space-y-4 border-b border-border-hairline pb-8">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill
            tone="recalled"
            icon={<ShieldCheck weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Local-First Study Workspace
          </StatusPill>
          <StatusPill tone="neutral">FSRS · SM-2 · Blurting</StatusPill>
        </div>

        <h1 className="font-editorial text-4xl font-medium text-ink sm:text-5xl">
          Retrieve first. Verify against your source.
        </h1>
        <p className="prose-measure text-base text-ink-muted">
          Basti organizes your course lectures into local Spaces and turns them
          into grounded Blurting sessions, Active Recall prompts, and FSRS/SM-2
          flashcard decks — stored privately on your machine.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {firstResumeSetId ? (
            <Link
              href={`/study/${firstResumeSetId}`}
              className="inline-flex items-center gap-2 rounded-md bg-cta-bg px-4 py-2.5 text-sm font-medium text-cta-fg transition-colors hover:bg-cta-hover"
            >
              <Lightning weight="bold" className="h-4 w-4" aria-hidden="true" />
              Resume Study Session
              <ArrowRight weight="bold" className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link
              href="/library"
              className="inline-flex items-center gap-2 rounded-md bg-cta-bg px-4 py-2.5 text-sm font-medium text-cta-fg transition-colors hover:bg-cta-hover"
            >
              <Books weight="bold" className="h-4 w-4" aria-hidden="true" />
              Upload Study Material
              <ArrowRight weight="bold" className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}

          <Link
            href="/discover"
            className="inline-flex items-center gap-2 rounded-md border border-border-hairline bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-subtle"
          >
            <Compass weight="bold" className="h-4 w-4" aria-hidden="true" />
            Run 5-Step Method Diagnostic
          </Link>
        </div>
      </section>

      {error && (
        <AlertBanner
          tone="error"
          title="Could not refresh dashboard"
          description={error}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadDashboard()}
            >
              Retry
            </Button>
          }
        />
      )}

      {/* Asymmetrical Editorial Bento Grid */}
      <section className="grid gap-4 md:grid-cols-12" aria-label="Study metrics">
        <Card className="flex flex-col justify-between space-y-4 md:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
              Due Today (FSRS / SM-2)
            </span>
            <Cards weight="bold" className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-4xl font-semibold text-ink tabular-nums">
              {loading ? "—" : dueData?.dueCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Cards scheduled for optimal retrieval before forgetting.
            </p>
          </div>
          {firstResumeSetId && (
            <Link
              href={`/study/${firstResumeSetId}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:underline"
            >
              Open Study Studio
              <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </Card>

        <Card className="flex flex-col justify-between space-y-4 md:col-span-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
              Course Spaces
            </span>
            <FolderOpen weight="bold" className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-4xl font-semibold text-ink tabular-nums">
              {loading ? "—" : spaces.length}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Subject workspaces grouping related lectures.
            </p>
          </div>
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:underline"
          >
            Open Spaces
            <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Card>

        <Card className="flex flex-col justify-between space-y-4 md:col-span-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
              Local Materials
            </span>
            <FileText weight="bold" className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-4xl font-semibold text-ink tabular-nums">
              {loading ? "—" : materials.length}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Citation-anchored documents in local SQLite.
            </p>
          </div>
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:underline"
          >
            Manage Library
            <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Card>

        <Card className="flex flex-col justify-between space-y-4 md:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
              Weak Radar
            </span>
            <WarningCircle weight="bold" className="h-4 w-4 text-missed-fg" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-4xl font-semibold text-ink tabular-nums">
              {loading ? "—" : weakItems.length}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Lapsed or high-difficulty concepts.
            </p>
          </div>
        </Card>
      </section>

      {/* Active Spaces, Active Materials & Weak-Concept Radar */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {spaces.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-2xl font-medium text-ink">
                  Active Spaces
                </h2>
                <Link
                  href="/library"
                  className="text-xs font-medium text-ink-muted hover:text-ink"
                >
                  Manage all
                </Link>
              </div>
              <div className="space-y-2.5">
                {spaces.slice(0, 4).map((space) => {
                  const latestSpaceSet = space.reviewerSets?.[0];
                  return (
                    <Card
                      key={space.id}
                      interactive
                      padding="sm"
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <FolderOpen
                            weight="bold"
                            className="h-4 w-4 text-ink-muted"
                            aria-hidden="true"
                          />
                          <Link
                            href={`/library?space=${encodeURIComponent(space.id)}`}
                            className="text-sm font-medium text-ink hover:underline"
                          >
                            {space.title}
                          </Link>
                          <StatusPill tone="neutral">
                            {space.materialCount} lectures
                          </StatusPill>
                        </div>
                        <p className="font-mono text-xs text-ink-muted tabular-nums">
                          {space.chunkCount} chunks · {space.reviewerSetCount}{" "}
                          reviewer{space.reviewerSetCount === 1 ? "" : "s"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {latestSpaceSet ? (
                          <Link
                            href={`/study/${latestSpaceSet.id}`}
                            className="inline-flex items-center gap-1.5 rounded-md bg-cta-bg px-3 py-1.5 text-xs font-medium text-cta-fg hover:bg-cta-hover"
                          >
                            Resume
                            <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        ) : (
                          <Link
                            href={`/library?space=${encodeURIComponent(space.id)}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-border-strong"
                          >
                            Open Space
                          </Link>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-medium text-ink">
                Active Materials
              </h2>
              <Link
                href="/library"
                className="text-xs font-medium text-ink-muted hover:text-ink"
              >
                View all
              </Link>
            </div>

            {loading ? (
              <Card className="space-y-3">
                <div className="h-4 w-48 animate-pulse rounded bg-surface-subtle" />
                <div className="h-3 w-64 animate-pulse rounded bg-surface-subtle" />
              </Card>
            ) : materials.length === 0 ? (
              <EmptyState
                icon={<Books weight="bold" className="h-5 w-5" aria-hidden="true" />}
                title="No materials ingested yet"
                description="Create a Course Space or upload lecture slides, PDFs, or Markdown notes to generate Blurting sheets, Active Recall quizzes, and FSRS decks."
                action={
                  <Link
                    href="/library"
                    className="inline-flex items-center gap-2 rounded-md bg-cta-bg px-4 py-2 text-sm font-medium text-cta-fg hover:bg-cta-hover"
                  >
                    Go to Library
                    <ArrowRight weight="bold" className="h-4 w-4" aria-hidden="true" />
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {materials.slice(0, 5).map((mat) => {
                  const latestSet = mat.reviewerSets?.[0];
                  return (
                    <Card
                      key={mat.id}
                      interactive
                      padding="sm"
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-ink">
                            {mat.title}
                          </span>
                          <StatusPill tone="neutral">
                            {mat.fileType.toUpperCase()}
                          </StatusPill>
                        </div>
                        <p className="font-mono text-xs text-ink-muted tabular-nums">
                          {mat.chunkCount} chunks
                        </p>
                      </div>
                      {latestSet ? (
                        <Link
                          href={`/study/${latestSet.id}`}
                          className="inline-flex items-center gap-1.5 rounded-md bg-cta-bg px-3 py-1.5 text-xs font-medium text-cta-fg hover:bg-cta-hover"
                        >
                          Resume
                          <ArrowRight weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : (
                        <Link
                          href={
                            mat.spaceId
                              ? `/library?space=${encodeURIComponent(mat.spaceId)}`
                              : "/library"
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-border-strong"
                        >
                          Generate Reviewer
                        </Link>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <h2 className="font-editorial text-2xl font-medium text-ink">
            Weak-Concept Radar
          </h2>

          {loading ? (
            <Card className="space-y-3">
              <div className="h-4 w-40 animate-pulse rounded bg-surface-subtle" />
              <div className="h-3 w-56 animate-pulse rounded bg-surface-subtle" />
            </Card>
          ) : weakItems.length === 0 ? (
            <Card className="space-y-2">
              <StatusPill tone="recalled">Clear</StatusPill>
              <p className="text-sm font-medium text-ink">
                No high-difficulty lapses right now
              </p>
              <p className="text-xs text-ink-muted">
                As you grade cards or run Blurting gap checks, missed concepts
                will surface here for targeted drills.
              </p>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {weakItems.map((item) => (
                <Card key={item.id} padding="sm" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusPill tone="missed">
                        {item.srsState?.lapses ?? 0} Lapses
                      </StatusPill>
                      {item.spaceTitle && (
                        <StatusPill tone="neutral">{item.spaceTitle}</StatusPill>
                      )}
                    </div>
                    <Link
                      href={`/study/${item.reviewerSetId}`}
                      className="text-xs font-medium text-ink hover:underline"
                    >
                      Drill now
                    </Link>
                  </div>
                  <p className="line-clamp-2 text-sm text-ink">{item.prompt}</p>
                </Card>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
