import type { FormEvent } from 'react'
import { LEVEL_NAME, type Difficulty, type Fit } from '../model.ts'
import type { Question } from '../content/types.ts'
import { fitLabel } from '../engine/copy.ts'

type QuestionCardProps = {
  question: Question
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  disabled?: boolean
  level?: Difficulty
  fit?: Fit
  progress?: string
}

export function QuestionCard({ question, value, onChange, onSubmit, disabled, level, fit, progress }: QuestionCardProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!disabled && canSubmit(question, value)) onSubmit()
  }

  return (
    <form className="question-card" onSubmit={handleSubmit}>
      <div className="question-meta">
        {progress ? <p>{progress}</p> : <p>Question</p>}
        {level ? (
          <p className={fit ? `fit fit-${fit}` : 'fit'}>
            Level {level} · {LEVEL_NAME[level]}
            {fit ? ` · ${fitLabel(fit)}` : ''}
          </p>
        ) : null}
      </div>
      <h2 id="question-prompt">{question.prompt}</h2>
      {question.type === 'choice' ? (
        <fieldset className="choices" aria-labelledby="question-prompt">
          {question.choices.map((choice, index) => {
            const selected = value === String(index)
            return (
              <button
                key={choice}
                type="button"
                className={selected ? 'choice selected' : 'choice'}
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => onChange(String(index))}
              >
                <span className="choice-key">{String.fromCharCode(65 + index)}</span>
                <span>{choice}</span>
              </button>
            )
          })}
        </fieldset>
      ) : (
        <label className="numeric-label">
          Your answer
          <input
            inputMode="decimal"
            autoComplete="off"
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
      )}
      <button className="btn btn-primary" type="submit" disabled={disabled || !canSubmit(question, value)}>
        Check answer
      </button>
    </form>
  )
}

function canSubmit(question: Question, value: string): boolean {
  if (question.type === 'choice') return value !== ''
  return value.trim().length > 0
}
