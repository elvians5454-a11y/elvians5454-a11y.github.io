import { clamp, ELO } from '../model.ts'

/** Chance of a correct answer when ability faces a question of the given difficulty Elo. */
export function expectedSuccess(ability: number, difficulty: number): number {
  const exponent = (difficulty - ability) / 400
  const value = 1 / (1 + 10 ** exponent)
  return clamp(value, 0.01, 0.99)
}

/**
 * Scales the Elo step. Fast correct answers and fast misses move ratings more.
 * A slow correct answer still counts, but as a smaller step.
 */
export function timeFactor(correct: boolean, responseTimeMs: number, expectedMs: number): number {
  const ratio = responseTimeMs / Math.max(expectedMs, 1)
  if (correct) {
    if (ratio < 0.55) return 1.35
    if (ratio < 1.2) return 1
    if (ratio < 2) return 0.65
    return 0.45
  }
  if (ratio < 0.4) return 1.4
  if (ratio > 1.6) return 0.85
  return 1
}

export function updateAbility(ability: number, expected: number, correct: boolean, k: number): number {
  const actual = correct ? 1 : 0
  return ability + k * (actual - expected)
}

export function updateDifficulty(difficulty: number, expected: number, correct: boolean, k: number): number {
  const actual = correct ? 1 : 0
  const next = difficulty + k * (expected - actual)
  return clamp(next, ELO.minDifficulty, ELO.maxDifficulty)
}
