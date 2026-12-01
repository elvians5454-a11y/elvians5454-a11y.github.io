import { initialSkill, type ReviewCard, type SkillModel } from '../model.ts'

export type SkillPointer = {
  subjectId: string
  skillId: string
}

export type Recommendation = SkillPointer & {
  reason: 'review' | 'build' | 'explore'
}

function masteryOf(models: Record<string, SkillModel>, skillId: string): number {
  return (models[skillId] ?? initialSkill(skillId)).pLearn
}

function dueCount(skillId: string, cards: Record<string, ReviewCard>, now: number): number {
  let count = 0
  for (const card of Object.values(cards)) {
    if (card.skillId === skillId && card.dueAt <= now) count += 1
  }
  return count
}

/**
 * Prefer due reviews in the learner's goal subject, then the weakest goal
 * skill, and only then skills outside the goal.
 */
export function recommendNext(input: {
  skills: SkillPointer[]
  models: Record<string, SkillModel>
  cards: Record<string, ReviewCard>
  goalSubjectId: string
  now: number
}): Recommendation | null {
  if (input.skills.length === 0) return null

  const ranked = input.skills.map((skill) => ({
    ...skill,
    mastery: masteryOf(input.models, skill.skillId),
    due: dueCount(skill.skillId, input.cards, input.now),
    goal: skill.subjectId === input.goalSubjectId,
  }))

  const due = ranked
    .filter((skill) => skill.due > 0)
    .sort((a, b) => Number(b.goal) - Number(a.goal) || b.due - a.due || a.mastery - b.mastery)
  if (due[0]) return { subjectId: due[0].subjectId, skillId: due[0].skillId, reason: 'review' }

  const goalOpen = ranked
    .filter((skill) => skill.goal && skill.mastery < 0.9)
    .sort((a, b) => a.mastery - b.mastery || a.skillId.localeCompare(b.skillId))
  if (goalOpen[0]) return { subjectId: goalOpen[0].subjectId, skillId: goalOpen[0].skillId, reason: 'build' }

  const explore = ranked
    .filter((skill) => skill.mastery < 0.9)
    .sort((a, b) => a.mastery - b.mastery || a.skillId.localeCompare(b.skillId))
  if (explore[0]) return { subjectId: explore[0].subjectId, skillId: explore[0].skillId, reason: 'explore' }

  const fallback = [...ranked].sort((a, b) => Number(b.goal) - Number(a.goal) || a.mastery - b.mastery)[0]
  if (!fallback) return null
  return { subjectId: fallback.subjectId, skillId: fallback.skillId, reason: 'build' }
}
