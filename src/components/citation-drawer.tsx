"use client";

import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  BookOpenText,
  ShieldCheck,
  Sparkle,
  WarningCircle,
} from "@phosphor-icons/react";
import { Button, Kbd, StatusPill } from "@/components/ui/primitives";
import type {
  GenerationMode,
  GroundingStatus,
  ItemCitation,
} from "@/components/types";

export interface CitationDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  citations: ItemCitation[];
  groundingStatus?: GroundingStatus;
  generationMode?: GenerationMode;
}

export function CitationDrawer({
  open,
  onOpenChange,
  title = "Source Provenance",
  citations,
  groundingStatus = "verified",
  generationMode = "offline",
}: CitationDrawerProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[1px]" />
        <Dialog.Content
          aria-describedby="citation-drawer-description"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border-hairline bg-surface p-6 focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-border-hairline pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
                <BookOpenText weight="bold" className="h-4 w-4" aria-hidden="true" />
                <span>Citation Drawer</span>
              </div>
              <Dialog.Title className="font-editorial text-xl font-medium text-ink">
                {title}
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Close citation drawer"
                className="shrink-0"
              >
                <Kbd>Esc</Kbd>
                <X weight="bold" className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>

          <p
            id="citation-drawer-description"
            className="mt-4 text-xs text-ink-muted"
          >
            Verify nuances directly against the extracted source excerpt from your
            uploaded study material.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {generationMode === "llm" ? (
              <StatusPill
                tone="partial"
                icon={<Sparkle weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                LLM-Assisted Synthesis
              </StatusPill>
            ) : (
              <StatusPill
                tone="recalled"
                icon={<ShieldCheck weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Offline-Extracted
              </StatusPill>
            )}

            {groundingStatus === "unverified" && (
              <StatusPill
                tone="unverified"
                icon={<WarningCircle weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Unverified Grounding
              </StatusPill>
            )}
          </div>

          {groundingStatus === "unverified" && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-border-hairline bg-partial-bg p-3 text-xs text-partial-fg"
            >
              This item did not pass strict verbatim grounding checks. Cross-check
              the claim against your original lecture notes or textbook before
              memorizing it.
            </div>
          )}

          <div className="mt-5 flex-1 space-y-4 overflow-y-auto pr-1">
            {citations.length === 0 ? (
              <div className="rounded-lg border border-border-hairline bg-canvas p-4 text-sm text-ink-muted">
                No source excerpt is attached to this item.
              </div>
            ) : (
              citations.map((citation, idx) => (
                <article
                  key={`${citation.sourceChunkId}-${idx}`}
                  className="rounded-lg border border-border-hairline bg-canvas p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <StatusPill tone="citation">
                      {citation.locationLabel || "Source Excerpt"}
                    </StatusPill>
                    <span className="font-mono text-[11px] text-ink-muted">
                      chunk:{citation.sourceChunkId.slice(0, 8)}
                    </span>
                  </div>
                  <blockquote className="font-editorial border-l-2 border-border-strong pl-3.5 text-base leading-relaxed text-ink">
                    &ldquo;{citation.quoteExcerpt}&rdquo;
                  </blockquote>
                </article>
              ))
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border-hairline pt-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              Press <Kbd>C</Kbd> to toggle drawer
            </span>
            <Dialog.Close asChild>
              <Button variant="secondary" size="sm">
                Close
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
