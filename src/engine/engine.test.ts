import { describe, expect, it } from 'vitest'
import { bktUpdate } from './bkt.ts'
import { nextStepCopy } from './copy.ts'
import { expectedSuccess, timeFactor, updateAbility, updateDifficulty } from './elo.ts'
import { pickPlacement } from './placement.ts'
import { applyOutcome, beginSnapshot } from './progress.ts'
import { recommendNext } from './recommend.ts'
import { fitFor, selectQuestion } from './select.ts'
import { freshCard, reviewSm2, sm2Quality } from './sm2.ts'
import { dayKey, nextStreak } from './streak.ts'
import { BKT, difficultyElo, type QuestionRef, type SkillModel } from '../model.ts'

const skill = 'adding'

function question(id: string, difficulty: QuestionRef['difficulty'], skillId = skill): QuestionRef {
  return { id, skillId, difficulty, expectedSeconds: 12 }
}

describe('Bayesian Knowledge Tracing', () => {
  it('raises mastery after a correct answer and lowers it after a miss', () => {
    const learned = bktUpdate(BKT.prior, true, BKT)
    const missed = bktUpdate(BKT.prior, false, BKT)
    expect(learned).toBeGreaterThan(BKT.prior)
    expect(missed).toBeLessThan(BKT.prior)
    expect(learned).toBeCloseTo(0.5698, 3)
    expect(missed).toBeCloseTo(0.142, 3)
  })

  it('treats a fast correct answer as stronger evidence than a slow one', () => {
    const fast = bktUpdate(BKT.prior, true, BKT, { fast: true })
    const slow = bktUpdate(BKT.prior, true, BKT, { slow: true })
    expect(fast).toBeGreaterThan(slow)
    expect(slow).toBeGreaterThan(BKT.prior)
  })

  it('stays inside the open unit interval', () => {
    const high = bktUpdate(0.97, true, BKT, { fast: true })
    const low = bktUpdate(0.02, false, BKT, { fast: true })
    expect(high).toBeLessThanOrEqual(0.99)
    expect(low).toBeGreaterThanOrEqual(0.01)
  })
})

describe('Elo ratings', () => {
  it('expects about 76% success when ability is comfortably above difficulty', () => {
    const expected = expectedSuccess(1000, difficultyElo(1))
    expect(expected).toBeGreaterThan(0.7)
    expect(expected).toBeLessThan(0.85)
  })

  it('moves ability up after a hit and down after a miss', () => {
    const up = updateAbility(1000, 0.75, true, 40)
    const down = updateAbility(1000, 0.75, false, 40)
    expect(up).toBeGreaterThan(1000)
    expect(down).toBeLessThan(1000)
  })

  it('makes a question harder when the learner misses it', () => {
    const harder = updateDifficulty(900, 0.8, false, 20)
    const easier = updateDifficulty(900, 0.8, true, 20)
    expect(harder).toBeGreaterThan(900)
    expect(easier).toBeLessThan(900)
  })

  it('weights fast answers more heavily', () => {
    expect(timeFactor(true, 2_000, 12_000)).toBeGreaterThan(1)
    expect(timeFactor(true, 30_000, 12_000)).toBeLessThan(1)
    expect(timeFactor(false, 1_000, 12_000)).toBeGreaterThan(1)
  })
})

describe('SM-2 scheduling', () => {
  const now = Date.UTC(2026, 11, 1)

  it('schedules 1 day, then 6 days, then interval times easiness', () => {
    let card = freshCard('q', skill, now)
    card = reviewSm2(card, 5, now)
    expect(card.repetitions).toBe(1)
    expect(card.intervalDays).toBe(1)
    expect(card.ef).toBeCloseTo(2.6, 5)

    card = reviewSm2(card, 5, now)
    expect(card.repetitions).toBe(2)
    expect(card.intervalDays).toBe(6)

    card = reviewSm2(card, 5, now)
    expect(card.intervalDays).toBe(16)
    expect(card.dueAt).toBe(now + 16 * 86_400_000)
  })

  it('resets the streak of repetitions when quality is below 3', () => {
    let card = freshCard('q', skill, now)
    card = reviewSm2(card, 4, now)
    card = reviewSm2(card, 4, now)
    card = reviewSm2(card, 1, now)
    expect(card.repetitions).toBe(0)
    expect(card.intervalDays).toBe(1)
    expect(card.ef).toBeGreaterThanOrEqual(1.3)
  })

  it('gives a fast correct answer a higher quality than a slow miss', () => {
    expect(sm2Quality(true, 3_000, 12_000)).toBe(5)
    expect(sm2Quality(true, 12_000, 12_000)).toBe(4)
    expect(sm2Quality(false, 2_000, 12_000)).toBe(0)
    expect(sm2Quality(false, 20_000, 12_000)).toBe(2)
  })
})

