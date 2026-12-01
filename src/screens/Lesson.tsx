import { Link, useNavigate, useParams } from 'react-router-dom'
import { findSkill, withCustom } from '../content/catalog.ts'
import { masteryWord } from '../engine/copy.ts'
import { initialSkill, PRACTICE_SIZE } from '../model.ts'
import { useLearner } from '../state/context.ts'
import { usePageTitle } from '../ui/usePageTitle.ts'

export function Lesson() {
  const { subjectId = '', skillId = '' } = useParams()
  const { snapshot, saveSnapshot } = useLearner()
  const navigate = useNavigate()
  const found = findSkill(withCustom(snapshot?.customSubjects), subjectId, skillId)
  usePageTitle(found ? `${found.skill.title} · Nimbo` : 'Lesson · Nimbo')
  if (!found || !snapshot) {
    return (
      <section className="clay panel">
        <h1>That lesson isn’t here.</h1>
        <p className="lede">It may have been renamed. Head back and pick another skill.</p>
        <Link className="btn btn-primary" to="/">
          Back to dashboard
        </Link>
      </section>
    )
  }

  const { subject, skill } = found
  const model = snapshot.skills[skill.id] ?? initialSkill(skill.id)
  const openHere = snapshot.openRound?.skillId === skill.id && snapshot.openRound.subjectId === subject.id
  const asking = openHere && (snapshot.openRound?.status === 'asking' || snapshot.openRound?.status === 'feedback')
  const finishedHere = openHere && snapshot.openRound?.status === 'finished'

  return (
    <article className="lesson">
      <p className="crumb">
        <Link to="/">{subject.title}</Link>
        <span aria-hidden="true"> / </span>
        {skill.title}
      </p>
      <header className="clay lesson-hero" style={{ ['--accent' as string]: subject.hue }}>
        <p className="eyebrow">
          {masteryWord(model.pLearn)} · {Math.round(model.pLearn * 100)}% mastery
        </p>
        <h1>{skill.lesson.title}</h1>
        <p className="lede">{skill.summary}</p>
      </header>
      <ol className="idea-list">
        {skill.lesson.ideas.map((idea) => (
          <li key={idea} className="clay">
            {idea}
          </li>
        ))}
      </ol>
      <section className="clay example">
        <p className="eyebrow">Try it this way</p>
        <h2>{skill.lesson.example.prompt}</h2>
        <p>{skill.lesson.example.walkthrough}</p>
      </section>
      <section className="clay practice-cta">
        <h2>Practice {PRACTICE_SIZE} questions</h2>
        <p>
          Nimbo aims for ones you should get right about 7 or 8 times out of 10. Answer quickly when you know it —
          speed changes what comes next.
        </p>
        {asking ? (
          <Link className="btn btn-primary" to={`/practice/${subject.id}/${skill.id}`}>
            Continue practice
          </Link>
        ) : (
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              if (!finishedHere) {
                navigate(`/practice/${subject.id}/${skill.id}`)
                return
              }
              void saveSnapshot({ ...snapshot, openRound: null, updatedAt: Date.now() }).then(() => {
                navigate(`/practice/${subject.id}/${skill.id}`)
              })
            }}
          >
            {finishedHere ? 'Practice again' : 'Start practice'}
          </button>
        )}
      </section>
    </article>
  )
}
