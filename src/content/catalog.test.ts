import { describe, expect, it } from 'vitest'
import { loadCatalog } from './catalog.ts'
import { isCorrect, parseNumericResponse } from './response.ts'
import { validateCatalog, validateSubject } from './validate.ts'

describe('seed content', () => {
  const subjects = loadCatalog()

  it('loads three subjects with skills, lessons, and question banks', () => {
    expect(subjects.map((subject) => subject.id)).toEqual([
      'math-basics',
      'english-vocabulary',
      'science-basics',
    ])
    for (const subject of subjects) {
      expect(subject.skills.length).toBeGreaterThanOrEqual(3)
      for (const skill of subject.skills) {
        expect(skill.lesson.ideas.length).toBeGreaterThanOrEqual(2)
        expect(skill.questions.length).toBeGreaterThanOrEqual(6)
      }
    }
    expect(validateCatalog(subjects)).toEqual([])
  })

  it('locks a few anchor answers so a bad edit is obvious', () => {
    const math = subjects.find((subject) => subject.id === 'math-basics')
    const addition = math?.skills.find((skill) => skill.id === 'math-add')
    const sum = addition?.questions.find((question) => question.id === 'math-add-5')
    expect(sum && isCorrect(sum, '83')).toBe(true)
    const space = subjects
      .find((subject) => subject.id === 'science-basics')
      ?.skills.find((skill) => skill.id === 'sci-space')
    const planets = space?.questions.find((question) => question.id === 'sci-space-4')
    expect(planets && isCorrect(planets, '8')).toBe(true)
  })

  it('parses numeric answers and rejects blanks', () => {
    expect(parseNumericResponse('1,000')).toBe(1000)
    expect(parseNumericResponse('12.0')).toBe(12)
    expect(parseNumericResponse('')).toBeNull()
    expect(parseNumericResponse('twelve')).toBeNull()
  })

  it('rejects a subject that is missing a lesson', () => {
    const errors = validateSubject({
      id: 'demo',
      title: 'Demo',
      tagline: 'Try',
      blurb: 'A short subject.',
      hue: '#fff',
      order: 9,
      skills: [{ id: 'demo-skill', title: 'Skill', summary: 'Sum', questions: [] }],
    })
    expect(errors.length).toBeGreaterThan(0)
  })
})
