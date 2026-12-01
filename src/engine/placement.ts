import type { Difficulty, QuestionRef } from '../model.ts'

const PREFERENCE: Difficulty[] = [2, 1, 3, 4, 5]

function preference(difficulty: Difficulty): number {
  const index = PREFERENCE.indexOf(difficulty)
  return index === -1 ? PREFERENCE.length : index
}

/** Round-robin across skills, preferring mid-easy questions for a short placement. */
export function pickPlacement(questions: QuestionRef[], count: number): QuestionRef[] {
  const order: string[] = []
  const buckets = new Map<string, QuestionRef[]>()
  for (const question of questions) {
    const bucket = buckets.get(question.skillId)
    if (bucket) bucket.push(question)
    else {
      buckets.set(question.skillId, [question])
      order.push(question.skillId)
    }
  }
  for (const bucket of buckets.values()) {
    bucket.sort((a, b) => preference(a.difficulty) - preference(b.difficulty) || a.id.localeCompare(b.id))
  }

  const picked: QuestionRef[] = []
  while (picked.length < count) {
    let progressed = false
    for (const skillId of order) {
      if (picked.length >= count) break
      const next = buckets.get(skillId)?.shift()
      if (!next) continue
      picked.push(next)
      progressed = true
    }
    if (!progressed) break
  }
  return picked
}
