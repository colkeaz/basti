import { DiagnosticWizard } from "@/components/diagnostic-wizard";

export default function DiscoverPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-border-hairline pb-6">
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-ink-muted">
          Study Method Discovery
        </p>
        <h1 className="font-editorial text-3xl font-medium text-ink sm:text-4xl">
          Match your study method to the material and timeline
        </h1>
        <p className="prose-measure text-sm text-ink-muted">
          Answer five quick questions to get an evidence-based primary and
          complementary study stack backed by cognitive-science research.
        </p>
      </header>
      <DiagnosticWizard />
    </div>
  );
}
