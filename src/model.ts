export type Difficulty = 1 | 2 | 3 | 4 | 5

export type Fit = 'gentler' | 'just-right' | 'stretch'

export type QuestionRef = {
  id: string
  skillId: string
  difficulty: Difficulty
  expectedSeconds: number
}

export type SkillModel = {
  skillId: string
  /** Probability the learner has mastered the skill, from Bayesian Knowledge Tracing. */
  pLearn: number
  /** Elo-style ability. Higher means the learner can handle harder questions. */
  ability: number
  attempts: number
  correct: number
  streak: number
  lastSeen: number | null
}

export type ReviewCard = {
  questionId: string
  skillId: string
  /** SM-2 easiness factor. */
  ef: number
  intervalDays: number
  repetitions: number
  dueAt: number
  lastQuality: number | null
}

export type AttemptSource = 'placement' | 'practice'

export type Attempt = {
  id: string
  questionId: string
  skillId: string
  subjectId: string
  correct: boolean
  responseTimeMs: number
  expected: number
  difficulty: Difficulty
  abilityAfter: number
  pLearnAfter: number
  at: number
  source: AttemptSource
}

export type RoundFeedback = {
  correct: boolean
  expected: number
  pLearnBefore: number
  pLearnAfter: number
  responseTimeMs: number
}

/** An unfinished or just-finished practice round, so it can resume after a refresh or a closed tab. */
export type OpenRound = {
  subjectId: string
  skillId: string
  questionId: string
  /** The question that comes after this one. Absent on older saves. */
  nextQuestionId?: string | null
  seenIds: string[]
  completed: number
  correctCount: number
  openingMastery: number
  status: 'asking' | 'feedback' | 'finished'
  feedback?: RoundFeedback
}

export type Profile = {
  name: string
  goalSubjectId: string
  createdAt: number
  streak: number
  /** Local calendar day, YYYY-MM-DD, of the latest answered question. */
  lastActiveDay: string | null
}

export type Snapshot = {
  version: 1
  profile: Profile
  skills: Record<string, SkillModel>
  /** Per-question Elo difficulty. Missing keys fall back to the authored level. */
  ratings: Record<string, number>
  cards: Record<string, ReviewCard>
  attempts: Attempt[]
  updatedAt: number
  /** Absent on saves from before rounds could resume. */
  openRound?: OpenRound | null
  tutorProfile?: TutorProfile | null
  tutorMessages?: TutorMessage[]
  /** Extra lessons written by the tutor. Validated before they are saved. */
  customSubjects?: unknown[]
  memory?: MemoryItem[]
  todos?: AgentTodo[]
  notes?: AgentNote[]
}

export type MemoryKind = 'name' | 'interest' | 'goal' | 'style' | 'fact'

export type MemoryItem = {
  id: string
  kind: MemoryKind
  text: string
}

export type AgentTodo = {
  id: string
  text: string
  done: boolean
}

export type AgentNote = {
  id: string
  text: string
  at: number
}

export type TutorLevel = 'starting' | 'growing' | 'steady' | 'strong'

export type TutorProfile = {
  version: 1
  level: TutorLevel
  strengths: string[]
  weakSkills: string[]
  misconceptions: string[]
  preferences: string[]
  recentSessions: { at: number; summary: string }[]
  updatedAt: number
}

export type TutorMessage = {
  role: 'learner' | 'tutor'
  text: string
  at: number
}

export const TARGET_MIN = 0.7
export const TARGET_MAX = 0.85
export const PRACTICE_SIZE = 5
export const PLACEMENT_SIZE = 6
export const ATTEMPT_LIMIT = 400

export const BKT = {
  prior: 0.2,
  learn: 0.12,
  guess: 0.22,
  slip: 0.08,
} as const

export const ELO = {
  initialAbility: 1000,
  kAbility: 80,
  kQuestion: 22,
  minDifficulty: 520,
  maxDifficulty: 1700,
} as const

export const LEVEL_ELO: Record<Difficulty, number> = {
  1: 760,
  2: 900,
  3: 1040,
  4: 1180,
  5: 1320,
}

export const LEVEL_NAME: Record<Difficulty, string> = {
  1: 'warm-up',
  2: 'practice',
  3: 'solid',
  4: 'strong',
  5: 'challenge',
}

export function difficultyElo(difficulty: Difficulty): number {
  return LEVEL_ELO[difficulty]
}

export function initialSkill(skillId: string): SkillModel {
  return {
    skillId,
    pLearn: BKT.prior,
    ability: ELO.initialAbility,
    attempts: 0,
    correct: 0,
    streak: 0,
    lastSeen: null,
  }
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min
  return Math.min(max, Math.max(min, value))
}
