import type { TutorProfile } from '../model.ts'

export const TUTOR_URL = import.meta.env.VITE_TUTOR_URL || 'https://nimbo-tutor.example.workers.dev'

export type TutorTurn = {
  reply: string
  misconceptions: string[]
  preferences: string[]
  sessionSummary: string
  generated: unknown | null
}

export const OFFLINE_TUTOR_MESSAGE =
  "I can't reach the Nimbo tutor from here. Your lessons, mastery, and reviews still work on this device. Try again when the connection is back."

export async function requestTutor(input: {
  profile: TutorProfile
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
        misconceptions: Array.isArray(body.misconceptions) ? body.misconceptions.filter((item) => typeof item === 'string') : [],
        preferences: Array.isArray(body.preferences) ? body.preferences.filter((item) => typeof item === 'string') : [],
        sessionSummary: typeof body.sessionSummary === 'string' ? body.sessionSummary : '',
        generated: body.generated ?? null,
      },
    }
  } catch {
    return { ok: false, message: OFFLINE_TUTOR_MESSAGE }
  }
}
