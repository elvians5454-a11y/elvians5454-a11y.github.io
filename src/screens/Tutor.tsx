import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { allSkillPointers, findSkill, withCustom } from '../content/catalog.ts'
import { recommendNext } from '../engine/recommend.ts'
import type { Snapshot, TutorMessage, TutorProfile } from '../model.ts'
import { useLearner } from '../state/context.ts'
import { requestTutor } from '../tutor/client.ts'
import { acceptGeneratedSubject } from '../tutor/generated.ts'
import { deriveProfile } from '../tutor/profile.ts'
import { Logo } from '../ui/Logo.tsx'
import { usePageTitle } from '../ui/usePageTitle.ts'

const EMPTY_PROFILE: TutorProfile = {
  version: 1,
  level: 'starting',
  strengths: [],
  weakSkills: [],
  misconceptions: [],
  preferences: [],
  recentSessions: [],
  updatedAt: 0,
}

export function Tutor() {
  const { snapshot, saveSnapshot } = useLearner()
  const [params] = useSearchParams()
  const mock = import.meta.env.DEV && params.get('mock') === '1'
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  usePageTitle('Tutor · Nimbo')
  const subjects = withCustom(snapshot?.customSubjects)
  const profile = useMemo(() => {
    if (!snapshot) return EMPTY_PROFILE
    return deriveProfile({
      skillTitles: subjects.flatMap((subject) => subject.skills.map((skill) => ({ skillId: skill.id, title: skill.title }))),
      skills: snapshot.skills,
      attempts: snapshot.attempts,
      previous: snapshot.tutorProfile,
      now: snapshot.tutorProfile?.updatedAt ?? snapshot.updatedAt,
    })
  }, [snapshot, subjects])

  if (!snapshot) return null
  const saved = snapshot
  const recommendation = recommendNext({
    skills: allSkillPointers(subjects),
    models: snapshot.skills,
    cards: snapshot.cards,
    goalSubjectId: snapshot.profile.goalSubjectId,
    now: Date.now(),
  })
  const recommended = recommendation ? findSkill(subjects, recommendation.subjectId, recommendation.skillId) : null
  const messages = saved.tutorMessages ?? []

  async function send(text: string) {
    const message = text.trim()
    if (!message || busy) return
    setBusy(true)
    setNotice(null)
    setDraft('')
    const learnerMessage: TutorMessage = { role: 'learner', text: message, at: Date.now() }
    const history: TutorMessage[] = [...messages, learnerMessage].slice(-30)
    await saveSnapshot({ ...saved, tutorMessages: history, updatedAt: Date.now() })
    const result = mock
      ? { ok: true as const, turn: mockTurn(message) }
      : await requestTutor({
          profile,
          message,
          history: history.map((item) => ({ role: item.role, text: item.text })),
        })
    const replyText = result.ok ? result.turn.reply : result.message
    const tutorMessage: TutorMessage = { role: 'tutor', text: replyText, at: Date.now() }
    let next: Snapshot = {
      ...saved,
      tutorMessages: [...history, tutorMessage].slice(-30),
    }
    if (result.ok) {
      const learned = deriveProfile({
        skillTitles: subjects.flatMap((subject) => subject.skills.map((skill) => ({ skillId: skill.id, title: skill.title }))),
        skills: next.skills,
        attempts: next.attempts,
        previous: next.tutorProfile ?? profile,
        now: Date.now(),
        sessionSummary: result.turn.sessionSummary || message.slice(0, 160),
        notes: { misconceptions: result.turn.misconceptions, preferences: result.turn.preferences },
      })
      next = { ...next, tutorProfile: learned }
      if (result.turn.generated) {
        const saved = acceptGeneratedSubject(next, result.turn.generated, Date.now())
        if ('error' in saved) {
          setNotice("I kept the hint. The extra lesson wasn't in a shape Nimbo can practise yet.")
        } else {
          next = saved.snapshot
          setNotice(`Added “${saved.subject.title}” to your practice. Reviews are scheduled.`)
        }
      }
    }
    await saveSnapshot({ ...next, updatedAt: Date.now() })
    setBusy(false)
  }

  return (
    <section className="tutor">
      <header className="clay tutor-hero">
        <Logo size={64} />
        <div>
          <p className="eyebrow">Nimbo AI tutor</p>
          <h1>Hints first, {saved.profile.name}.</h1>
          <p className="lede">
            I use your mastery and what we talk about. Level now: {profile.level}.
            {profile.weakSkills[0] ? ` Still growing: ${profile.weakSkills[0]}.` : ''}
          </p>
        </div>
      </header>
      {recommended ? (
        <p className="resume-note">
          Next on your own:{' '}
          <Link to={`/lesson/${recommended.subject.id}/${recommended.skill.id}`}>{recommended.skill.title}</Link>
        </p>
      ) : null}
      <div className="tutor-actions">
        <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void send('What should I practise next, and why?')}>
          Suggest a next step
        </button>
        <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void send('Summarise my progress in a few sentences.')}>
          Summarise progress
        </button>
      </div>
      <div className="clay chat-log" aria-live="polite">
        {messages.length === 0 ? (
          <p className="empty-copy">Ask for a hint, a summary, or a new mini lesson. I will not jump straight to the answer.</p>
        ) : (
          messages.map((message) => (
            <article key={`${message.at}-${message.role}-${message.text.slice(0, 12)}`} className={message.role === 'learner' ? 'bubble mine' : 'bubble tutor-bubble'}>
              {message.role === 'tutor' ? <span className="bubble-kicker">Nimbo</span> : null}
              <p>{message.text}</p>
            </article>
          ))
        )}
        {busy ? <p className="resume-note">Thinking of a hint…</p> : null}
      </div>
      {notice ? <p className="resume-note">{notice}</p> : null}
      {mock ? <p className="skill-note">Preview replies are on, so this chat is not calling the worker.</p> : null}
      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault()
          void send(draft)
        }}
      >
        <label>
          Message
          <input value={draft} maxLength={800} placeholder="Can you hint at 7 × 8 without telling me?" onChange={(event) => setDraft(event.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy || draft.trim().length === 0}>
          Send
        </button>
      </form>
    </section>
  )
}

