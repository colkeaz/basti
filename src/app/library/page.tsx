import { Suspense } from "react";
import { LibraryWorkspace } from "@/components/library-workspace";

export default function LibraryPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-border-hairline pb-6">
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-ink-muted">
          Material Library
        </p>
        <h1 className="font-editorial text-3xl font-medium text-ink sm:text-4xl">
          Local notes, exact citations, grounded reviewers
        </h1>
        <p className="prose-measure text-sm text-ink-muted">
          Upload course files or paste lecture notes to chunk them locally with
          page and section provenance, then generate Blurting, Active Recall, or
          FSRS/SM-2 reviewers.
        </p>
      </header>
      <Suspense
        fallback={
          <div className="rounded-xl border border-border-hairline bg-surface p-6 text-sm text-ink-muted">
            Loading local material library...
          </div>
        }
      >
        <LibraryWorkspace />
      </Suspense>
    </div>
  );
}
