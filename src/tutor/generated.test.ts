import { describe, expect, it } from 'vitest'
import { beginSnapshot } from '../engine/progress.ts'
import { acceptGeneratedSubject } from './generated.ts'

const lesson = {
  id: 'fractions',
  title: 'Fractions',
  tagline: 'Parts of a whole',
  blurb: 'A short extra lesson.',
  hue: '#6d5efc',
  order: 80,
  skills: [
    {
      id: 'fractions-half',
      title: 'Halves',
      summary: 'One of two equal parts.',
      lesson: {
        title: 'Split in two',
        ideas: ['Two equal parts are halves.', 'One half is written 1/2.'],
        example: { prompt: 'A bar cut in two', walkthrough: 'Each piece is 1/2.' },
      },
      questions: [1, 2, 3, 4].map((n) => ({
        id: `fractions-half-${n}`,
        type: 'choice' as const,
        prompt: `Which shows one half? Set ${n}`,
        choices: ['1/3', '1/2', '2/2'],
        answer: 1,
        difficulty: 1 as const,
        expectedSeconds: 12,
        explanation: '1/2 is one of two equal parts.',
      })),
    },
  ],
}

function snapshot() {
  return beginSnapshot(
    { name: 'Richard', goalSubjectId: 'math-basics', createdAt: 1, streak: 0, lastActiveDay: null },
    1,
  )
}

describe('generated lessons', () => {
  it('accepts a valid lesson and schedules its questions for review', () => {
    const result = acceptGeneratedSubject(snapshot(), lesson, 50)
    expect('error' in result).toBe(false)
    if ('error' in result) return
    expect(result.subject.skills[0]?.questions).toHaveLength(4)
    const questionId = result.subject.skills[0]?.questions[0]?.id
    expect(questionId).toBeTruthy()
    expect(result.snapshot.cards[questionId ?? '']?.dueAt).toBe(50)
    expect(result.snapshot.cards[questionId ?? '']?.ef).toBe(2.5)
  })

  it('rejects a skill that does not have a real question bank', () => {
    const thin = {
      ...lesson,
      skills: [{ ...lesson.skills[0], questions: lesson.skills[0].questions.slice(0, 1) }],
    }
    const result = acceptGeneratedSubject(snapshot(), thin, 50)
    expect('error' in result).toBe(true)
  })
})
