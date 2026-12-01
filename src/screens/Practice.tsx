import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { catalog, findSkill } from '../content/catalog.ts'
import { isCorrect, toRef } from '../content/response.ts'
import type { Question } from '../content/types.ts'
import { nextStepCopy } from '../engine/copy.ts'
import { applyOutcome, type GradeResult } from '../engine/progress.ts'
import { selectQuestion, type Selection } from '../engine/select.ts'
import { initialSkill, PRACTICE_SIZE, type Snapshot } from '../model.ts'
import { useLearner } from '../state/context.ts'
import { QuestionCard } from '../ui/QuestionCard.tsx'
import { usePageTitle } from '../ui/usePageTitle.ts'

type LogItem = { correct: boolean }

export function Practice() {
  const { subjectId = '', skillId = '' } = useParams()
  const { snapshot, saveSnapshot } = useLearner()
  const found = findSkill(catalog(), subjectId, skillId)
  usePageTitle(found ? `Practice ${found.skill.title} · Nimbo` : 'Practice · Nimbo')
  if (!found || !snapshot) {
    return (
      <section className="clay panel">
        <h1>That practice isn’t available.</h1>
        <Link className="btn btn-primary" to="/">
          Back to dashboard
        </Link>
      </section>
    )
  }
  return (
    <PracticeSession
      key={found.skill.id}
      initial={snapshot}
      subjectId={found.subject.id}
      subjectTitle={found.subject.title}
      skillId={found.skill.id}
      skillTitle={found.skill.title}
      hue={found.subject.hue}
      questions={found.skill.questions}
      saveSnapshot={saveSnapshot}
    />
  )
}

