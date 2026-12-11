"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, BookOpenText } from "@phosphor-icons/react";
import { CitationDrawer } from "./citation-drawer";
import { Button, ProgressBar } from "./ui/primitives";
import { Tarsier } from "./ask-basti";
import type { ItemCitation, ReviewerSetDetail } from "./types";

const groups = ["Key ideas", "Key terms", "Review checklist"] as const;
type Result = { score: number; questions: { id: string; chosen: number; correct: number; passed: boolean; citations: ItemCitation[] }[] };
const metadata = (json: string | null): { options?: string[]; group?: string; focus?: string } => {
  try { return JSON.parse(json ?? "{}") ?? {}; } catch { return {}; }
};

export function AskStudio({ detail }: { detail: ReviewerSetDetail }) {
  const quiz = detail.set.methodType === "quiz";
  const reduce = useReducedMotion();
  const [citation, setCitation] = useState<{ title: string; items: ItemCitation[] }>();
  const sourceTrigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [questionIds, setQuestionIds] = useState(detail.items.map(({ id }) => id));
  const [at, setAt] = useState(0);
  const [direction, setDirection] = useState(1);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useRef<string | undefined>(undefined);
  const questions = questionIds.flatMap((id) => detail.items.find((item) => item.id === id) ?? []);
  const current = questions[at];

  function move(next: number) {
    setDirection(next > at ? 1 : -1);
    setAt(next);
  }
  useEffect(() => { if (at || result) heading.current?.focus(); }, [at, result]);
  async function submit() {
    if (busy || questions.some(({ id }) => answers[id] === undefined)) return;
    setBusy(true);
    setError("");
    try {
      run.current ??= crypto.randomUUID();
      const response = await fetch("/api/study/quiz", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewerSetId: detail.set.id, runId: run.current, answers }) });
      const body = await response.json();
      if (!response.ok) throw Error(body.error ?? "Could not grade this quiz.");
      setResult(body);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not grade this quiz."); }
    finally { setBusy(false); }
  }
  function retry(missed: boolean) {
    setQuestionIds(missed && result ? result.questions.filter(({ passed }) => !passed).map(({ id }) => id) : detail.items.map(({ id }) => id));
    run.current = undefined;
    setAnswers({});
    setAt(0);
    setResult(undefined);
  }
  function showSource(button: HTMLButtonElement, title: string, items: ItemCitation[]) {
    sourceTrigger.current = button;
    setCitation({ title, items });
  }
  const query = new URLSearchParams({ tab: "ask", draft: "Make an 8-question quiz from this guide",
    focus: metadata(detail.items[0]?.metadataJson ?? null).focus ?? "" });
  if (detail.set.spaceId) query.set("space", detail.set.spaceId);
  const sourceIds = detail.set.sourceMaterialIds ?? (detail.set.materialId ? [detail.set.materialId] : []);
  for (const id of sourceIds) query.append("source", id);
  return <div className="mx-auto max-w-3xl space-y-6">
    {!quiz ? <>
      {groups.map((group) => {
        const entries = detail.items.filter((item) => (metadata(item.metadataJson).group ?? "Key ideas") === group);
        return !!entries.length && <section key={group} className="border-b border-border-hairline pb-5">
          <h2 className="font-editorial text-2xl">{group}</h2>
          <ul className="mt-3 divide-y divide-border-hairline">
            {entries.map((entry) => <li key={entry.id} className="py-4">
              <h3 className="font-semibold">{entry.prompt}</h3><p className="mt-1 max-w-prose">{entry.answer}</p>
              <Button variant="ghost" size="sm" className="mt-1" onClick={(e) => showSource(e.currentTarget, entry.prompt, entry.citations)}>
                <BookOpenText size={16} /> {entry.citations[0]?.locationLabel ?? "View source"}
              </Button>
            </li>)}
          </ul>
        </section>;
      })}
      <Link href={"/library?" + query} className="inline-flex items-center gap-2 rounded-lg bg-cta-bg px-4 py-2 text-cta-fg">
        Make a quiz from this guide <ArrowRight size={16} />
      </Link>
    </> : result ? <>
      <div className="flex items-center gap-4 border-b border-border-hairline pb-4">
        <Tarsier className="size-20 object-contain" celebrate />
        <div><h2 ref={heading} tabIndex={-1} className="font-editorial text-3xl">You got {result.score} of {result.questions.length} right</h2>
          <p className="text-sm text-ink-muted">Review the answers below.</p></div>
      </div>
      <ul className="divide-y divide-border-hairline">
        {result.questions.map((question) => {
          const item = detail.items.find(({ id }) => id === question.id)!;
          const options = metadata(item.metadataJson).options ?? [];
          return <li key={item.id} className="py-4">
            <h3 className="font-medium">{item.prompt}</h3>
            <p className={question.passed ? "text-recalled-fg" : "text-missed-fg"}>
              {question.passed ? "Correct" : `You chose ${options[question.chosen]}`}</p>
            <p>Answer · {options[question.correct]}</p>
            <Button variant="ghost" size="sm" onClick={(e) => showSource(e.currentTarget, item.prompt, question.citations)}><BookOpenText size={16} /> View source</Button>
          </li>;
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        {result.questions.some(({ passed }) => !passed) && <Button onClick={() => retry(true)}>Retry missed questions</Button>}
        <Button variant="secondary" onClick={() => retry(false)}>Take quiz again</Button>
      </div>
    </> : current && <>
      <div className="text-sm text-ink-muted" aria-live="polite">Question {at + 1} of {questions.length}</div>
      <ProgressBar value={Object.keys(answers).length} max={questions.length} label="Quiz progress" />
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.fieldset key={current.id} custom={direction}
          variants={{ enter: (d: number) => ({ opacity: 0, x: reduce ? 0 : 10 * d }), active: { opacity: 1, x: 0 },
            exit: (d: number) => ({ opacity: 0, x: reduce ? 0 : -10 * d }) }}
          initial={reduce ? false : "enter"} animate="active" exit="exit"
          onAnimationComplete={() => { if (at > 0 && document.activeElement === document.body) heading.current?.focus(); }} transition={{ duration: reduce ? 0 : .16 }}
          className="min-w-0 rounded-xl border border-border-hairline bg-surface p-5">
          <legend className="sr-only">{current.prompt}</legend>
          <h2 ref={heading} tabIndex={-1} className="font-editorial text-2xl">{current.prompt}</h2>
          <div className="mt-5 grid gap-2">
            {metadata(current.metadataJson).options?.map((option, index) => (
              <label key={option} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border-hairline p-3 has-checked:border-cta-bg has-checked:bg-surface-subtle">
                <input type="radio" className="mt-1 accent-cta-bg" name={current.id} checked={answers[current.id] === index}
                  onChange={() => setAnswers((all) => ({ ...all, [current.id]: index }))} /><span>{option}</span>
              </label>
            ))}
          </div>
        </motion.fieldset>
      </AnimatePresence>
      {error && <p role="alert" className="text-sm text-missed-fg">{error}</p>}
      <div className="flex justify-between gap-2">
        <Button variant="secondary" disabled={at === 0 || busy} onClick={() => move(at - 1)}>Back</Button>
        {at < questions.length - 1 ? <Button disabled={answers[current.id] === undefined} onClick={() => move(at + 1)}>Next</Button>
          : <Button disabled={busy || questions.some(({ id }) => answers[id] === undefined)} onClick={() => void submit()}>
            {busy ? "Checking answers…" : "Submit quiz"}</Button>}
      </div>
    </>}
    <CitationDrawer open={Boolean(citation)} title={citation?.title} citations={citation?.items ?? []}
      onCloseAutoFocus={(event) => { event.preventDefault(); sourceTrigger.current?.focus(); }}
      onOpenChange={(open) => { if (!open) setCitation(undefined); }} />
  </div>;
}
