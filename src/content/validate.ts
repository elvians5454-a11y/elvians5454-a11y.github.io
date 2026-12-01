import type { Question, SkillContent, Subject } from './types.ts'

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function push(errors: string[], ok: boolean, message: string) {
  if (!ok) errors.push(message)
}

function validateQuestion(question: unknown, skillId: string, errors: string[]) {
  if (!isRecord(question)) {
    errors.push(`${skillId}: a question is not an object`)
    return
  }
  const id = typeof question.id === 'string' ? question.id : `${skillId}:question`
  push(errors, typeof question.id === 'string' && ID.test(question.id), `${id}: id must be kebab-case`)
  push(errors, question.type === 'choice' || question.type === 'numeric', `${id}: type must be choice or numeric`)
  push(errors, typeof question.prompt === 'string' && question.prompt.trim().length > 0, `${id}: prompt is empty`)
  push(
    errors,
    typeof question.explanation === 'string' && question.explanation.trim().length > 0,
    `${id}: explanation is empty`,
  )
  push(
    errors,
    question.difficulty === 1 ||
      question.difficulty === 2 ||
      question.difficulty === 3 ||
      question.difficulty === 4 ||
      question.difficulty === 5,
    `${id}: difficulty must be 1 to 5`,
  )
  push(
    errors,
    typeof question.expectedSeconds === 'number' && question.expectedSeconds >= 4 && question.expectedSeconds <= 90,
    `${id}: expectedSeconds must be between 4 and 90`,
  )
  if (question.type === 'choice') {
    push(errors, Array.isArray(question.choices) && question.choices.length >= 2, `${id}: needs at least two choices`)
    if (Array.isArray(question.choices)) {
      push(
        errors,
        question.choices.every((choice) => typeof choice === 'string' && choice.trim().length > 0),
        `${id}: choices must be non-empty text`,
      )
      push(errors, new Set(question.choices).size === question.choices.length, `${id}: choices must be unique`)
      push(
        errors,
        Number.isInteger(question.answer) &&
          typeof question.answer === 'number' &&
          question.answer >= 0 &&
          question.answer < question.choices.length,
        `${id}: answer index is outside the choices`,
      )
    }
  }
  if (question.type === 'numeric') {
    push(errors, typeof question.answer === 'number' && Number.isFinite(question.answer), `${id}: numeric answer is missing`)
    if (question.tolerance != null) {
      push(
        errors,
        typeof question.tolerance === 'number' && question.tolerance >= 0,
        `${id}: tolerance must be zero or more`,
      )
    }
  }
}

function validateSkill(skill: unknown, errors: string[]) {
  if (!isRecord(skill)) {
    errors.push('A skill is not an object')
    return
  }
  const id = typeof skill.id === 'string' ? skill.id : 'skill'
  push(errors, typeof skill.id === 'string' && ID.test(skill.id), `${id}: skill id must be kebab-case`)
  push(errors, typeof skill.title === 'string' && skill.title.trim().length > 0, `${id}: title is empty`)
  push(errors, typeof skill.summary === 'string' && skill.summary.trim().length > 0, `${id}: summary is empty`)
  const lesson = skill.lesson
  if (!isRecord(lesson)) {
    errors.push(`${id}: lesson is missing`)
  } else {
    push(errors, typeof lesson.title === 'string' && lesson.title.trim().length > 0, `${id}: lesson title is empty`)
    push(
      errors,
      Array.isArray(lesson.ideas) &&
        lesson.ideas.length >= 2 &&
        lesson.ideas.every((idea) => typeof idea === 'string' && idea.trim().length > 0),
      `${id}: lesson needs at least two ideas`,
    )
    const example = lesson.example
    push(
      errors,
      isRecord(example) &&
        typeof example.prompt === 'string' &&
        example.prompt.trim().length > 0 &&
        typeof example.walkthrough === 'string' &&
        example.walkthrough.trim().length > 0,
      `${id}: lesson example is incomplete`,
    )
  }
  push(errors, Array.isArray(skill.questions) && skill.questions.length >= 4, `${id}: needs at least 4 questions`)
  if (Array.isArray(skill.questions)) {
    for (const question of skill.questions) validateQuestion(question, id, errors)
  }
}

export function validateSubject(data: unknown): string[] {
  const errors: string[] = []
  if (!isRecord(data)) return ['Subject file is not an object']
  push(errors, typeof data.id === 'string' && ID.test(data.id), 'Subject id must be kebab-case')
  push(errors, typeof data.title === 'string' && data.title.trim().length > 0, 'Subject title is empty')
  push(errors, typeof data.tagline === 'string' && data.tagline.trim().length > 0, 'Subject tagline is empty')
  push(errors, typeof data.blurb === 'string' && data.blurb.trim().length > 0, 'Subject blurb is empty')
  push(errors, typeof data.hue === 'string' && data.hue.trim().length > 0, 'Subject hue is empty')
  push(errors, typeof data.order === 'number', 'Subject order must be a number')
  push(errors, Array.isArray(data.skills) && data.skills.length > 0, 'Subject needs at least one skill')
  if (Array.isArray(data.skills)) {
    for (const skill of data.skills) validateSkill(skill, errors)
    const ids = data.skills.map((skill) => (isRecord(skill) && typeof skill.id === 'string' ? skill.id : ''))
    push(errors, new Set(ids).size === ids.length, 'Skill ids must be unique inside the subject')
  }
  return errors
}

export function validateCatalog(subjects: Subject[]): string[] {
  const errors: string[] = []
  const subjectIds = subjects.map((subject) => subject.id)
  if (new Set(subjectIds).size !== subjectIds.length) errors.push('Subject ids must be unique')
  const skillIds = subjects.flatMap((subject) => subject.skills.map((skill) => skill.id))
  if (new Set(skillIds).size !== skillIds.length) errors.push('Skill ids must be unique across subjects')
  const questionIds = subjects.flatMap((subject) =>
    subject.skills.flatMap((skill) => skill.questions.map((question) => question.id)),
  )
  if (new Set(questionIds).size !== questionIds.length) errors.push('Question ids must be unique across subjects')
  for (const subject of subjects) {
    for (const skill of subject.skills) {
      for (const question of skill.questions) {
        if (!question.id.startsWith(`${skill.id}-`)) {
          errors.push(`${question.id} should start with the skill id "${skill.id}-"`)
        }
      }
    }
  }
  return errors
}

export function asQuestions(skill: SkillContent): Question[] {
  return skill.questions
}
