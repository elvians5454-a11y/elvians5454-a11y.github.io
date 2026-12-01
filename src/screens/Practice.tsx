import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { findSkill, withCustom } from '../content/catalog.ts'
import { isCorrect, toRef } from '../content/response.ts'
import type { Question } from '../content/types.ts'
import { nextStepCopy } from '../engine/copy.ts'
import { applyOutcome } from '../engine/progress.ts'
import { askingRound, finishedRound, startRound, type RoundStart } from '../engine/round.ts'
import { selectQuestion, type Selection } from '../engine/select.ts'
import { initialSkill, PRACTICE_SIZE, type OpenRound, type Snapshot } from '../model.ts'
import { useLearner } from '../state/context.ts'
import { QuestionCard } from '../ui/QuestionCard.tsx'
import { usePageTitle } from '../ui/usePageTitle.ts'

type LogItem = { correct: boolean }

type Checked = {
  correct: boolean
  ms: number
  question: Question
  expected: number
  pLearnBefore: number
  pLearnAfter: number
}

export function Practice() {
  const { subjectId = '', skillId = '' } = useParams()
  const { snapshot, saveSnapshot } = useLearner()
  const found = findSkill(withCustom(snapshot?.customSubjects), subjectId, skillId)
  const [generation, setGeneration] = useState(0)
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
      key={`${found.skill.id}-${generation}`}
      initial={snapshot}
      subjectId={found.subject.id}
      subjectTitle={found.subject.title}
      skillId={found.skill.id}
      skillTitle={found.skill.title}
      hue={found.subject.hue}
      questions={found.skill.questions}
      saveSnapshot={saveSnapshot}
      onAgain={() => {
        void saveSnapshot({ ...snapshot, openRound: null, updatedAt: Date.now() }).then(() => {
          setGeneration((value) => value + 1)
        })
      }}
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
  onAgain,
}: {
  initial: Snapshot
  subjectId: string
  subjectTitle: string
  skillId: string
  skillTitle: string
  hue: string
  questions: Question[]
  saveSnapshot: (snapshot: Snapshot) => Promise<void>
  onAgain: () => void
}) {
  const refs = questions.map((item) => toRef(item, skillId))
  const [boot] = useState(() =>
    startRound({
      round: initial.openRound,
      subjectId,
      skillId,
      questions: refs,
      ability: initial.skills[skillId]?.ability ?? initialSkill(skillId).ability,
      pLearn: initial.skills[skillId]?.pLearn ?? initialSkill(skillId).pLearn,
      ratings: initial.ratings,
      cards: initial.cards,
      now: Date.now(),
      fresh: false,
    }),
  )
  const [opening] = useState(boot.openingMastery)
  const [session, setSession] = useState(initial)
  const [current, setCurrent] = useState<Selection | null>(boot.selection)
  const [upcoming, setUpcoming] = useState<Selection | null>(boot.next)
  const [phase, setPhase] = useState<'ask' | 'feedback' | 'done'>(
    boot.status === 'finished' || !boot.selection ? 'done' : boot.status === 'feedback' ? 'feedback' : 'ask',
  )
  const [completed, setCompleted] = useState(boot.completed)
  const [seen, setSeen] = useState<string[]>(boot.seenIds)
  const [correctCount, setCorrectCount] = useState(boot.correctCount)
  const [value, setValue] = useState('')
  const [last, setLast] = useState<Checked | null>(() => checkedFrom(boot, questions))
  const [log, setLog] = useState<LogItem[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)
  const started = useRef(0)
  const moved = useRef(false)
  const firstSnapshot = useRef(initial)

  useEffect(() => {
    if (boot.status !== 'asking' || !boot.selection || moved.current) return
    const base = firstSnapshot.current
    const existing = base.openRound
    if (
      existing?.status === 'asking' &&
      existing.skillId === skillId &&
      existing.questionId === boot.selection.question.id &&
      existing.completed === boot.completed
    ) {
      return
    }
    const round = roundFrom(boot, subjectId, skillId)
    if (!round || moved.current) return
    const next = { ...base, openRound: round, updatedAt: Date.now() }
    setSession((current) => (moved.current ? current : next))
    void saveSnapshot(next)
  }, [boot, saveSnapshot, skillId, subjectId])

  useLayoutEffect(() => {
    if (phase === 'ask') started.current = performance.now()
  }, [phase, current?.question.id])

  const question = current ? questions.find((item) => item.id === current.question.id) : undefined
  const ability = session.skills[skillId]?.ability ?? initialSkill(skillId).ability

  async function submit() {
    if (!current || !question || phase !== 'ask') return
    moved.current = true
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
    const nextCorrect = correctCount + (correct ? 1 : 0)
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
    const openRound: OpenRound = {
      subjectId,
      skillId,
      questionId: current.question.id,
      nextQuestionId: nextPick?.question.id ?? null,
      seenIds: nextSeen,
      completed: nextCount,
      correctCount: nextCorrect,
      openingMastery: opening,
      status: 'feedback',
      feedback: {
        correct,
        expected: graded.result.expected,
        pLearnBefore: graded.result.pLearnBefore,
        pLearnAfter: graded.result.pLearnAfter,
        responseTimeMs: ms,
      },
    }
    const saved = { ...graded.snapshot, openRound }
    setSession(saved)
    setSeen(nextSeen)
    setCompleted(nextCount)
    setCorrectCount(nextCorrect)
    setUpcoming(nextPick)
    setLast({
      correct,
      ms,
      question,
      expected: graded.result.expected,
      pLearnBefore: graded.result.pLearnBefore,
      pLearnAfter: graded.result.pLearnAfter,
    })
    setLog((items) => [...items, { correct }])
    setPhase('feedback')
    try {
      await saveSnapshot(saved)
      setSaveError(null)
    } catch (reason: unknown) {
      setSaveError(reason instanceof Error ? reason.message : 'Could not save this answer')
    }
  }

  function goNext() {
    if (!upcoming || completed >= PRACTICE_SIZE) {
      const round = finishedRound({
        subjectId,
        skillId,
        questionId: current?.question.id ?? seen[seen.length - 1] ?? '',
        seenIds: seen,
        completed,
        correctCount,
        openingMastery: opening,
      })
      const next = { ...session, openRound: round, updatedAt: Date.now() }
      setSession(next)
      void saveSnapshot(next)
      setPhase('done')
      return
    }
    const round = askingRound({
      subjectId,
      skillId,
      questionId: upcoming.question.id,
      seenIds: seen,
      completed,
      correctCount,
      openingMastery: opening,
    })
    const next = { ...session, openRound: round, updatedAt: Date.now() }
    setSession(next)
    moved.current = true
    void saveSnapshot(next)
    setCurrent(upcoming)
    setUpcoming(null)
    setValue('')
    setPhase('ask')
  }

  if (!question || phase === 'done') {
    const mastery = session.skills[skillId]?.pLearn ?? opening
    const hits = log.length > 0 ? log.filter((item) => item.correct).length : correctCount
    const total = log.length > 0 ? log.length : completed
    return (
      <section className="clay panel">
        <p className="eyebrow">{subjectTitle}</p>
        <h1>{total === 0 ? 'No questions in this skill yet.' : 'Practice complete'}</h1>
        {total > 0 ? (
          <>
            <p className="lede">
              {hits} of {total} correct. Mastery on {skillTitle} moved from {Math.round(opening * 100)}% to{' '}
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
          {total > 0 ? (
            <button className="btn btn-ghost" type="button" onClick={onAgain}>
              Practice again
            </button>
          ) : null}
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
      {log.length === 0 && (boot.status === 'feedback' || boot.completed > 0) ? (
        <p className="resume-note">Picking up where you left off.</p>
      ) : null}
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
              <li>Nimbo expected about {Math.round(last.expected * 100)}% chance of a correct answer.</li>
              <li>You took {(last.ms / 1000).toFixed(1)}s.</li>
              <li>
                Mastery {Math.round(last.pLearnBefore * 100)}% → {Math.round(last.pLearnAfter * 100)}%.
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

function checkedFrom(boot: RoundStart, questions: Question[]): Checked | null {
  if (boot.status !== 'feedback' || !boot.feedback || !boot.selection) return null
  const question = questions.find((item) => item.id === boot.selection?.question.id)
  if (!question) return null
  return {
    correct: boot.feedback.correct,
    ms: boot.feedback.responseTimeMs,
    question,
    expected: boot.feedback.expected,
    pLearnBefore: boot.feedback.pLearnBefore,
    pLearnAfter: boot.feedback.pLearnAfter,
  }
}

function roundFrom(boot: RoundStart, subjectId: string, skillId: string): OpenRound | null {
  if (!boot.selection) return null
  return askingRound({
    subjectId,
    skillId,
    questionId: boot.selection.question.id,
    seenIds: boot.seenIds,
    completed: boot.completed,
    correctCount: boot.correctCount,
    openingMastery: boot.openingMastery,
  })
}

function footingWidth(ability: number): string {
  const span = (ability - 760) / (1400 - 760)
  const percent = Math.min(100, Math.max(8, Math.round(span * 100)))
  return `${percent}%`
}
