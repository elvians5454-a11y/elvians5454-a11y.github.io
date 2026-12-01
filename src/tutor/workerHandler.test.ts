import { describe, expect, it } from 'vitest'
import { handleTutorRequest, validateGeneratedSubject, type TutorAi } from '../../worker/src/handler.ts'

function request(body: unknown, origin = 'http://127.0.0.1:43123', init: RequestInit = {}) {
  return new Request('https://tutor.test/', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.8' },
    body: JSON.stringify(body),
    ...init,
  })
}

function ai(response: string): TutorAi {
  return { run: async () => ({ response }) }
}

const validLesson = {
  title: 'Fractions',
  skills: [
    {
      title: 'Halves',
      questions: [1, 2, 3, 4].map(() => ({
        type: 'numeric',
        prompt: 'What is 1/2 of 8?',
        answer: 4,
        difficulty: 2,
        explanation: 'Half of 8 is 4.',
      })),
    },
  ],
}

describe('tutor worker', () => {
  it('allows the public site and localhost, and refuses other origins', async () => {
    const ok = await handleTutorRequest(
      new Request('https://tutor.test/', { method: 'OPTIONS', headers: { Origin: 'https://elvians5454-a11y.github.io' } }),
      { AI: ai('{}') },
    )
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://elvians5454-a11y.github.io')

    const local = await handleTutorRequest(request({ message: 'hint please' }), { AI: ai('{"reply":"Try 7 times 4 first."}') }, { rates: new Map() })
    expect(local.status).toBe(200)

    const blocked = await handleTutorRequest(
      request({ message: 'hint' }, 'https://example.com'),
      { AI: ai('{"reply":"no"}') },
    )
    expect(blocked.status).toBe(403)
  })

  it('returns the reply, extracted memory, and drops an invalid lesson', async () => {
    const response = await handleTutorRequest(
      request({ message: 'I want to learn Finnish.', profile: { level: 'starting' }, memory: [] }),
      {
        AI: ai(
          '{"reply":"Finnish is a great goal.","memory":[{"kind":"goal","text":"Learn Finnish"}],"todos":["Practice greetings"],"notes":[],"sessionSummary":"Set a Finnish goal.","generated":{"skills":[]}}',
        ),
      },
      { rates: new Map() },
    )
    expect(response.status).toBe(200)
    const body = (await response.json()) as {
      reply: string
      memory: { text: string }[]
      todos: string[]
      generated: unknown
      generatedError: string
    }
    expect(body.reply).toMatch(/Finnish/)
    expect(body.memory[0]?.text).toBe('Learn Finnish')
    expect(body.todos).toEqual(['Practice greetings'])
    expect(body.generated).toBeNull()
    expect(body.generatedError).toMatch(/skill/)
  })

  it('keeps a generated lesson that has four valid questions', async () => {
    const response = await handleTutorRequest(
      request({ message: 'Teach me halves' }),
      { AI: ai(JSON.stringify({ reply: 'Here is a short lesson.', generated: validLesson })) },
      { rates: new Map() },
    )
    const body = (await response.json()) as { generated: { title: string } | null; generatedError: string | null }
    expect(body.generatedError).toBeNull()
    expect(body.generated?.title).toBe('Fractions')
    expect(validateGeneratedSubject(validLesson)).toBeNull()
  })

  it('limits body size and repeats from one address', async () => {
    const rates = new Map<string, number[]>()
    const huge = await handleTutorRequest(request({ message: 'x'.repeat(900) }), { AI: ai('{"reply":"no"}') }, { rates })
    expect(huge.status).toBe(400)

    const oversized = new Request('https://tutor.test/', {
      method: 'POST',
      headers: { Origin: 'http://localhost:43123', 'Content-Type': 'application/json' },
      body: 'x'.repeat(12_001),
    })
    expect((await handleTutorRequest(oversized, { AI: ai('{}') }, { rates: new Map() })).status).toBe(413)

    let status = 200
    for (let i = 0; i < 13; i += 1) {
      status = (
        await handleTutorRequest(request({ message: `hint ${i}` }), { AI: ai('{"reply":"Look at the ones."}') }, { rates, limit: 2, now: () => 1_000 })
      ).status
    }
    expect(status).toBe(429)
  })
})
