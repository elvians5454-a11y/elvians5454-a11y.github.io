import type { QuestionRef } from '../model.ts'
import type { Question } from './types.ts'

export function toRef(question: Question, skillId: string): QuestionRef {
  return {
    id: question.id,
    skillId,
    difficulty: question.difficulty,
    expectedSeconds: question.expectedSeconds,
  }
}

export function parseNumericResponse(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s/g, '').replace(/,/g, '')
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

export function isCorrect(question: Question, response: string): boolean {
  if (question.type === 'choice') {
    if (!/^\d+$/.test(response)) return false
    return Number(response) === question.answer
  }
  const value = parseNumericResponse(response)
  if (value == null) return false
  const tolerance = question.tolerance ?? 0
  return Math.abs(value - question.answer) <= tolerance
}