describe('question selection', () => {
  const bank = [1, 2, 3, 4, 5].flatMap((difficulty) =>
    [0, 1, 2, 3, 4, 5].map((index) => question(`q-${difficulty}-${index}`, difficulty as QuestionRef['difficulty'])),
  )

  it('starts a new learner on a warm-up question inside the target band', () => {
    const picked = selectQuestion({
      questions: bank,
      ability: 1000,
      ratings: {},
      cards: {},
      now: 0,
    })
    expect(picked?.question.difficulty).toBe(1)
    expect(picked?.fit).toBe('just-right')
    expect(fitFor(picked?.expected ?? 0)).toBe('just-right')
  })

  it('steps the difficulty up after a run of fast correct answers', () => {
    let snapshot = beginSnapshot(
      { name: 'A', goalSubjectId: 'math', createdAt: 0, streak: 0, lastActiveDay: null },
      0,
    )
    const seen: string[] = []
    const levels: number[] = []
    for (let round = 0; round < 8; round += 1) {
      const ability = snapshot.skills[skill]?.ability ?? 1000
      const picked = selectQuestion({
        questions: bank,
        ability,
        ratings: snapshot.ratings,
        cards: snapshot.cards,
        now: round,
        avoidIds: seen,
      })
      expect(picked).not.toBeNull()
      levels.push(picked!.question.difficulty)
      snapshot = applyOutcome(snapshot, {
        question: picked!.question,
        subjectId: 'math',
        correct: true,
        responseTimeMs: 3_000,
        now: round + 1,
        source: 'practice',
      }).snapshot
      seen.push(picked!.question.id)
    }
    expect(snapshot.skills[skill]!.ability).toBeGreaterThan(1040)
    expect(levels.at(-1)!).toBeGreaterThan(levels[0]!)
  })

  it('eases off after a miss on a hard question', () => {
    const hardBank = bank
    const first = selectQuestion({
      questions: hardBank,
      ability: 1500,
      ratings: {},
      cards: {},
      now: 0,
    })
    expect(first?.question.difficulty).toBe(5)
    const graded = applyOutcome(
      {
        ...beginSnapshot(
          { name: 'A', goalSubjectId: 'math', createdAt: 0, streak: 0, lastActiveDay: null },
          0,
        ),
        skills: {
          [skill]: {
            skillId: skill,
            pLearn: 0.6,
            ability: 1500,
            attempts: 4,
            correct: 3,
            streak: 2,
            lastSeen: 0,
          },
        },
      },
      {
        question: first!.question,
        subjectId: 'math',
        correct: false,
        responseTimeMs: 2_000,
        now: 1_000,
        source: 'practice',
      },
    )
    const second = selectQuestion({
      questions: hardBank,
      ability: graded.snapshot.skills[skill]!.ability,
      ratings: graded.snapshot.ratings,
      cards: graded.snapshot.cards,
      now: 2_000,
      avoidIds: [first!.question.id],
    })
    expect(second!.question.difficulty).toBeLessThan(first!.question.difficulty)
  })

  it('prefers a due review when it still sits near the target band', () => {
    const dueId = 'q-1-4'
    const picked = selectQuestion({
      questions: bank.filter((item) => item.difficulty === 1),
      ability: 1000,
      ratings: {},
      cards: {
        [dueId]: { ...freshCard(dueId, skill, 0), dueAt: 0 },
      },
      now: 10,
    })
    expect(picked?.question.id).toBe(dueId)
    expect(picked?.reason).toBe('review')
  })
})

