import { DefaultScheduler, Rating, State } from "ts-fsrs";
import type { SchedulerAdapter, SrsState } from "./types";

async function createFsrs(): Promise<SchedulerAdapter> {
  const scheduler = await DefaultScheduler({
    version: "FSRS-6",
    desiredRetention: 0.9,
    enableFuzz: false,
  });
  type Card = ReturnType<typeof scheduler.newCard>;
  const phases = [State.New, State.Learning, State.Review, State.Relearning] as const;
  function restore(state: SrsState, now: Date) {
    if (!state.lastReviewAt) return scheduler.newCard({ cardId: state.studyItemId, now });
    const phase = phases[state.schedulerState] ?? State.New;
    return {
      cardId: state.studyItemId,
      dueAt: new Date(state.dueAt),
      lastReviewAt: new Date(state.lastReviewAt),
      stability: state.stability,
      difficulty: state.difficulty,
      scheduledDays: state.intervalDays,
      reps: state.reps,
      lapses: state.lapses,
      learningStep: state.learningStep,
      state: phase,
      scheduleStatus: phase === State.New ? "new" : phase === State.Review ? "review" : "learning",
    } satisfies Card;
  }
  function snapshot(state: SrsState, card: Card): SrsState {
    return {
      ...state,
      algorithm: "fsrs",
      stability: card.stability,
      difficulty: card.difficulty,
      intervalDays: card.scheduledDays,
      reps: card.reps,
      lapses: card.lapses,
      dueAt: card.dueAt.toISOString(),
      lastReviewAt: card.lastReviewAt?.toISOString() ?? null,
      schedulerState: phases.indexOf(card.state),
      learningStep: card.learningStep ?? 0,
    };
  }
  const grades = { 1: Rating.Again, 2: Rating.Hard, 3: Rating.Good, 4: Rating.Easy } as const;
  function review(state: SrsState, rating: keyof typeof grades, now: Date) {
    return snapshot(state, scheduler.review({ card: restore(state, now), grade: grades[rating], now }).card);
  }
  return {
    review,
    preview: (state, now) => ({
      1: review(state, 1, now),
      2: review(state, 2, now),
      3: review(state, 3, now),
      4: review(state, 4, now),
    }),
  };
}

let adapter: Promise<SchedulerAdapter> | undefined;
export function getFsrs(): Promise<SchedulerAdapter> {
  return (adapter ??= createFsrs());
}
