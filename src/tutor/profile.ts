import type { SkillModel, TutorLevel, TutorProfile } from '../model.ts'

const EMPTY: TutorProfile = {
  version: 1,
  level: 'starting',
  strengths: [],
  weakSkills: [],
  misconceptions: [],
  preferences: [],
  recentSessions: [],
  updatedAt: 0,
}

function unique(items: string[], max: number, itemMax: number): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    const text = item.trim().slice(0, itemMax)
    const key = text.toLowerCase()
    if (text.length < 2 || seen.has(key)) continue
    seen.add(key)
    result.push(text)
    if (result.length >= max) break
  }
  return result
}

function levelFor(values: number[]): TutorLevel {
  if (values.length === 0) return 'starting'
  const average = values.reduce((sum, value) => sum + value, 0) / values.length
  if (average >= 0.85) return 'strong'
  if (average >= 0.65) return 'steady'
  if (average >= 0.4) return 'growing'
  return 'starting'
}

/** Rebuild the compact profile from mastery, then fold in notes from the tutor. */
export function deriveProfile(input: {
  skillTitles: { skillId: string; title: string }[]
  skills: Record<string, SkillModel>
  attempts: { skillId: string; correct: boolean }[]
  previous?: TutorProfile | null
  now: number
  sessionSummary?: string
  notes?: { misconceptions?: string[]; preferences?: string[] }
}): TutorProfile {
  const previous = input.previous ?? EMPTY
  const attempted = new Set(input.attempts.map((attempt) => attempt.skillId))
  const ranked = input.skillTitles.map((skill) => ({
    title: skill.title,
    skillId: skill.skillId,
    pLearn: input.skills[skill.skillId]?.pLearn ?? 0.2,
    attempts: input.skills[skill.skillId]?.attempts ?? 0,
  }))
  const practiced = ranked.filter((skill) => skill.attempts > 0 || attempted.has(skill.skillId))
  const strengths = practiced
    .filter((skill) => skill.pLearn >= 0.75)
    .sort((a, b) => b.pLearn - a.pLearn)
    .map((skill) => skill.title)
  const weakFromScore = practiced
    .filter((skill) => skill.pLearn < 0.5)
    .sort((a, b) => a.pLearn - b.pLearn)
    .map((skill) => skill.title)
  const weak =
    weakFromScore.length > 0
      ? weakFromScore
      : [...practiced].sort((a, b) => a.pLearn - b.pLearn).slice(0, 3).map((skill) => skill.title)

  const missed = input.attempts
    .filter((attempt) => !attempt.correct)
    .slice(-3)
    .map((attempt) => input.skillTitles.find((skill) => skill.skillId === attempt.skillId)?.title)
    .filter((title): title is string => Boolean(title))
    .map((title) => `Missed a question in ${title}`)

  const summary = input.sessionSummary?.trim()
  const recent = summary
    ? [...previous.recentSessions, { at: input.now, summary: summary.slice(0, 240) }].slice(-6)
    : previous.recentSessions.slice(-6)

  return {
    version: 1,
    level: levelFor(practiced.map((skill) => skill.pLearn)),
    strengths: unique(strengths, 5, 80),
    weakSkills: unique(weak, 5, 80),
    misconceptions: unique(
      [...previous.misconceptions, ...(input.notes?.misconceptions ?? []), ...missed],
      8,
      140,
    ),
    preferences: unique([...previous.preferences, ...(input.notes?.preferences ?? [])], 6, 80),
    recentSessions: recent,
    updatedAt: input.now,
  }
}
