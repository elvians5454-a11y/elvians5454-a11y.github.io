import { describe, expect, it } from 'vitest'
import { beginSnapshot } from '../engine/progress.ts'
import { askingRound, startRound } from '../engine/round.ts'
import type { QuestionRef, Snapshot } from '../model.ts'
import { fileNameFor, packSnapshot, unpackSnapshot } from './portable.ts'
import { isSnapshot } from './repository.ts'

function sample(): Snapshot {
  return beginSnapshot(
    {
      name: 'Richard Dwamenah',
      goalSubjectId: 'math-basics',
      createdAt: 10,
      streak: 2,
      lastActiveDay: '2026-12-01',
    },
    10,
  )
}

const questions: QuestionRef[] = [
  { id: 'math-add-1', skillId: 'math-add', difficulty: 1, expectedSeconds: 12 },
  { id: 'math-add-2', skillId: 'math-add', difficulty: 2, expectedSeconds: 12 },
]

describe('portable learner file', () => {
  it('packs and unpacks the same progress', () => {
    const snapshot = sample()
    const raw = packSnapshot(snapshot, 99)
    expect(unpackSnapshot(raw)).toEqual(snapshot)
    expect(fileNameFor(snapshot)).toBe('nimbo-richard-dwamenah.json')
  })

  it('rejects a file that is not a Nimbo save', () => {
    expect(() => unpackSnapshot('{"kind":"other"}')).toThrow(/not a Nimbo learner file/)
    expect(() => unpackSnapshot('not json')).toThrow(/not valid JSON/)
  })

  it('still reads a save from before rounds could resume', () => {
    const snapshot = sample()
    expect(isSnapshot(snapshot)).toBe(true)
    expect(snapshot.openRound).toBeUndefined()
  })

  it('accepts an open round and rejects a broken one', () => {
    const snapshot = {
      ...sample(),
      openRound: askingRound({
        subjectId: 'math-basics',
        skillId: 'math-add',
        questionId: 'math-add-1',
        seenIds: [],
        completed: 0,
        correctCount: 0,
        openingMastery: 0.2,
      }),
    }
    expect(isSnapshot(snapshot)).toBe(true)
    expect(isSnapshot({ ...snapshot, openRound: { status: 'asking' } })).toBe(false)
  })
})

describe('resuming a round', () => {
  it('returns the same question after a refresh', () => {
    const round = askingRound({
      subjectId: 'math-basics',
      skillId: 'math-add',
      questionId: 'math-add-2',
      seenIds: ['math-add-1'],
      completed: 1,
      correctCount: 1,
      openingMastery: 0.42,
    })
    const started = startRound({
      round,
      subjectId: 'math-basics',
      skillId: 'math-add',
      questions,
      ability: 1000,
      pLearn: 0.7,
      ratings: {},
      cards: {},
      now: 5,
      fresh: false,
    })
    expect(started.status).toBe('asking')
    expect(started.selection?.question.id).toBe('math-add-2')
    expect(started.completed).toBe(1)
    expect(started.openingMastery).toBe(0.42)
  })

  it('restores the checked answer instead of asking it again', () => {
    const round = {
      ...askingRound({
        subjectId: 'math-basics',
        skillId: 'math-add',
        questionId: 'math-add-1',
        seenIds: ['math-add-1'],
        completed: 1,
        correctCount: 1,
        openingMastery: 0.2,
      }),
      status: 'feedback' as const,
      nextQuestionId: 'math-add-2',
      feedback: { correct: true, expected: 0.8, pLearnBefore: 0.2, pLearnAfter: 0.5, responseTimeMs: 3000 },
    }
    const started = startRound({
      round,
      subjectId: 'math-basics',
      skillId: 'math-add',
      questions,
      ability: 1000,
      pLearn: 0.5,
      ratings: {},
      cards: {},
      now: 5,
      fresh: false,
    })
    expect(started.status).toBe('feedback')
    expect(started.selection?.question.id).toBe('math-add-1')
    expect(started.next?.question.id).toBe('math-add-2')
    expect(started.feedback?.correct).toBe(true)
  })

  it('keeps a finished round from starting over until asked', () => {
    const round = { ...askingRound({
      subjectId: 'math-basics',
      skillId: 'math-add',
      questionId: 'math-add-1',
      seenIds: ['math-add-1'],
      completed: 5,
      correctCount: 4,
      openingMastery: 0.2,
    }), status: 'finished' as const }
    const held = startRound({
      round,
      subjectId: 'math-basics',
      skillId: 'math-add',
      questions,
      ability: 1000,
      pLearn: 0.8,
      ratings: {},
      cards: {},
      now: 5,
      fresh: false,
    })
    expect(held.status).toBe('finished')
    expect(held.correctCount).toBe(4)
    const again = startRound({
      round,
      subjectId: 'math-basics',
      skillId: 'math-add',
      questions,
      ability: 1000,
      pLearn: 0.8,
      ratings: {},
      cards: {},
      now: 5,
      fresh: true,
    })
    expect(again.status).toBe('asking')
    expect(again.completed).toBe(0)
    expect(again.selection).not.toBeNull()
  })
})