function mockTurn(message: string) {
  const lower = message.toLowerCase()
  if (lower.includes('summar')) {
    return {
      reply: 'You are steady on addition and still building multiplication. One more short round there will tell us more than a brand new topic.',
      misconceptions: [],
      preferences: ['short summaries'],
      sessionSummary: 'Asked for a progress summary.',
      generated: null,
    }
  }
  if (lower.includes('next') || lower.includes('practise') || lower.includes('practice')) {
    return {
      reply: 'Stay with the skill that is still warming up. Try two questions before you move on, and tell me which step felt shaky.',
      misconceptions: [],
      preferences: [],
      sessionSummary: 'Asked what to practise next.',
      generated: null,
    }
  }
  if (lower.includes('teach') || lower.includes('lesson') || lower.includes('fraction') || lower.includes('half')) {
    return {
      reply: 'Before any new questions: a half is one of two equal parts. What is half of 8? I added a tiny lesson you can practise.',
      misconceptions: [],
      preferences: ['new topics as mini lessons'],
      sessionSummary: 'Asked for a fractions lesson.',
      generated: {
        id: 'fractions',
        title: 'Fractions',
        tagline: 'Parts of a whole',
        blurb: 'A mini lesson from your tutor.',
        hue: '#6d5efc',
        order: 80,
        skills: [
          {
            id: 'fractions-half',
            title: 'Halves',
            summary: 'One of two equal parts.',
            lesson: {
              title: 'Split in two',
              ideas: ['Two equal parts are halves.', 'One half is written 1/2.'],
              example: { prompt: 'Half of 8', walkthrough: 'Split 8 into two equal groups of 4.' },
            },
            questions: [1, 2, 3, 4].map((n) => ({
              id: `fractions-half-${n}`,
              type: 'numeric',
              prompt: `What is half of ${n * 2}?`,
              answer: n,
              difficulty: n < 3 ? 1 : 2,
              expectedSeconds: 12,
              explanation: `Half of ${n * 2} is ${n}.`,
            })),
          },
        ],
      },
    }
  }
  return {
    reply: 'Don’t collect the final number yet. Break it into a fact you already know, then add the leftover group. What do you get for that first fact?',
    misconceptions: [],
    preferences: ['hints before answers'],
    sessionSummary: message.slice(0, 160),
    generated: null,
  }
}
