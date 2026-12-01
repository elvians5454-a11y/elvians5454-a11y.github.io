import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { allSkillPointers, findSkill, withCustom } from '../content/catalog.ts'
import { recommendNext } from '../engine/recommend.ts'
import type { Snapshot, TutorMessage, TutorProfile } from '../model.ts'
import { useLearner } from '../state/context.ts'
import { requestTutor } from '../tutor/client.ts'
import { acceptGeneratedSubject } from '../tutor/generated.ts'
import { mergeMemory, mergeNotes, mergeTodos, openingLines } from '../tutor/memory.ts'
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
  usePageTitle('Nimbo AI')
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
    models: saved.skills,
    cards: saved.cards,
    goalSubjectId: saved.profile.goalSubjectId,
    now: saved.updatedAt,
  })
  const recommended = recommendation ? findSkill(subjects, recommendation.subjectId, recommendation.skillId) : null
  const messages = saved.tutorMessages ?? []
  const memory = saved.memory ?? []
  const todos = saved.todos ?? []
  const notes = saved.notes ?? []
  const opening = openingLines({
    name: saved.profile.name,
    memory,
    todos,
    lessonTitle: recommended?.skill.title,
  })

  async function send(text: string) {
    const message = text.trim()
    if (!message || busy) return
    setBusy(true)
    setNotice(null)
    setDraft('')
    const learnerMessage: TutorMessage = { role: 'learner', text: message, at: Date.now() }
    const history: TutorMessage[] = [...messages, learnerMessage].slice(-30)
    const result = mock
      ? { ok: true as const, turn: mockTurn(message) }
      : await requestTutor({
          profile,
          memory: memory.map((item) => ({ kind: item.kind, text: item.text })),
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
      const now = Date.now()
      next = {
        ...next,
        memory: mergeMemory(memory, result.turn.memory),
        todos: mergeTodos(todos, result.turn.todos),
        notes: mergeNotes(notes, result.turn.notes, now),
        tutorProfile: deriveProfile({
          skillTitles: subjects.flatMap((subject) => subject.skills.map((skill) => ({ skillId: skill.id, title: skill.title }))),
          skills: next.skills,
          attempts: next.attempts,
          previous: next.tutorProfile ?? profile,
          now,
          sessionSummary: result.turn.sessionSummary || message.slice(0, 160),
        }),
      }
      if (result.turn.generated) {
        const created = acceptGeneratedSubject(next, result.turn.generated, now)
        if ('error' in created) {
          setNotice('I kept the reply. The practice lesson was not in a shape Nimbo can use yet.')
        } else {
          next = created.snapshot
          setNotice(`Added “${created.subject.title}” to lessons. Reviews are scheduled.`)
        }
      }
    }
    await saveSnapshot({ ...next, updatedAt: Date.now() })
    setBusy(false)
  }

  function updateMemory(id: string, text: string) {
    void saveSnapshot({
      ...saved,
      memory: memory.map((item) => (item.id === id ? { ...item, text: text.slice(0, 140) } : item)),
      updatedAt: Date.now(),
    })
  }

  function deleteMemory(id: string) {
    void saveSnapshot({ ...saved, memory: memory.filter((item) => item.id !== id), updatedAt: Date.now() })
  }

  function toggleTodo(id: string) {
    void saveSnapshot({
      ...saved,
      todos: todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)),
      updatedAt: Date.now(),
    })
  }

  return (
    <section className="agent-home">
      <div className="agent-main">
        <header className="clay tutor-hero">
          <Logo size={64} />
          <div>
            <p className="eyebrow">Nimbo AI</p>
            <h1>{opening.greeting}</h1>
          </div>
        </header>
        <div className="tutor-actions">
          {opening.suggestions.map((suggestion) => (
            <button key={suggestion} className="btn btn-ghost" type="button" disabled={busy} onClick={() => void send(suggestion)}>
              {suggestion}
            </button>
          ))}
          <Link className="btn btn-ghost" to="/learn">
            Open lessons
          </Link>
        </div>
        <div className="clay chat-log" aria-live="polite">
          {messages.length === 0 ? (
            <p className="empty-copy">Ask anything. I answer in your language, and I save facts you share.</p>
          ) : (
            messages.map((message) => (
              <article key={`${message.at}-${message.role}-${message.text.slice(0, 16)}`} className={message.role === 'learner' ? 'bubble mine' : 'bubble tutor-bubble'}>
                {message.role === 'tutor' ? <span className="bubble-kicker">Nimbo</span> : null}
                <p>{message.text}</p>
              </article>
            ))
          )}
          {busy ? <p className="resume-note">Working on that…</p> : null}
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
            <input value={draft} maxLength={800} placeholder="Help me plan today, or remember that I like short replies." onChange={(event) => setDraft(event.target.value)} />
          </label>
          <button className="btn btn-primary" type="submit" disabled={busy || draft.trim().length === 0}>
            Send
          </button>
        </form>
      </div>
      <aside className="clay memory-panel" aria-labelledby="memory-heading">
        <h2 id="memory-heading">What I remember</h2>
        {memory.length === 0 ? <p className="empty-copy">Nothing yet. Tell me your name, a goal, or how you like replies.</p> : null}
        <ul className="memory-list">
          {memory.map((item) => (
            <li key={item.id}>
              <label>
                <span>{item.kind}</span>
                <input value={item.text} onChange={(event) => updateMemory(item.id, event.target.value)} />
              </label>
              <button className="text-button" type="button" onClick={() => deleteMemory(item.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
        <h3>To-dos</h3>
        {todos.length === 0 ? <p className="empty-copy">Ask me to remember a task.</p> : null}
        <ul className="memory-list">
          {todos.map((todo) => (
            <li key={todo.id}>
              <label>
                <input type="checkbox" checked={todo.done} onChange={() => toggleTodo(todo.id)} />
                <span>{todo.text}</span>
              </label>
            </li>
          ))}
        </ul>
        <h3>Notes</h3>
        {notes.length === 0 ? <p className="empty-copy">Notes you ask me to keep show up here.</p> : null}
        <ul className="memory-list">
          {notes.map((note) => (
            <li key={note.id}>
              <p>{note.text}</p>
            </li>
          ))}
        </ul>
      </aside>
    </section>
  )
}

function mockTurn(message: string) {
  const lower = message.toLowerCase()
  if (lower.includes('finnish') || lower.includes('short replies') || lower.includes('goal')) {
    return {
      reply: 'Got it. I’ll keep your goal and your preference for short replies, and I’ll use them next time.',
      memory: [
        { kind: 'goal', text: 'Learn Finnish' },
        { kind: 'style', text: 'Likes short replies' },
      ],
      todos: ['Practice Finnish greetings'],
      notes: ['Wants replies kept short.'],
      sessionSummary: 'Saved a Finnish goal and a style preference.',
      generated: null,
    }
  }
  if (lower.includes('plan') || lower.includes('today')) {
    return {
      reply: 'Start with the one open task, then a short block on the goal you already named. I can draft the first step if you want.',
      memory: [],
      todos: [],
      notes: [],
      sessionSummary: 'Asked for a plan for today.',
      generated: null,
    }
  }
  return {
    reply: 'I can help with that. Tell me the outcome you want, and I’ll keep anything you ask me to remember.',
    memory: [] as { kind?: string; text: string }[],
    todos: [] as string[],
    notes: [] as string[],
    sessionSummary: message.slice(0, 160),
    generated: null,
  }
}
