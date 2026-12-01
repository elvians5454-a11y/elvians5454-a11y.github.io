import type { QuestionRef } from '../model.ts'
import { toRef } from './response.ts'
import type { Question, SkillContent, Subject } from './types.ts'
import { validateCatalog, validateSubject } from './validate.ts'

const modules = import.meta.glob('./subjects/*.json', {
  eager: true,
  import: 'default',
})

function unwrap(value: unknown): unknown {
  if (value && typeof value === 'object' && 'default' in value) {
    const keys = Object.keys(value)
    if (keys.length === 1) return (value as { default: unknown }).default
  }
  return value
}

export function loadCatalog(): Subject[] {
  const errors: string[] = []
  const subjects: Subject[] = []
  const entries = Object.entries(modules).sort(([a], [b]) => a.localeCompare(b))
  for (const [path, mod] of entries) {
    const data = unwrap(mod)
    const problems = validateSubject(data).map((problem) => `${path}: ${problem}`)
    if (problems.length > 0) errors.push(...problems)
    else subjects.push(data as Subject)
  }
  if (errors.length === 0) errors.push(...validateCatalog(subjects))
  if (errors.length > 0) {
    throw new Error(`Nimbo content is invalid\n${errors.join('\n')}`)
  }
  return subjects.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}

let cached: Subject[] | null = null

export function catalog(): Subject[] {
  cached ??= loadCatalog()
  return cached
}

export function withCustom(custom: unknown[] | undefined): Subject[] {
  const base = catalog()
  if (!custom?.length) return base
  const taken = new Set(base.map((subject) => subject.id))
  const extra: Subject[] = []
  for (const item of custom) {
    if (validateSubject(item).length > 0) continue
    const subject = item as Subject
    if (taken.has(subject.id)) continue
    taken.add(subject.id)
    extra.push(subject)
  }
  return [...base, ...extra].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}

export function findSubject(subjects: Subject[], subjectId: string): Subject | undefined {
  return subjects.find((subject) => subject.id === subjectId)
}

export function findSkill(
  subjects: Subject[],
  subjectId: string,
  skillId: string,
): { subject: Subject; skill: SkillContent } | null {
  const subject = findSubject(subjects, subjectId)
  const skill = subject?.skills.find((item) => item.id === skillId)
  if (!subject || !skill) return null
  return { subject, skill }
}

export function skillQuestions(skill: SkillContent): Question[] {
  return skill.questions
}

export function skillRefs(skill: SkillContent): QuestionRef[] {
  return skill.questions.map((question) => toRef(question, skill.id))
}

export function subjectRefs(subject: Subject): QuestionRef[] {
  return subject.skills.flatMap((skill) => skillRefs(skill))
}

export function allSkillPointers(subjects: Subject[]): { subjectId: string; skillId: string }[] {
  return subjects.flatMap((subject) => subject.skills.map((skill) => ({ subjectId: subject.id, skillId: skill.id })))
}