describe('recommendations and placement', () => {
  const skills = [
    { subjectId: 'math', skillId: 'math-add' },
    { subjectId: 'math', skillId: 'math-sub' },
    { subjectId: 'eng', skillId: 'eng-syn' },
  ]

  it('keeps the learner on the weakest goal skill before exploring elsewhere', () => {
    const models: Record<string, SkillModel> = {
      'math-add': {
        skillId: 'math-add',
        pLearn: 0.42,
        ability: 1000,
        attempts: 2,
        correct: 1,
        streak: 0,
        lastSeen: 1,
      },
      'math-sub': {
        skillId: 'math-sub',
        pLearn: 0.7,
        ability: 1100,
        attempts: 2,
        correct: 2,
        streak: 2,
        lastSeen: 1,
      },
    }
    const next = recommendNext({ skills, models, cards: {}, goalSubjectId: 'math', now: 5 })
    expect(next).toEqual({ subjectId: 'math', skillId: 'math-add', reason: 'build' })
  })

  it('puts a due goal review ahead of a weaker skill', () => {
    const next = recommendNext({
      skills,
      models: {},
      cards: {
        q: {
          questionId: 'q',
          skillId: 'math-sub',
          ef: 2.5,
          intervalDays: 1,
          repetitions: 1,
          dueAt: 0,
          lastQuality: 4,
        },
      },
      goalSubjectId: 'math',
      now: 10,
    })
    expect(next?.skillId).toBe('math-sub')
    expect(next?.reason).toBe('review')
  })

  it('explores another subject only after the goal is in good shape', () => {
    const models: Record<string, SkillModel> = {
      'math-add': {
        skillId: 'math-add',
        pLearn: 0.95,
        ability: 1300,
        attempts: 8,
        correct: 8,
        streak: 4,
        lastSeen: 1,
      },
      'math-sub': {
        skillId: 'math-sub',
        pLearn: 0.93,
        ability: 1280,
        attempts: 8,
        correct: 7,
        streak: 3,
        lastSeen: 1,
      },
    }
    const next = recommendNext({ skills, models, cards: {}, goalSubjectId: 'math', now: 5 })
    expect(next).toEqual({ subjectId: 'eng', skillId: 'eng-syn', reason: 'explore' })
  })

  it('spreads placement questions across skills and prefers level 2 first', () => {
    const questions = ['a', 'b', 'c'].flatMap((skillId) =>
      ([1, 2, 3] as const).map((difficulty) => question(`${skillId}-${difficulty}`, difficulty, skillId)),
    )
    const picked = pickPlacement(questions, 6)
    expect(picked.map((item) => item.skillId)).toEqual(['a', 'b', 'c', 'a', 'b', 'c'])
    expect(picked.slice(0, 3).every((item) => item.difficulty === 2)).toBe(true)
    expect(picked.slice(3).every((item) => item.difficulty === 1)).toBe(true)
  })
})

describe('progress snapshot', () => {
  it('updates mastery, schedules the card, and starts a streak without mutating the previous save', () => {
    const started = beginSnapshot(
      { name: 'Richard', goalSubjectId: 'math', createdAt: 0, streak: 0, lastActiveDay: null },
      0,
    )
    const { snapshot, result } = applyOutcome(started, {
      question: question('math-add-1', 1),
      subjectId: 'math',
      correct: true,
      responseTimeMs: 4_000,
      now: new Date(2026, 11, 1, 12).getTime(),
      source: 'practice',
    })
    expect(started.skills['adding']).toBeUndefined()
    expect(result.pLearnAfter).toBeGreaterThan(result.pLearnBefore)
    expect(snapshot.skills.adding?.attempts).toBe(1)
    expect(snapshot.cards['math-add-1']?.intervalDays).toBe(1)
    expect(snapshot.profile.streak).toBe(1)
    expect(snapshot.attempts).toHaveLength(1)
  })

  it('continues a streak on the next calendar day and resets after a gap', () => {
    const monday = new Date(2026, 11, 1, 15).getTime()
    const tuesday = new Date(2026, 11, 2, 9).getTime()
    const thursday = new Date(2026, 11, 4, 9).getTime()
    expect(nextStreak(1, dayKey(monday), monday).streak).toBe(1)
    expect(nextStreak(1, dayKey(monday), tuesday).streak).toBe(2)
    expect(nextStreak(2, dayKey(monday), thursday).streak).toBe(1)
  })
})

describe('learner-facing copy', () => {
  it('describes whether the next question steps up, eases off, or holds', () => {
    expect(nextStepCopy(2, 3)).toMatch(/steps up/)
    expect(nextStepCopy(3, 1)).toMatch(/eases off/)
    expect(nextStepCopy(2, 2)).toMatch(/sweet spot/)
    expect(nextStepCopy(2, null)).toMatch(/last one/)
  })
})
