import { useRef, useState } from 'react'
import { catalog, subjectRefs } from '../content/catalog.ts'
import { isCorrect } from '../content/response.ts'
import type { Question, Subject } from '../content/types.ts'
import { masteryWord } from '../engine/copy.ts'
import { pickPlacement } from '../engine/placement.ts'
import { placementSnapshot } from '../engine/progress.ts'
import { initialSkill, PLACEMENT_SIZE, type QuestionRef, type Snapshot } from '../model.ts'
import { useLearner } from '../state/context.ts'
import { Logo } from '../ui/Logo.tsx'
import { MasteryRing } from '../ui/MasteryRing.tsx'
import { QuestionCard } from '../ui/QuestionCard.tsx'
import { usePageTitle } from '../ui/usePageTitle.ts'

type Step = 'name' | 'goal' | 'quiz' | 'ready'
type Outcome = { correct: boolean; responseTimeMs: number }

export function Onboarding() {
  const subjects = catalog()
  const { saveSnapshot } = useLearner()
  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [goalId, setGoalId] = useState(subjects[0]?.id ?? '')
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  const [phase, setPhase] = useState<'ask' | 'feedback'>('ask')
  const [value, setValue] = useState('')
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [preview, setPreview] = useState<Snapshot | null>(null)
  const started = useRef(0)

  const goal = subjects.find((subject) => subject.id === goalId) ?? subjects[0]
  const placement = goal ? pickPlacement(subjectRefs(goal), PLACEMENT_SIZE) : []
  const currentRef = placement[index]
  const current = currentRef ? questionFor(goal, currentRef) : undefined

  usePageTitle(step === 'name' ? 'Welcome · Nimbo' : 'Get started · Nimbo')

  function beginQuiz() {
    setOutcomes([])
    setIndex(0)
    setPreview(null)
    setPhase('ask')
    setValue('')
    setLastCorrect(null)
    started.current = performance.now()
    setStep('quiz')
  }

  function check() {
    if (!current) return
    const correct = isCorrect(current, value)
    const responseTimeMs = Math.max(300, Math.round(performance.now() - started.current))
    setLastCorrect(correct)
    setOutcomes((existing) => [...existing, { correct, responseTimeMs }])
    setPhase('feedback')
  }

  function continueQuiz() {
    if (!goal) return
    if (index + 1 >= placement.length) {
      setPreview(
        placementSnapshot({
          name: name.trim(),
          goalSubjectId: goal.id,
          subjectId: goal.id,
          questions: placement,
          outcomes,
          now: Date.now(),
        }),
      )
      setStep('ready')
      return
    }
    setIndex(index + 1)
    setValue('')
    setPhase('ask')
    setLastCorrect(null)
    started.current = performance.now()
  }

  async function enter() {
    if (!preview) return
    setSaving(true)
    setSaveError(null)
    try {
      await saveSnapshot(preview)
    } catch (reason: unknown) {
      setSaveError(reason instanceof Error ? reason.message : 'Could not save on this device')
      setSaving(false)
    }
  }

  return (
    <section className="onboarding">
      <div className="hero-mark">
        <Logo size={84} />
      </div>
      {step === 'name' ? (
        <div className="clay panel">
          <p className="eyebrow">Welcome</p>
          <h1>Hi. I’m Nimbo.</h1>
          <p className="lede">I’ll learn how you learn, then pick questions you can usually get right.</p>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault()
              if (name.trim()) setStep('goal')
            }}
          >
            <label>
              What should I call you?
              <input
                value={name}
                maxLength={40}
                autoComplete="nickname"
                placeholder="Your name"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button className="btn btn-primary" type="submit" disabled={name.trim().length === 0}>
              Continue
            </button>
          </form>
        </div>
      ) : null}

      {step === 'goal' && goal ? (
        <div className="clay panel">
          <p className="eyebrow">Your goal</p>
          <h1>What do you want to grow first, {name.trim()}?</h1>
          <p className="lede">You can practise the others later. Nimbo will stay with this one until it feels steady.</p>
          <div className="subject-pick">
            {subjects.map((subject) => (
              <button
                key={subject.id}
                type="button"
                className={subject.id === goal.id ? 'subject-card selected' : 'subject-card'}
                style={{ ['--accent' as string]: subject.hue }}
                aria-pressed={subject.id === goal.id}
                onClick={() => setGoalId(subject.id)}
              >
                <span className="subject-kicker">{subject.tagline}</span>
                <strong>{subject.title}</strong>
                <span>{subject.blurb}</span>
              </button>
            ))}
          </div>
          <div className="row-actions">
            <button className="btn btn-ghost" type="button" onClick={() => setStep('name')}>
              Back
            </button>
            <button className="btn btn-primary" type="button" onClick={beginQuiz}>
              Start a short placement
            </button>
          </div>
        </div>
      ) : null}

      {step === 'quiz' && goal && current && currentRef ? (
        <div className="clay panel">
          <p className="eyebrow">{goal.title}</p>
          <h1>A short placement</h1>
          {phase === 'ask' ? (
            <QuestionCard
              question={current}
              value={value}
              onChange={setValue}
              onSubmit={check}
              progress={`Question ${index + 1} of ${placement.length}`}
              level={currentRef.difficulty}
            />
          ) : (
            <Feedback
              question={current}
              correct={lastCorrect === true}
              onNext={continueQuiz}
              last={index + 1 >= placement.length}
            />
          )}
        </div>
      ) : null}

      {step === 'ready' && goal && preview ? (
        <Ready name={name.trim()} subject={goal} snapshot={preview} saving={saving} error={saveError} onEnter={() => void enter()} />
      ) : null}
    </section>
  )
}

function questionFor(subject: Subject | undefined, ref: QuestionRef): Question | undefined {
  for (const skill of subject?.skills ?? []) {
    const found = skill.questions.find((question) => question.id === ref.id)
    if (found) return found
  }
  return undefined
}

function Feedback({
  question,
  correct,
  onNext,
  last,
}: {
  question: Question
  correct: boolean
  onNext: () => void
  last: boolean
}) {
  return (
    <div className={correct ? 'feedback ok' : 'feedback miss'} role="status">
      <h2>{correct ? 'Yes — that’s it.' : 'Not quite.'}</h2>
      <p>{question.explanation}</p>
      <button className="btn btn-primary" type="button" onClick={onNext}>
        {last ? 'See where you start' : 'Next question'}
      </button>
    </div>
  )
}

function Ready({
  name,
  subject,
  snapshot,
  saving,
  error,
  onEnter,
}: {
  name: string
  subject: Subject
  snapshot: Snapshot
  saving: boolean
  error: string | null
  onEnter: () => void
}) {
  return (
    <div className="clay panel">
      <p className="eyebrow">You’re in</p>
      <h1>{name}, here’s your starting point.</h1>
      <p className="lede">
        Mastery is an estimate. It will move as you answer, and reviews will come back on their own schedule.
      </p>
      <ul className="start-list">
        {subject.skills.map((skill) => {
          const model = snapshot.skills[skill.id] ?? initialSkill(skill.id)
          return (
            <li key={skill.id}>
              <MasteryRing value={model.pLearn} color={subject.hue} />
              <div>
                <strong>{skill.title}</strong>
                <span>
                  {masteryWord(model.pLearn)} · {Math.round(model.pLearn * 100)}%
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      {error ? <p className="form-error">{error}</p> : null}
      <button className="btn btn-primary" type="button" onClick={onEnter} disabled={saving}>
        {saving ? 'Saving…' : 'See my dashboard'}
      </button>
    </div>
  )
}
