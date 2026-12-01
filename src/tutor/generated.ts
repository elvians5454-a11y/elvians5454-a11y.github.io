import { validateSubject } from '../content/validate.ts'
import type { Subject } from '../content/types.ts'
import { freshCard } from '../engine/sm2.ts'
import type { Snapshot } from '../model.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function slug(value: string, fallback: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return cleaned || fallback
}

function takenIds(snapshot: Snapshot): Set<string> {
  const ids = new Set<string>()
  for (const subject of snapshot.customSubjects ?? []) {
    if (!isRecord(subject) || typeof subject.id !== 'string') continue
    ids.add(subject.id)
    if (!Array.isArray(subject.skills)) continue
    for (const skill of subject.skills) {
      if (!isRecord(skill) || typeof skill.id !== 'string') continue
      ids.add(skill.id)
      if (!Array.isArray(skill.questions)) continue
      for (const question of skill.questions) {
        if (isRecord(question) && typeof question.id === 'string') ids.add(question.id)
      }
    }
  }
  return ids
}

function unique(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

/** Turn a tutor JSON lesson into a subject the adaptive engine can schedule. */
export function acceptGeneratedSubject(
  snapshot: Snapshot,
  raw: unknown,
  now: number,
): { snapshot: Snapshot; subject: Subject } | { error: string } {
  if (!isRecord(raw)) return { error: 'The lesson was not an object' }
  const taken = takenIds(snapshot)
  const subjectId = unique(slug(String(raw.id ?? raw.title ?? 'extra'), 'extra'), taken)
  taken.add(subjectId)
  const skillsIn = Array.isArray(raw.skills) ? raw.skills : []
  const skills = skillsIn.map((skill) => {
    if (!isRecord(skill)) return skill
    const skillId = unique(slug(String(skill.id ?? `${subjectId}-skill`), `${subjectId}-skill`), taken)
    taken.add(skillId)
    const questionsIn = Array.isArray(skill.questions) ? skill.questions : []
    const questions = questionsIn.map((question, questionIndex) => {
      if (!isRecord(question)) return question
      const questionId = unique(slug(`${skillId}-${questionIndex + 1}`, `${skillId}-${questionIndex + 1}`), taken)
      taken.add(questionId)
      return { ...question, id: questionId }
    })
    return { ...skill, id: skillId, questions }
  })
  const subject = {
    id: subjectId,
    title: typeof raw.title === 'string' ? raw.title : 'Extra practice',
    tagline: typeof raw.tagline === 'string' ? raw.tagline : 'Added by your tutor',
    blurb: typeof raw.blurb === 'string' ? raw.blurb : 'A short lesson written for you.',
    hue: typeof raw.hue === 'string' ? raw.hue : '#6d5efc',
    order: typeof raw.order === 'number' ? raw.order : 80 + (snapshot.customSubjects?.length ?? 0),
    skills,
  }
  const errors = validateSubject(subject)
  if (errors.length > 0) return { error: errors[0] ?? 'The lesson did not pass checks' }

  const cards = { ...snapshot.cards }
  for (const skill of (subject as Subject).skills) {
    for (const question of skill.questions) {
      cards[question.id] = freshCard(question.id, skill.id, now)
    }
  }
  return {
    subject: subject as Subject,
    snapshot: {
      ...snapshot,
      customSubjects: [...(snapshot.customSubjects ?? []), subject],
      cards,
      updatedAt: now,
    },
  }
}
