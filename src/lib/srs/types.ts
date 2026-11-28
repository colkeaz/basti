import type { SrsAlgorithm, SrsRating } from "../validation";

export interface SrsState {
  studyItemId: string;
  algorithm: SrsAlgorithm;
  stability: number;
  difficulty: number;
  easeFactor: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueAt: string;
  lastReviewAt: string | null;
  schedulerState: number;
  learningStep: number;
}

export interface SchedulerAdapter {
  review(state: SrsState, rating: SrsRating, now: Date): SrsState;
  preview(state: SrsState, now: Date): Record<SrsRating, SrsState>;
}

export const millisecondsPerDay = 86_400_000;
