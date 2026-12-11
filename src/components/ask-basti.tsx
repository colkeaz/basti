"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUp, BookOpen, ListChecks } from "@phosphor-icons/react";
import { Button } from "./ui/primitives";
import type { MaterialRecord, ReviewerSetSummary, SpaceSummary } from "./types";

type Kind = "study_guide" | "quiz";
const templates = { study_guide: "Make a study guide from these notes", quiz: "Make an 8-question quiz from these notes" };
const kindNames = { study_guide: "Study guide", quiz: "Quiz" };
const control = "rounded-lg border border-border-control bg-surface px-3 py-2 text-sm text-ink";

export function Tarsier({ className = "", celebrate = false }: { className?: string; celebrate?: boolean }) {
  const reduce = useReducedMotion();
  return <motion.img src="/mascot/tarsier.png" alt="" width={160} height={160} draggable={false}
    className={className} initial={false} animate={celebrate && !reduce ? { y: [0, -6, 0], rotate: [0, -4, 0] } : { y: 0, rotate: 0 }}
    transition={{ duration: .42, ease: "easeOut" }} />;
}

export function SavedWork({ sets }: { sets: ReviewerSetSummary[] }) {
  const unique = [...new Map(sets.map((set) => [set.id, set])).values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return unique.length ? <ul className="divide-y divide-border-hairline border-y border-border-hairline">
    {unique.map((set) => <li key={set.id}>
      <Link href={"/study/" + set.id} className="flex items-center gap-3 rounded-sm px-1 py-4 hover:bg-surface-subtle">
        {set.methodType === "quiz" ? <ListChecks size={21} className="shrink-0" /> : <BookOpen size={21} className="shrink-0" />}
        <span className="min-w-0 flex-1 break-words font-medium">{set.title}</span>
        <span className="text-xs text-ink-muted">{set.methodType === "quiz" ? `${set.itemCount} questions` : new Date(set.createdAt).toLocaleDateString()}</span>
        <ArrowRight size={16} className="shrink-0" />
      </Link>
    </li>)}
  </ul> : <p className="py-5 text-sm text-ink-muted">Guides, quizzes, and study sessions will appear here.</p>;
}

export function AskBasti({ space, materials, initialPrompt, initialFocus, initialSources, onGenerated, onNotes }: {
  space?: SpaceSummary | null; materials: MaterialRecord[]; initialPrompt?: string; initialFocus?: string;
  initialSources?: string[]; onGenerated: () => Promise<unknown> | void; onNotes: () => void;
}) {
  const ready = (space?.materials ?? materials).filter(({ status }) => status === "ready");
  const [prompt, setPrompt] = useState(initialPrompt ?? "");
  const [kind, setKind] = useState<Kind>();
  const [chosen, setChosen] = useState<string[] | null>(initialSources?.length ? initialSources : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ reviewerSetId: string; kind: Kind; itemCount: number; requestedCount: number | null }>();
  const [aiReady, setAiReady] = useState<boolean>();
  const job = useRef<AbortController | null>(null);
  const reduce = useReducedMotion();
  const chosenReady = chosen?.filter((id) => ready.some((note) => note.id === id));
  const selected = space ? chosenReady ?? ready.map(({ id }) => id) : [chosenReady?.[0] ?? ready[0]?.id].filter(Boolean);
  const checkAI = async () => {
    const response = await fetch("/api/study/ask/status", { cache: "no-store", signal: AbortSignal.timeout(3500) }).catch(() => null);
    setAiReady(response?.ok ? Boolean((await response.json()).ready) : false);
  };
  useEffect(() => {
    void checkAI();
    return () => job.current?.abort();
  }, []);
  function selectFormat(next: Kind) {
    setKind(next);
    if (!prompt.trim() || Object.values(templates).includes(prompt)) setPrompt(templates[next]);
  }
  async function generate() {
    if (busy || !prompt.trim() || !selected.length) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/study/ask", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ prompt, kind, ...(initialFocus && prompt === initialPrompt ? { focus: initialFocus } : {}),
          spaceId: space?.id, materialIds: selected }),
      });
      const payload = await response.json();
      if (response.ok) {
        setResult(payload);
        setAiReady(true);
        void Promise.resolve(onGenerated()).catch(() => {});
      } else {
        if (payload.code === "AI_UNAVAILABLE") setAiReady(false);
        setError(payload.error ?? "Could not finish. Try again.");
      }
    } catch {
      if (!controller.signal.aborted) setError("Could not finish. Try again.");
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
      }
    }
  }
  return <section aria-labelledby="ask-title" className="mx-auto max-w-3xl space-y-6 py-5 sm:py-9">
    <div className="flex items-center gap-5">
      <Tarsier className="size-20 shrink-0 object-contain sm:size-24" celebrate={Boolean(result)} />
      <div><h2 id="ask-title" className="font-editorial text-3xl sm:text-4xl">Ask Basti</h2>
        <p className="mt-1 text-sm text-ink-muted">Turn your notes into a study guide or a quiz.</p></div>
    </div>
    {!ready.length && <div className="flex items-center gap-3"><p className="text-sm text-ink-muted">Add a note to get started.</p>
      <Button variant="secondary" onClick={onNotes}>Add notes</Button></div>}
    <form className="overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-sm"
      onSubmit={(event) => { event.preventDefault(); void generate(); }}>
      <label htmlFor="ask-prompt" className="sr-only">Ask Basti</label>
      <textarea id="ask-prompt" rows={4} maxLength={1000} value={prompt} onChange={(event) => setPrompt(event.target.value)}
        placeholder="Make me an eight-question quiz on Chapter 3…"
        className="block w-full resize-y bg-transparent px-4 py-4 text-base text-ink placeholder:text-ink-muted sm:px-5"
        onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void generate(); } }} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline p-3">
        <div className="flex flex-wrap gap-2">
          {(["study_guide", "quiz"] as const).map((format) => <Button key={format} size="sm"
            variant={kind === format ? "primary" : "secondary"} aria-pressed={kind === format} onClick={() => selectFormat(format)}>
            {format === "study_guide" ? <BookOpen size={15} /> : <ListChecks size={15} />}{kindNames[format]}
          </Button>)}
        </div>
        {busy ? <Button variant="secondary" onClick={() => job.current?.abort()}>Cancel</Button>
          : <Button type="submit" disabled={!prompt.trim() || !selected.length}><ArrowUp size={17} /> Generate</Button>}
      </div>
    </form>
    {!!ready.length && (space ? <details className="text-sm">
      <summary className="cursor-pointer text-ink-muted">{selected.length === ready.length ? "All course notes" : `${selected.length} selected notes`}</summary>
      <div className="mt-2 space-y-2 rounded-lg border border-border-hairline bg-surface p-3">
        {ready.map((note) => <label className="flex items-start gap-2" key={note.id}>
          <input type="checkbox" checked={selected.includes(note.id)} onChange={(event) => setChosen(event.target.checked ? [...selected, note.id] : selected.filter((id) => id !== note.id))} />
          <span>{note.title}</span></label>)}
      </div>
    </details> : <label className="flex flex-wrap items-center gap-2 text-sm">Note
      <select className={control} value={selected[0] ?? ""} onChange={(e) => setChosen([e.target.value])}>
        {ready.map((note) => <option value={note.id} key={note.id}>{note.title}</option>)}
      </select></label>)}
    {busy && <p role="status" className="text-sm text-ink-muted">Preparing your {kind ? kindNames[kind].toLowerCase() : "study material"}…</p>}
    {error && <p role="alert" className="text-sm text-missed-fg">{error}</p>}
    {aiReady === false && <div className="flex flex-wrap items-center gap-3 text-sm text-ink-muted">
      <span>AI is unavailable. You can still study using your notes.</span><Button variant="secondary" size="sm" onClick={() => void checkAI()}>Retry AI</Button>
    </div>}
    {result && <motion.div key={result.reviewerSetId} initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }}
      className="flex flex-wrap items-center justify-between gap-3 border-y border-border-hairline py-4" role="status">
      <div><p className="font-medium">{kindNames[result.kind]} ready</p>
        <p className="text-sm text-ink-muted">{result.kind === "quiz" ? `${result.itemCount} of ${result.requestedCount} questions` : `${result.itemCount} cited entries`}</p></div>
      <Link href={"/study/" + result.reviewerSetId} className="rounded-lg bg-cta-bg px-3 py-2 text-sm text-cta-fg">Open {kindNames[result.kind].toLowerCase()}</Link>
    </motion.div>}
  </section>;
}
