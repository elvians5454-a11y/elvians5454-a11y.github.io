import type { ReviewCard } from '../model.ts'
import { clamp } from '../model.ts'

/** Map correctness and speed onto the SM-2 quality scale, 0 through 5. */
export function sm2Quality(correct: boolean, responseTimeMs: number, expectedMs: number): number {
  const ratio = responseTimeMs / Math.max(expectedMs, 1)
  if (!correct) {
    if (ratio < 0.45) return 0
    if (ratio < 1.1) return 1
    return 2
  }
  if (ratio < 0.55) return 5
  if (ratio < 1.15) return 4
  if (ratio < 1.8) return 3
  return 3
}

export function freshCard(questionId: string, skillId: string, now: number): ReviewCard {
  return {
    questionId,
    skillId,
    ef: 2.5,
    intervalDays: 0,
    repetitions: 0,
    dueAt: now,
    lastQuality: null,
  }
}

/** SuperMemo-2 step. Quality below 3 resets the repetition count and interval. */
export function reviewSm2(card: ReviewCard, quality: number, now: number): ReviewCard {
  const q = clamp(Math.round(quality), 0, 5)
  let ef = card.ef
  let intervalDays = card.intervalDays
  let repetitions = card.repetitions

  if (q < 3) {
    repetitions = 0
    intervalDays = 1
  } else {
    if (repetitions === 0) intervalDays = 1
    else if (repetitions === 1) intervalDays = 6
    else intervalDays = Math.max(1, Math.round(intervalDays * ef))
    repetitions += 1
  }

  ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  if (ef < 1.3) ef = 1.3

  return {
    ...card,
    ef,
    intervalDays,
    repetitions,
    dueAt: now + intervalDays * 24 * 60 * 60 * 1000,
    lastQuality: q,
  }
}
