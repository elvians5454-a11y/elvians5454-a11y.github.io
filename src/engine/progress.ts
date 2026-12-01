import { bktUpdate } from './bkt.ts'
import { expectedSuccess, timeFactor, updateAbility, updateDifficulty } from './elo.ts'
import { freshCard, reviewSm2, sm2Quality } from './sm2.ts'
import { fitFor } from './select.ts'
import { nextStreak } from './streak.ts'
import {
  ATTEMPT_LIMIT,
  BKT,
  difficultyElo,
  ELO,
  initialSkill,
  type Attempt,
  type AttemptSource,
  type Fit,
  type Profile,
  type QuestionRef,
  type Snapshot,
} from '../model.ts'

export type GradeResult = {
  expected: number
  quality: number
  fit: Fit
  abilityBefore: number
  abilityAfter: number
  pLearnBefore: number
  pLearnAfter: number
  ratingBefore: number
  ratingAfter: number
}

export function beginSnapshot(profile: Profile, now: number): Snapshot {
  return {
    version: 1,
    profile,
    skills: {},
    ratings: {},
    cards: {},
    attempts: [],
    updatedAt: now,
  }
}

export function applyOutcome(
  snapshot: Snapshot,
  input: {
    question: QuestionRef
    subjectId: string
    correct: boolean
    responseTimeMs: number
    now: number
    source: AttemptSource
  },
): { snapshot: Snapshot; result: GradeResult } {
  const previous = snapshot.skills[input.question.skillId] ?? initialSkill(input.question.skillId)
  const ratingBefore = snapshot.ratings[input.question.id] ?? difficultyElo(input.question.difficulty)
  const expected = expectedSuccess(previous.ability, ratingBefore)
  const speed = timeFactor(input.correct, input.responseTimeMs, input.question.expectedSeconds * 1000)
  const ratio = input.responseTimeMs / Math.max(input.question.expectedSeconds * 1000, 1)
  const pLearnAfter = bktUpdate(previous.pLearn, input.correct, BKT, {
    fast: ratio < 0.55,
    slow: ratio > 1.7,
  })
  const abilityAfter = updateAbility(previous.ability, expected, input.correct, ELO.kAbility * speed)
  const ratingAfter = updateDifficulty(ratingBefore, expected, input.correct, ELO.kQuestion * speed)
  const quality = sm2Quality(input.correct, input.responseTimeMs, input.question.expectedSeconds * 1000)
  const card = reviewSm2(
    snapshot.cards[input.question.id] ?? freshCard(input.question.id, input.question.skillId, input.now),
    quality,
    input.now,
  )

  const attempt: Attempt = {
    id: `${input.now}-${input.question.id}`,
    questionId: input.question.id,
    skillId: input.question.skillId,
    subjectId: input.subjectId,
    correct: input.correct,
    responseTimeMs: input.responseTimeMs,
    expected,
    difficulty: input.question.difficulty,
    abilityAfter,
    pLearnAfter,
    at: input.now,
    source: input.source,
  }

  const streak = nextStreak(snapshot.profile.streak, snapshot.profile.lastActiveDay, input.now)
  const attempts = [...snapshot.attempts, attempt]
  const trimmed = attempts.length > ATTEMPT_LIMIT ? attempts.slice(attempts.length - ATTEMPT_LIMIT) : attempts

  return {
    result: {
      expected,
      quality,
      fit: fitFor(expected),
      abilityBefore: previous.ability,
      abilityAfter,
      pLearnBefore: previous.pLearn,
      pLearnAfter,
      ratingBefore,
      ratingAfter,
    },
    snapshot: {
      ...snapshot,
      profile: {
        ...snapshot.profile,
        streak: streak.streak,
        lastActiveDay: streak.lastActiveDay,
      },
      skills: {
        ...snapshot.skills,
        [input.question.skillId]: {
          skillId: input.question.skillId,
          pLearn: pLearnAfter,
          ability: abilityAfter,
          attempts: previous.attempts + 1,
          correct: previous.correct + (input.correct ? 1 : 0),
          streak: input.correct ? previous.streak + 1 : 0,
          lastSeen: input.now,
        },
      },
      ratings: {
        ...snapshot.ratings,
        [input.question.id]: ratingAfter,
      },
      cards: {
        ...snapshot.cards,
        [input.question.id]: card,
      },
      attempts: trimmed,
      updatedAt: input.now,
    },
  }
}

export function placementSnapshot(input: {
  name: string
  goalSubjectId: string
  subjectId: string
  questions: QuestionRef[]
  outcomes: { correct: boolean; responseTimeMs: number }[]
  now: number
}): Snapshot {
  let snapshot = beginSnapshot(
    {
      name: input.name.trim(),
      goalSubjectId: input.goalSubjectId,
      createdAt: input.now,
      streak: 0,
      lastActiveDay: null,
    },
    input.now,
  )
  input.questions.forEach((question, index) => {
    const outcome = input.outcomes[index]
    if (!outcome) return
    snapshot = applyOutcome(snapshot, {
      question,
      subjectId: input.subjectId,
      correct: outcome.correct,
      responseTimeMs: outcome.responseTimeMs,
      now: input.now + index,
      source: 'placement',
    }).snapshot
  })
  return snapshot
}