function PracticeSession({
  initial,
  subjectId,
  subjectTitle,
  skillId,
  skillTitle,
  hue,
  questions,
  saveSnapshot,
}: {
  initial: Snapshot
  subjectId: string
  subjectTitle: string
  skillId: string
  skillTitle: string
  hue: string
  questions: Question[]
  saveSnapshot: (snapshot: Snapshot) => Promise<void>
}) {
  const refs = questions.map((item) => toRef(item, skillId))
  const [opening] = useState(() => initial.skills[skillId]?.pLearn ?? initialSkill(skillId).pLearn)
  const [session, setSession] = useState(initial)
  const [current, setCurrent] = useState<Selection | null>(() =>
    selectQuestion({
      questions: refs,
      ability: initial.skills[skillId]?.ability ?? initialSkill(skillId).ability,
      ratings: initial.ratings,
      cards: initial.cards,
      now: Date.now(),
    }),
  )
  const [upcoming, setUpcoming] = useState<Selection | null>(null)
  const [phase, setPhase] = useState<'ask' | 'feedback' | 'done'>(current ? 'ask' : 'done')
  const [completed, setCompleted] = useState(0)
  const [seen, setSeen] = useState<string[]>([])
  const [value, setValue] = useState('')
  const [last, setLast] = useState<{ correct: boolean; result: GradeResult; ms: number; question: Question } | null>(null)
  const [log, setLog] = useState<LogItem[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)
  const started = useRef(0)

  useLayoutEffect(() => {
    if (phase === 'ask') started.current = performance.now()
  }, [phase, current?.question.id])

  const question = current ? questions.find((item) => item.id === current.question.id) : undefined
  const ability = session.skills[skillId]?.ability ?? initialSkill(skillId).ability

  async function submit() {
    if (!current || !question || phase !== 'ask') return
    const correct = isCorrect(question, value)
    const ms = Math.max(300, Math.round(performance.now() - started.current))
    const graded = applyOutcome(session, {
      question: current.question,
      subjectId,
      correct,
      responseTimeMs: ms,
      now: Date.now(),
      source: 'practice',
    })
    const nextSeen = [...seen, current.question.id]
    const nextCount = completed + 1
    const nextPick =
      nextCount >= PRACTICE_SIZE
        ? null
        : selectQuestion({
            questions: refs,
            ability: graded.snapshot.skills[skillId]?.ability ?? ability,
            ratings: graded.snapshot.ratings,
            cards: graded.snapshot.cards,
            now: Date.now(),
            avoidIds: nextSeen,
          })
    setSession(graded.snapshot)
    setSeen(nextSeen)
    setCompleted(nextCount)
    setUpcoming(nextPick)
    setLast({ correct, result: graded.result, ms, question })
    setLog((items) => [...items, { correct }])
    setPhase('feedback')
    try {
      await saveSnapshot(graded.snapshot)
      setSaveError(null)
    } catch (reason: unknown) {
      setSaveError(reason instanceof Error ? reason.message : 'Could not save this answer')
    }
  }

  function goNext() {
    if (!upcoming || completed >= PRACTICE_SIZE) {
      setPhase('done')
      return
    }
    setCurrent(upcoming)
    setUpcoming(null)
    setValue('')
    setPhase('ask')
    started.current = performance.now()
  }

  if (!question || phase === 'done') {
    const mastery = session.skills[skillId]?.pLearn ?? opening
    const hits = log.filter((item) => item.correct).length
    return (
      <section className="clay panel">
        <p className="eyebrow">{subjectTitle}</p>
        <h1>{log.length === 0 ? 'No questions in this skill yet.' : 'Practice complete'}</h1>
        {log.length > 0 ? (
          <>
            <p className="lede">
              {hits} of {log.length} correct. Mastery on {skillTitle} moved from {Math.round(opening * 100)}% to{' '}
              {Math.round(mastery * 100)}%.
            </p>
            <div className="mastery-shift" style={{ ['--accent' as string]: hue }}>
              <span>{Math.round(opening * 100)}%</span>
              <span aria-hidden="true">→</span>
              <span>{Math.round(mastery * 100)}%</span>
            </div>
          </>
        ) : null}
        <div className="row-actions">
          <Link className="btn btn-ghost" to={`/lesson/${subjectId}/${skillId}`}>
            Back to the lesson
          </Link>
          <Link className="btn btn-primary" to="/">
            Dashboard
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="practice">
      <p className="crumb">
        <Link to={`/lesson/${subjectId}/${skillId}`}>{skillTitle}</Link>
      </p>
      <div className="pips" aria-hidden="true">
        {Array.from({ length: PRACTICE_SIZE }, (_, index) => (
          <span key={index} className={index < completed ? 'pip done' : index === completed && phase === 'ask' ? 'pip now' : 'pip'} />
        ))}
      </div>
      <div className="footing" style={{ ['--accent' as string]: hue }}>
        <span>Footing</span>
        <div className="footing-track">
          <div style={{ width: footingWidth(ability) }} />
        </div>
      </div>
      <div className="clay panel">
        {phase === 'ask' ? (
          <QuestionCard
            question={question}
            value={value}
            onChange={setValue}
            onSubmit={() => void submit()}
            progress={`Question ${completed + 1} of ${PRACTICE_SIZE}`}
            level={current?.question.difficulty}
            fit={current?.fit}
          />
        ) : last ? (
          <div className={last.correct ? 'feedback ok' : 'feedback miss'} role="status">
            <h2>{last.correct ? 'Yes — that’s it.' : 'Not quite.'}</h2>
            <p>{last.question.explanation}</p>
            <ul className="adapt-stats">
              <li>Nimbo expected about {Math.round(last.result.expected * 100)}% chance of a correct answer.</li>
              <li>You took {(last.ms / 1000).toFixed(1)}s.</li>
              <li>
                Mastery {Math.round(last.result.pLearnBefore * 100)}% → {Math.round(last.result.pLearnAfter * 100)}%.
              </li>
            </ul>
            <p className="adapt-line">
              {nextStepCopy(last.question.difficulty, completed >= PRACTICE_SIZE ? null : (upcoming?.question.difficulty ?? null))}
            </p>
            {saveError ? <p className="form-error">{saveError}</p> : null}
            <button className="btn btn-primary" type="button" onClick={goNext}>
              {completed >= PRACTICE_SIZE || !upcoming ? 'See results' : 'Next question'}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  )
}

function footingWidth(ability: number): string {
  const span = (ability - 760) / (1400 - 760)
  const percent = Math.min(100, Math.max(8, Math.round(span * 100)))
  return `${percent}%`
}
