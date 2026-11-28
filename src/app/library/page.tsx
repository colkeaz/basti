import { Suspense } from "react";
import { LibraryWorkspace } from "@/components/library-workspace";

export default function LibraryPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-border-hairline pb-6">
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-ink-muted">
          Course Spaces &amp; Material Library
        </p>
        <h1 className="font-editorial text-3xl font-medium text-ink sm:text-4xl">
          Course Spaces, batch uploads, grounded reviewers
        </h1>
        <p className="prose-measure text-sm text-ink-muted">
          Organize lectures into Subject Spaces, drop multiple PDFs, slide
          decks, or Markdown notes at once, and synthesize combined Blurting,
          Active Recall, or FSRS/SM-2 reviewers with exact source citations.
        </p>
      </header>
      <Suspense
        fallback={
          <div className="rounded-xl border border-border-hairline bg-surface p-6 text-sm text-ink-muted">
            Loading local Course Spaces and material library...
          </div>
        }
      >
        <LibraryWorkspace />
      </Suspense>
    </div>
  );
}
