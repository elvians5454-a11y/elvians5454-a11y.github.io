import type { Difficulty } from '../model.ts'

export type ChoiceQuestion = {
  id: string
  type: 'choice'
  prompt: string
  choices: string[]
  answer: number
  difficulty: Difficulty
  expectedSeconds: number
  explanation: string
}

export type NumericQuestion = {
  id: string
  type: 'numeric'
  prompt: string
  answer: number
  tolerance?: number
  difficulty: Difficulty
  expectedSeconds: number
  explanation: string
}

export type Question = ChoiceQuestion | NumericQuestion

export type SkillContent = {
  id: string
  title: string
  summary: string
  lesson: {
    title: string
    ideas: string[]
    example: {
      prompt: string
      walkthrough: string
    }
  }
  questions: Question[]
}

export type Subject = {
  id: string
  title: string
  tagline: string
  blurb: string
  hue: string
  order: number
  skills: SkillContent[]
}
