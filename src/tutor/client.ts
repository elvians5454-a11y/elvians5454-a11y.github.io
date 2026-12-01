import type { TutorProfile } from '../model.ts'

export const TUTOR_URL = import.meta.env.VITE_TUTOR_URL || 'https://nimbo-tutor.elvians.workers.dev'

export type TutorTurn = {
  reply: string
  memory: { kind?: string; text: string }[]
  todos: string[]
  notes: string[]
  sessionSummary: string
  generated: unknown | null
}

export const OFFLINE_TUTOR_MESSAGE =
  "I can't reach Nimbo from here. Your notes, to-dos, and lessons are still saved on this device. Try again when the connection is back."

export async function requestTutor(input: {
  profile: TutorProfile
  memory: { kind: string; text: string }[]
  message: string
  history: { role: 'learner' | 'tutor'; text: string }[]
  signal?: AbortSignal
}): Promise<{ ok: true; turn: TutorTurn } | { ok: false; message: string }> {
  try {
    const response = await fetch(TUTOR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: input.profile,
        memory: input.memory,
        message: input.message,
        history: input.history.slice(-8),
      }),
      signal: input.signal,
    })
    if (!response.ok) return { ok: false, message: OFFLINE_TUTOR_MESSAGE }
    const body = (await response.json()) as Partial<TutorTurn>
    if (typeof body.reply !== 'string' || body.reply.trim().length === 0) {
      return { ok: false, message: OFFLINE_TUTOR_MESSAGE }
    }
    return {
      ok: true,
      turn: {
        reply: body.reply,
        memory: Array.isArray(body.memory)
          ? body.memory.filter((item) => item && typeof item.text === 'string').map((item) => ({ kind: item.kind, text: item.text }))
          : [],
        todos: Array.isArray(body.todos) ? body.todos.filter((item) => typeof item === 'string') : [],
        notes: Array.isArray(body.notes) ? body.notes.filter((item) => typeof item === 'string') : [],
        sessionSummary: typeof body.sessionSummary === 'string' ? body.sessionSummary : '',
        generated: body.generated ?? null,
      },
    }
  } catch {
    return { ok: false, message: OFFLINE_TUTOR_MESSAGE }
  }
}
