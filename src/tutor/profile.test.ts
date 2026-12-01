import { describe, expect, it } from 'vitest'
import type { SkillModel } from '../model.ts'
import { deriveProfile } from './profile.ts'

function skill(id: string, pLearn: number, attempts = 3): SkillModel {
  return { skillId: id, pLearn, ability: 1000, attempts, correct: 1, streak: 0, lastSeen: 1 }
}

const titles = [
  { skillId: 'math-add', title: 'Addition' },
  { skillId: 'math-mul', title: 'Multiplication' },
]

describe('learner profile', () => {
  it('reads strengths and weak skills from mastery', () => {
    const profile = deriveProfile({
      skillTitles: titles,
      skills: {
        'math-add': skill('math-add', 0.9),
        'math-mul': skill('math-mul', 0.3),
      },
      attempts: [
        { skillId: 'math-add', correct: true },
        { skillId: 'math-mul', correct: false },
      ],
      now: 20,
    })
    expect(profile.strengths).toContain('Addition')
    expect(profile.weakSkills).toContain('Multiplication')
    expect(profile.level).toBe('growing')
    expect(profile.misconceptions).toContain('Missed a question in Multiplication')
  })

  it('keeps chat notes and the latest session summary', () => {
    const first = deriveProfile({
      skillTitles: titles,
      skills: { 'math-add': skill('math-add', 0.4, 1) },
      attempts: [],
      now: 10,
      sessionSummary: 'Asked for a hint on carrying.',
      notes: { preferences: ['short hints'], misconceptions: ['Carrying means the ones digit stays 12'] },
    })
    const second = deriveProfile({
      skillTitles: titles,
      skills: { 'math-add': skill('math-add', 0.42, 2) },
      attempts: [],
      previous: first,
      now: 30,
      sessionSummary: 'Tried addition again.',
      notes: { preferences: ['short hints'], misconceptions: ['Carrying means the ones digit stays 12'] },
    })
    expect(second.preferences).toEqual(['short hints'])
    expect(second.misconceptions).toContain('Carrying means the ones digit stays 12')
    expect(second.recentSessions.map((session) => session.summary)).toEqual([
      'Asked for a hint on carrying.',
      'Tried addition again.',
    ])
  })
})
