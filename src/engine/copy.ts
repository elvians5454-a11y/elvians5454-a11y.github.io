import { LEVEL_NAME, type Difficulty } from '../model.ts'

export function nextStepCopy(current: Difficulty, next: Difficulty | null): string {
  if (next == null) return 'That was the last one in this round.'
  if (next > current) return `Nice. The next one steps up to a ${LEVEL_NAME[next]} question.`
  if (next < current) return `The next one eases off to a ${LEVEL_NAME[next]} question.`
  return `The next one stays at a ${LEVEL_NAME[next]} question, near your sweet spot.`
}

export function masteryWord(pLearn: number): string {
  if (pLearn >= 0.85) return 'Strong'
  if (pLearn >= 0.65) return 'Growing'
  if (pLearn >= 0.4) return 'Warming up'
  return 'Just starting'
}

export function fitLabel(fit: 'gentler' | 'just-right' | 'stretch'): string {
  if (fit === 'gentler') return 'Gentler'
  if (fit === 'stretch') return 'A stretch'
  return 'Just right'
}

export function streakLabel(days: number): string {
  if (days <= 0) return 'No streak yet'
  if (days === 1) return '1 day streak'
  return `${days} day streak`
}

export function greeting(now: number): string {
  const hour = new Date(now).getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}
