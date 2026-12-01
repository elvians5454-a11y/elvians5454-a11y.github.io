import { clamp } from '../model.ts'

export type BktParams = {
  learn: number
  guess: number
  slip: number
}

export type BktEvidence = {
  fast?: boolean
  slow?: boolean
}

/**
 * One Bayesian Knowledge Tracing update.
 * A correct answer raises P(L). A miss lowers the posterior, then a small
 * learning transition is applied either way, matching the classic BKT step.
 * Fast answers count as stronger evidence (less like a lucky guess or a slip).
 */
export function bktUpdate(
  pLearn: number,
  correct: boolean,
  params: BktParams,
  evidence: BktEvidence = {},
): number {
  const prior = clamp(pLearn, 0.001, 0.999)
  let guess = clamp(params.guess, 0.01, 0.5)
  let slip = clamp(params.slip, 0.01, 0.5)

  if (correct && evidence.fast) guess *= 0.65
  if (correct && evidence.slow) guess = Math.min(0.45, guess * 1.35)
  if (!correct && evidence.fast) slip *= 0.7

  const numerator = correct ? prior * (1 - slip) : prior * slip
  const denominator = correct
    ? prior * (1 - slip) + (1 - prior) * guess
    : prior * slip + (1 - prior) * (1 - guess)
  const posterior = denominator === 0 ? prior : numerator / denominator
  const next = posterior + (1 - posterior) * clamp(params.learn, 0, 0.5)
  return clamp(next, 0.01, 0.99)
}
