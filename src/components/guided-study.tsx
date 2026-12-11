"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "@/components/ui/primitives";
import { evaluateDiagnostic } from "@/lib/diagnostic";
import { diagnosticSchema, studyMethodSchema, type StudyMethodType } from "@/lib/validation";
import type { MaterialRecord, SpaceSummary } from "./types";

const labels: Record<StudyMethodType, string> = {
  active_recall: "Active Recall", blurting: "Blurting", flashcards: "Flashcards", self_explanation: "Self-Explanation",
};
const defaults = { materialType: "concepts_prose", familiarity: "intermediate", date: "", minutes: 20, preferred: "" } as const;
type Settings = { domain?: string; materialType: string; familiarity: string; date: string; minutes: number; preferred: string };

export function GuidedStudy({ space, materials, initialMaterial, suggested }: {
  space?: SpaceSummary | null; materials: MaterialRecord[]; initialMaterial?: string | null; suggested?: StudyMethodType;
}) {
  const router = useRouter();
  const ready = (space?.materials ?? materials).filter((item) => item.status === "ready");
  const key = "basti:study-settings:" + (space?.id ?? "unfiled");
  const [settings, setSettings] = useState<Settings>(defaults);
  const [configured, setConfigured] = useState(false);
  const [manual, setManual] = useState<StudyMethodType>();
  const [selection, setSelection] = useState(initialMaterial ?? "");
  const materialId = ready.some(({ id }) => id === selection) ? selection : space ? "" : ready[0]?.id;
  const [focus, setFocus] = useState("");
  const [weakTopic, setWeakTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        setSettings({ ...defaults, ...JSON.parse(saved) });
        setConfigured(true);
      }
    } catch { /* Continue with defaults when storage is unavailable. */ }
    if (suggested) setManual(suggested);
  }, [key, suggested]);
  useEffect(() => {
    const abort = new AbortController();
    const query = new URLSearchParams(materialId ? { materialId } : space ? { spaceId: space.id } : {});
    fetch("/api/study/focus?" + query, { signal: abort.signal })
      .then((res) => res.ok ? res.json() : null)
      .then((value) => setWeakTopic(value?.topic ?? "")).catch(() => {});
    return () => abort.abort();
  }, [materialId, space?.id]);
  function save(next: Settings) {
    setSettings(next);
    setConfigured(true);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Keep the current selection. */ }
  }
  const days = settings.date ? Math.ceil((Date.parse(settings.date + "T23:59:59") - Date.now()) / 86400_000) : 7;
  const context = diagnosticSchema.safeParse({
    domain: settings.domain ?? "general", materialType: settings.materialType, familiarity: settings.familiarity,
    daysUntilExam: Math.min(365, Math.max(0, days)), dailyMinutes: settings.minutes,
  });
  const recommendation = configured && context.success ? evaluateDiagnostic(context.data) : undefined;
  const preference = studyMethodSchema.safeParse(settings.preferred);
  const preferred = preference.data ?? recommendation?.primaryMethodKey ?? "active_recall";
  const method = manual ?? preferred;
  async function start() {
    if (busy || !ready.length) return;
    setBusy(true);
    setError("");
    try {
      const existing = materialId
        ? materials.find(({ id }) => id === materialId)?.reviewerSets
        : space?.reviewerSets;
      const sessionKey = `basti:guided:${materialId || space?.id}:${method}:${focus.trim().toLowerCase()}`;
      let previous: string | null = null;
      try { previous = localStorage.getItem(sessionKey); } catch { /* A new session is still available. */ }
      if (previous && (await fetch("/api/reviewers/" + encodeURIComponent(previous))).ok) {
        return router.push("/study/" + encodeURIComponent(previous));
      }
      const match = !focus.trim() && existing?.find((set) => set.methodType === method && set.itemCount > 0);
      if (match) return router.push("/study/" + match.id);
      const res = await fetch("/api/reviewers/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(materialId ? { materialId } : { spaceId: space?.id }),
          methodType: method, focus, maxItems: Math.min(12, Math.max(3, Math.floor(settings.minutes / 2))),
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error ?? "Could not start a session.");
      try { localStorage.setItem(sessionKey, result.reviewerSetId); } catch { /* Study can continue without a saved shortcut. */ }
      router.push("/study/" + result.reviewerSetId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start a session.");
    } finally {
      setBusy(false);
    }
  }
  const control = "rounded border border-border-control bg-canvas p-2 text-sm text-ink";
  return <Card id="study-next" className="space-y-4">
    <h2 className="font-editorial text-2xl">Study next</h2>
    <p className="text-sm text-ink-muted">
      {manual ? `Selected activity: ${labels[method]}.` : preference.success ? `Your preferred activity is ${labels[method]}.`
        : recommendation?.rationale ?? "Start with short retrieval questions and check your answers against your notes."}
      {recommendation?.secondaryMethodKey && recommendation.secondaryMethodKey !== method
        ? ` Follow up with ${labels[recommendation.secondaryMethodKey]}.` : ""}
    </p>
    <details>
      <summary className="cursor-pointer text-sm underline">Study goal and preferences</summary>
      <div className="mt-3 flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm">Material type
          <select className={control} value={settings.materialType} onChange={(e) => save({ ...settings, materialType: e.target.value })}>
            <option value="concepts_prose">Concepts and processes</option><option value="facts_terms">Facts and terms</option><option value="problem_solving">Worked problems</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Familiarity
          <select className={control} value={settings.familiarity} onChange={(e) => save({ ...settings, familiarity: e.target.value })}>
            <option value="beginner">New to it</option><option value="intermediate">Some familiarity</option><option value="reviewing">Reviewing</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Exam date<input className={control} type="date" value={settings.date} onChange={(e) => save({ ...settings, date: e.target.value })} /></label>
        <label className="grid gap-1 text-sm">Minutes per session<input className={control} type="number" min={5} max={480} value={settings.minutes} onChange={(e) => save({ ...settings, minutes: Number(e.target.value) })} /></label>
        <label className="grid gap-1 text-sm">Preferred activity
          <select className={control} value={settings.preferred} onChange={(e) => { setManual(undefined); save({ ...settings, preferred: e.target.value }); }}>
            <option value="">Use recommendation</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
    </details>
    {ready.length ? <>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm">Notes
          <select className={control} value={materialId ?? ""} onChange={(e) => setSelection(e.target.value)}>
            {space && <option value="">All ready course notes</option>}{ready.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Activity
          <select className={control} value={method} onChange={(e) => setManual(studyMethodSchema.parse(e.target.value))}>
            {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Focus topic<input className={control} maxLength={200} value={focus} onChange={(e) => setFocus(e.target.value)} /></label>
      </div>
      {weakTopic && <button type="button" className="block text-sm underline" onClick={() => { setFocus(weakTopic.slice(0, 200)); setManual("self_explanation"); }}>Explain {weakTopic} again ? missed in recent practice</button>}
      <Button variant="primary" disabled={busy} onClick={() => void start()}>{busy ? "Preparing session?" : "Start study session"}</Button>
    </> : <p className="text-sm text-ink-muted">Add notes below to start studying.</p>}
    {error && <p role="alert" className="text-sm text-ink">{error}</p>}
  </Card>;
}
