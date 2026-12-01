import { useState } from 'react'
import { Link } from 'react-router-dom'
import { allSkillPointers, findSkill, withCustom } from '../content/catalog.ts'
import { greeting, masteryWord } from '../engine/copy.ts'
import { recommendNext } from '../engine/recommend.ts'
import { initialSkill } from '../model.ts'
import { useLearner } from '../state/context.ts'
import { AccuracyChart } from '../ui/AccuracyChart.tsx'
import { Carry } from '../ui/Carry.tsx'
import { MasteryRing } from '../ui/MasteryRing.tsx'
import { usePageTitle } from '../ui/usePageTitle.ts'

export function Dashboard() {
  const { snapshot, reset } = useLearner()
  const [confirming, setConfirming] = useState(false)
  const [now] = useState(() => Date.now())
  const subjects = withCustom(snapshot?.customSubjects)
  usePageTitle(snapshot ? `${snapshot.profile.name} · Nimbo` : 'Nimbo')
  if (!snapshot) return null

  const recommendation = recommendNext({
    skills: allSkillPointers(subjects),
    models: snapshot.skills,
    cards: snapshot.cards,
    goalSubjectId: snapshot.profile.goalSubjectId,
    now,
  })
  const recommended = recommendation ? findSkill(subjects, recommendation.subjectId, recommendation.skillId) : null
  const answered = snapshot.attempts.length
  const correct = snapshot.attempts.filter((attempt) => attempt.correct).length
  const accuracy = answered === 0 ? null : Math.round((correct / answered) * 100)
  const ordered = [
    ...subjects.filter((subject) => subject.id === snapshot.profile.goalSubjectId),
    ...subjects.filter((subject) => subject.id !== snapshot.profile.goalSubjectId),
  ]

  const openRound =
    snapshot.openRound?.status === 'asking' || snapshot.openRound?.status === 'feedback' ? snapshot.openRound : null
  const openSkill = openRound ? findSkill(subjects, openRound.subjectId, openRound.skillId) : null

  return (
    <div className="dashboard">
      {openRound && openSkill ? (
        <section className="clay resume-card">
          <p className="eyebrow">Still in progress</p>
          <h2>
            {openSkill.skill.title}, question {openRound.completed + 1} of 5
          </h2>
          <p className="lede">This round is saved here, online or off. Pick it up whenever you come back.</p>
          <Link className="btn btn-primary" to={`/practice/${openRound.subjectId}/${openRound.skillId}`}>
            Continue {openSkill.skill.title}
          </Link>
        </section>
      ) : null}
      <section className="clay hero-card">
        <div>
          <p className="eyebrow">{greeting(now)}</p>
          <h1>{snapshot.profile.name}</h1>
          {recommended && recommendation ? (
            <>
              <p className="lede">{recommendCopy(recommendation.reason, recommended.skill.title)}</p>
              <Link className="btn btn-primary" to={`/lesson/${recommended.subject.id}/${recommended.skill.id}`}>
                Open {recommended.skill.title}
              </Link>
            </>
          ) : (
            <p className="lede">Your subjects will show up here once the lesson files load.</p>
          )}
        </div>
        <dl className="stat-row">
          <div>
            <dt>Streak</dt>
            <dd>{snapshot.profile.streak === 1 ? '1 day' : `${snapshot.profile.streak} days`}</dd>
          </div>
          <div>
            <dt>Accuracy</dt>
            <dd>{accuracy == null ? '—' : `${accuracy}%`}</dd>
          </div>
          <div>
            <dt>Answered</dt>
            <dd>{answered}</dd>
          </div>
        </dl>
      </section>

      {ordered.map((subject) => (
        <section key={subject.id} className="subject-block" aria-labelledby={`subject-${subject.id}`}>
          <div className="section-head">
            <h2 id={`subject-${subject.id}`}>{subject.title}</h2>
            {subject.id === snapshot.profile.goalSubjectId ? <span className="goal-chip">Your goal</span> : null}
          </div>
          <div className="skill-grid">
            {subject.skills.map((skill) => {
              const model = snapshot.skills[skill.id] ?? initialSkill(skill.id)
              const due = Object.values(snapshot.cards).filter((card) => card.skillId === skill.id && card.dueAt <= now).length
              return (
                <Link
                  key={skill.id}
                  to={`/lesson/${subject.id}/${skill.id}`}
                  className="clay skill-card"
                  style={{ ['--accent' as string]: subject.hue }}
                >
                  <MasteryRing value={model.pLearn} color={subject.hue} />
                  <div>
                    <h3>{skill.title}</h3>
                    <p>
                      {masteryWord(model.pLearn)} · {Math.round(model.pLearn * 100)}%
                    </p>
                    {model.streak >= 2 ? <p className="skill-note">{model.streak} in a row</p> : null}
                    {due > 0 ? <p className="skill-note">{due} ready to review</p> : null}
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      ))}

      <AccuracyChart attempts={snapshot.attempts} now={now} />
      <Carry />

      <div className="reset-row">
        {confirming ? (
          <div className="clay confirm-reset">
            <p>This clears your name, mastery, and history on this device.</p>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                void reset()
              }}
            >
              Clear progress
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        ) : (
          <button className="text-button" type="button" onClick={() => setConfirming(true)}>
            Start over
          </button>
        )}
      </div>
    </div>
  )
}

function recommendCopy(reason: 'review' | 'build' | 'explore', title: string): string {
  if (reason === 'review') return `${title} has questions due for a spaced review.`
  if (reason === 'explore') return `Your goal is in good shape. ${title} is a good next direction.`
  return `${title} is the skill Nimbo recommends next.`
}
