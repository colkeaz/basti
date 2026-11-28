import { describe, expect, it } from "vitest";
import { getScheduler, initialSrsState } from "@/lib/srs";

const now = new Date("2026-08-01T00:00:00.000Z");

describe("review schedulers", () => {
  it("uses FSRS by default and previews exactly the state it would persist", async () => {
    const scheduler = await getScheduler();
    const initial = initialSrsState("item", now);
    const preview = scheduler.preview(initial, now);
    expect(Object.keys(preview)).toEqual(["1", "2", "3", "4"]);
    expect(preview[3]).toEqual(scheduler.review(initial, 3, now));
    expect(preview[3]).toMatchObject({ algorithm: "fsrs", reps: 1, lastReviewAt: now.toISOString() });
    expect(new Date(preview[1].dueAt).getTime()).toBeGreaterThan(now.getTime());
    expect(preview[1].dueAt < preview[4].dueAt).toBe(true);
    expect(initial.reps).toBe(0);

    const nextAt = new Date(preview[3].dueAt);
    const restored = JSON.parse(JSON.stringify(preview[3])) as typeof initial;
    expect(scheduler.review(restored, 3, nextAt)).toEqual(scheduler.review(preview[3], 3, nextAt));
    expect(scheduler.review(restored, 3, nextAt).reps).toBe(2);
  });

  it("uses 1 and 6 day SM-2 intervals, then scales by ease", async () => {
    const scheduler = await getScheduler("sm2");
    const first = scheduler.review(initialSrsState("item", now, "sm2"), 3, now);
    const second = scheduler.review(first, 3, new Date(first.dueAt));
    const third = scheduler.review(second, 3, new Date(second.dueAt));
    expect([first.intervalDays, second.intervalDays, third.intervalDays]).toEqual([1, 6, 15]);
    expect(third.easeFactor).toBe(2.5);
  });

  it("restarts SM-2 after a lapse and applies the minimum ease", async () => {
    const scheduler = await getScheduler("sm2");
    const first = { ...initialSrsState("item", now, "sm2"), reps: 2, easeFactor: 1.35, intervalDays: 6 };
    const hard = scheduler.review(first, 2, now);
    expect(hard.easeFactor).toBe(1.3);
    expect(scheduler.review(hard, 1, now)).toMatchObject({ reps: 0, lapses: 1, easeFactor: 1.3, intervalDays: 1 });
  });
});
