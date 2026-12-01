import type { OpenRound, QuestionRef, ReviewCard } from '../model.ts'
import { expectedSuccess } from './elo.ts'
import { fitFor, questionRating, selectQuestion, type Selection } from './select.ts'

export type RoundStart = {
  selection: Selection | null
  next: Selection | null
  completed: number
  seenIds: string[]
  correctCount: number
  openingMastery: number
  status: 'asking' | 'feedback' | 'finished'
  feedback: OpenRound['feedback'] | null
}

/**
 * Continue an open round on this skill, or pick a first question.
 * A finished round stays finished until the learner explicitly starts again.
 */
export function startRound(input: {
  round: OpenRound | null | undefined
  subjectId: string
  skillId: string
  questions: QuestionRef[]
  ability: number
  pLearn: number
  ratings: Record<string, number>
  cards: Record<string, ReviewCard>
  now: number
  fresh: boolean
}): RoundStart {
  const round = input.round
  const sameSkill = round != null && round.skillId === input.skillId && round.subjectId === input.subjectId
  if (sameSkill && round.status === 'finished' && !input.fresh) {
    return {
      selection: null,
      next: null,
      completed: round.completed,
      seenIds: round.seenIds,
      correctCount: round.correctCount,
      openingMastery: round.openingMastery,
      status: 'finished',
      feedback: null,
    }
  }

  if (sameSkill && round.status === 'feedback' && round.feedback && !input.fresh) {
    const question = input.questions.find((item) => item.id === round.questionId)
    const nextQuestion = round.nextQuestionId
      ? input.questions.find((item) => item.id === round.nextQuestionId)
      : undefined
    if (question) {
      return {
        selection: asSelection(question, input.ability, input.ratings),
        next: nextQuestion ? asSelection(nextQuestion, input.ability, input.ratings) : null,
        completed: round.completed,
        seenIds: round.seenIds,
        correctCount: round.correctCount,
        openingMastery: round.openingMastery,
        status: 'feedback',
        feedback: round.feedback,
      }
    }
  }

  if (sameSkill && round.status === 'asking' && !input.fresh) {
    const question = input.questions.find((item) => item.id === round.questionId)
    if (question && !round.seenIds.includes(question.id)) {
      return {
        selection: asSelection(question, input.ability, input.ratings),
        next: null,
        completed: round.completed,
        seenIds: round.seenIds,
        correctCount: round.correctCount,
        openingMastery: round.openingMastery,
        status: 'asking',
        feedback: null,
      }
    }
  }

  const selection = selectQuestion({
    questions: input.questions,
    ability: input.ability,
    ratings: input.ratings,
    cards: input.cards,
    now: input.now,
    avoidIds: sameSkill ? round.seenIds : [],
  })
  return {
    selection,
    next: null,
    completed: sameSkill && round.status === 'asking' ? round.completed : 0,
    seenIds: sameSkill && round.status === 'asking' ? round.seenIds : [],
    correctCount: sameSkill && round.status === 'asking' ? round.correctCount : 0,
    openingMastery: sameSkill && round.status === 'asking' ? round.openingMastery : input.pLearn,
    status: 'asking',
    feedback: null,
  }
}

function asSelection(question: QuestionRef, ability: number, ratings: Record<string, number>): Selection {
  const rating = questionRating(question, ratings)
  const expected = expectedSuccess(ability, rating)
  return { question, expected, fit: fitFor(expected), reason: 'practice', rating }
}

export function askingRound(input: {
  subjectId: string
  skillId: string
  questionId: string
  seenIds: string[]
  completed: number
  correctCount: number
  openingMastery: number
}): OpenRound {
  return { ...input, nextQuestionId: null, status: 'asking' }
}

export function finishedRound(input: {
  subjectId: string
  skillId: string
  questionId: string
  seenIds: string[]
  completed: number
  correctCount: number
  openingMastery: number
}): OpenRound {
  return { ...input, nextQuestionId: null, status: 'finished' }
}
