import type { SrsRating } from "../validation";
import { millisecondsPerDay, type SchedulerAdapter, type SrsState } from "./types";

const qualityByRating = { 1: 1, 2: 3, 3: 4, 4: 5 } as const;

// Independent implementation of Piotr A. Woźniak's classic SM-2 formula (1990).
function review(state: SrsState, rating: SrsRating, now: Date): SrsState {
  const quality = qualityByRating[rating];
  const previousEase = state.easeFactor || 2.5;
  const difference = 5 - quality;
  const easeFactor = quality < 3
    ? previousEase
    : Math.max(1.3, Math.round((previousEase + 0.1 - difference * (0.08 + difference * 0.02)) * 100) / 100);
  const reps = quality < 3 ? 0 : state.reps + 1;
  let intervalDays = 1;
  if (reps === 2) intervalDays = 6;
  if (reps > 2) intervalDays = Math.min(36_500, Math.ceil(state.intervalDays * previousEase));
  return {
    ...state,
    algorithm: "sm2",
    easeFactor,
    intervalDays,
    reps,
    lapses: state.lapses + (quality < 3 ? 1 : 0),
    dueAt: new Date(now.getTime() + intervalDays * millisecondsPerDay).toISOString(),
    lastReviewAt: now.toISOString(),
  };
}

export const sm2Scheduler: SchedulerAdapter = {
  review,
  preview: (state, now) => ({
    1: review(state, 1, now),
    2: review(state, 2, now),
    3: review(state, 3, now),
    4: review(state, 4, now),
  }),
};
