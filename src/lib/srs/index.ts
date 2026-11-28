import type { SrsAlgorithm } from "../validation";
import { getFsrs } from "./fsrs";
import { sm2Scheduler } from "./sm2";
import type { SchedulerAdapter, SrsState } from "./types";

export type { SchedulerAdapter, SrsState } from "./types";

export function initialSrsState(studyItemId: string, now: Date, algorithm: SrsAlgorithm = "fsrs"): SrsState {
  return {
    studyItemId,
    algorithm,
    stability: 0,
    difficulty: 0,
    easeFactor: 2.5,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: now.toISOString(),
    lastReviewAt: null,
    schedulerState: 0,
    learningStep: 0,
  };
}

export async function getScheduler(algorithm: SrsAlgorithm = "fsrs"): Promise<SchedulerAdapter> {
  return algorithm === "sm2" ? sm2Scheduler : getFsrs();
}
