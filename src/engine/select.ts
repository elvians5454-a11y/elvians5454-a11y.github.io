import {
  difficultyElo,
  TARGET_MAX,
  TARGET_MIN,
  type Fit,
  type QuestionRef,
  type ReviewCard,
} from '../model.ts'
import { expectedSuccess } from './elo.ts'

export function fitFor(expected: number): Fit {
  if (expected > TARGET_MAX) return 'gentler'
  if (expected < TARGET_MIN) return 'stretch'
  return 'just-right'
}

export type Selection = {
  question: QuestionRef
  expected: number
  fit: Fit
  reason: 'review' | 'practice'
  rating: number
}

export function questionRating(question: QuestionRef, ratings: Record<string, number>): number {
  return ratings[question.id] ?? difficultyElo(question.difficulty)
}

/**
 * Pick the next question whose expected success is as close as possible to
 * the 70–85% band. Due SM-2 cards get a modest boost. Recently seen ids are
 * pushed back so a short session does not repeat itself.
 */
export function selectQuestion(input: {
  questions: QuestionRef[]
  ability: number
  ratings: Record<string, number>
  cards: Record<string, ReviewCard>
  now: number
  avoidIds?: string[]
}): Selection | null {
  const avoid = new Set(input.avoidIds ?? [])
  if (input.questions.length === 0) return null

  const ranked = input.questions.map((question) => {
    const rating = questionRating(question, input.ratings)
    const expected = expectedSuccess(input.ability, rating)
    let band = 0
    if (expected < TARGET_MIN) band = TARGET_MIN - expected
    else if (expected > TARGET_MAX) band = expected - TARGET_MAX
    const card = input.cards[question.id]
    const due = card != null && card.dueAt <= input.now
    let score = band + Math.abs(expected - 0.775) * 0.15
    if (due) score -= 0.12
    if (!card) score -= 0.03
    if (avoid.has(question.id)) score += 0.5
    return { question, expected, rating, due, score }
  })

  ranked.sort((a, b) => a.score - b.score || a.question.id.localeCompare(b.question.id))
  const best = ranked[0]
  if (!best) return null
  return {
    question: best.question,
    expected: best.expected,
    fit: fitFor(best.expected),
    reason: best.due ? 'review' : 'practice',
    rating: best.rating,
  }
}
