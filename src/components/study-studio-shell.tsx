"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ArrowLeft,
  DownloadSimple,
  Cards,
  NotePencil,
  Lightning,
} from "@phosphor-icons/react";
import {
  AlertBanner,
  Button,
  Card,
  StatusPill,
} from "@/components/ui/primitives";
import { setGlobalPrivacyMode } from "@/components/nav-header";
import { BlurtingStudio } from "@/components/blurting-studio";
import { ActiveRecallStudio } from "@/components/active-recall-studio";
import { FlashcardStudio } from "@/components/flashcard-studio";
import type { ReviewerSetDetail, StudyMethodType } from "@/components/types";

export function StudyStudioShell({ sessionId }: { sessionId: string }) {
  const [detail, setDetail] = useState<ReviewerSetDetail | null>(null);
  const [activeMode, setActiveMode] = useState<StudyMethodType>("flashcards");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reviewers/${encodeURIComponent(sessionId)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Could not load study session (${res.status})`
        );
      }
      const parsed = data as ReviewerSetDetail;
      setDetail(parsed);
      setActiveMode(parsed.set.methodType ?? "flashcards");
      setGlobalPrivacyMode(
        parsed.set.privacyScope === "external" ? "external" : "local"
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load this study session."
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  if (loading) {
    return (
      <Card padding="lg" className="space-y-4">
        <div className="h-5 w-44 animate-pulse rounded bg-surface-subtle" />
        <div className="h-8 w-80 animate-pulse rounded bg-surface-subtle" />
        <div className="h-40 w-full animate-pulse rounded bg-surface-subtle" />
      </Card>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link
          href="/library"
          className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft weight="bold" className="h-4 w-4" aria-hidden="true" />
          Back to Library
        </Link>
        <AlertBanner
          tone="error"
          title="Study session unavailable"
          description={error ?? "This reviewer set could not be found."}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadSession()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-hairline pb-5">
        <div className="space-y-2">
          <Link
            href={
              detail.set.spaceId
                ? `/library?space=${encodeURIComponent(detail.set.spaceId)}`
                : "/library"
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            {detail.set.spaceId
              ? `Back to ${detail.set.spaceTitle ?? "Space"}`
              : "Back to Library"}
          </Link>
          <h1 className="font-editorial text-3xl font-medium text-ink">
            {detail.set.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const isExternal = detail.set.privacyScope === "external";
              const label =
                detail.set.generationMode === "llm"
                  ? isExternal
                    ? "External LLM"
                    : "Local LLM"
                  : "100% Offline";
              return (
                <StatusPill tone={isExternal ? "partial" : "recalled"}>
                  {label}
                </StatusPill>
              );
            })()}
            {detail.set.sourceMaterialTitles.length > 0 && (
              <span
                title={detail.set.sourceMaterialTitles.join(" · ")}
                className="inline-flex"
              >
                <StatusPill tone="citation">
                  {detail.set.sourceMaterialTitles.length === 1
                    ? detail.set.sourceMaterialTitles[0]
                    : `Synthesized from ${detail.set.sourceMaterialTitles.length} lectures`}
                </StatusPill>
              </span>
            )}
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {detail.items.length} grounded item
              {detail.items.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/export/${detail.set.id}?format=anki_csv`}
            download
            className="inline-flex items-center gap-1.5 rounded-md border border-border-hairline bg-surface px-3 py-1.5 text-xs text-ink-muted hover:border-border-strong hover:text-ink"
          >
            <DownloadSimple weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            Export Anki CSV
          </a>
        </div>
      </div>

      {/* Accessible Radix Tabs mode switcher */}
      <Tabs.Root
        value={activeMode}
        onValueChange={(value) => setActiveMode(value as StudyMethodType)}
        className="space-y-6"
      >
        <Tabs.List
          aria-label="Study studio mode"
          className="inline-flex flex-wrap rounded-md border border-border-hairline bg-surface p-1"
        >
          <Tabs.Trigger
            value="blurting"
            className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:bg-cta-bg data-[state=active]:text-cta-fg"
          >
            <NotePencil weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            Blurting Canvas
          </Tabs.Trigger>
          <Tabs.Trigger
            value="active_recall"
            className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:bg-cta-bg data-[state=active]:text-cta-fg"
          >
            <Lightning weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            Active Recall
          </Tabs.Trigger>
          <Tabs.Trigger
            value="flashcards"
            className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:bg-cta-bg data-[state=active]:text-cta-fg"
          >
            <Cards weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
            FSRS / SM-2 Deck
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="blurting" className="focus:outline-none">
          <BlurtingStudio detail={detail} />
        </Tabs.Content>
        <Tabs.Content value="active_recall" className="focus:outline-none">
          <ActiveRecallStudio detail={detail} />
        </Tabs.Content>
        <Tabs.Content value="flashcards" className="focus:outline-none">
          <FlashcardStudio detail={detail} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
