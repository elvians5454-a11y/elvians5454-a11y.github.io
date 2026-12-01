export const TUTOR_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
export const MAX_BODY_BYTES = 12_000
export const RATE_LIMIT = 12
export const RATE_WINDOW_MS = 10 * 60 * 1000

const ALLOWED_ORIGIN = 'https://elvians5454-a11y.github.io'

export type TutorAi = {
  run: (
    model: string,
    input: { messages: { role: string; content: string }[]; max_tokens?: number },
  ) => Promise<{ response?: string }>
}

export type TutorEnv = { AI: TutorAi }

export type HandlerDeps = {
  now?: () => number
  rates?: Map<string, number[]>
  limit?: number
}

const SYSTEM = `You are Nimbo, a friendly general assistant. Reply in the user's language.
Use the memory and profile included with the request so the reply is personal.
Help with questions, writing, planning, explaining, and ideas. Do the useful thing directly.
Return JSON only, with no markdown:
{"reply":"...","memory":[{"kind":"name|interest|goal|style|fact","text":"..."}],"todos":[],"notes":[],"sessionSummary":"...","generated":null}
- memory: only new facts the user just shared (name, interests, goals, how they like replies, or other facts). Empty if none.
- todos: tasks they asked you to track. notes: short notes they asked you to keep. Otherwise empty arrays.
- generated: a practice subject only when they ask to learn or practise a topic. Otherwise null.
- A generated subject needs id, title, tagline, blurb, hue, order, and skills.
- Each skill needs id, title, summary, lesson (title, at least two ideas, example prompt and walkthrough), and at least 4 questions.
- Each question is type "choice" (choices array and answer index) or "numeric" (numeric answer), difficulty 1-5, expectedSeconds 8-20, and a short explanation.
- Keep reply under 900 characters.`

export function originAllowed(origin: string | null): boolean {
  if (!origin) return false
  if (origin === ALLOWED_ORIGIN) return true
  try {
    const url = new URL(origin)
    return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  } catch {
    return false
  }
}

function cors(origin: string): Headers {
  return new Headers({
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  })
}

function json(origin: string, status: number, body: unknown): Response {
  const headers = cors(origin)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(body), { status, headers })
}

function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

function allow(ip: string, now: number, rates: Map<string, number[]>, limit: number): boolean {
  const recent = (rates.get(ip) ?? []).filter((at) => now - at < RATE_WINDOW_MS)
  if (recent.length >= limit) {
    rates.set(ip, recent)
    return false
  }
  recent.push(now)
  rates.set(ip, recent)
  if (rates.size > 500) {
    const first = rates.keys().next().value
    if (first) rates.delete(first)
  }
  return true
}

function extractJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('The tutor reply had no JSON')
  return JSON.parse(text.slice(start, end + 1))
}

function asStringList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, max)
}

function asMemory(value: unknown): { kind: string; text: string }[] {
  if (!Array.isArray(value)) return []
  const items: { kind: string; text: string }[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const record = item as { kind?: unknown; text?: unknown }
    if (typeof record.text !== 'string' || record.text.trim().length < 2) continue
    const kind = typeof record.kind === 'string' ? record.kind : 'fact'
    items.push({ kind, text: record.text.trim().slice(0, 140) })
    if (items.length >= 6) break
  }
  return items
}

export function validateGeneratedSubject(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'generated subject is missing'
  const subject = raw as { skills?: unknown }
  if (!Array.isArray(subject.skills) || subject.skills.length === 0) return 'generated subject needs a skill'
  for (const skill of subject.skills) {
    if (!skill || typeof skill !== 'object') return 'a generated skill is empty'
    const questions = (skill as { questions?: unknown }).questions
    if (!Array.isArray(questions) || questions.length < 4) return 'a generated skill needs at least 4 questions'
    for (const question of questions) {
      if (!question || typeof question !== 'object') return 'a generated question is empty'
      const item = question as { type?: unknown; difficulty?: unknown; prompt?: unknown; explanation?: unknown; choices?: unknown; answer?: unknown }
      if (item.type !== 'choice' && item.type !== 'numeric') return 'question type must be choice or numeric'
      if (typeof item.prompt !== 'string' || typeof item.explanation !== 'string') return 'question text is missing'
      if (![1, 2, 3, 4, 5].includes(item.difficulty as number)) return 'difficulty must be 1 to 5'
      if (item.type === 'choice') {
        if (!Array.isArray(item.choices) || item.choices.length < 2) return 'choice question needs choices'
        if (typeof item.answer !== 'number' || item.answer < 0 || item.answer >= item.choices.length) return 'choice answer is out of range'
      }
      if (item.type === 'numeric' && typeof item.answer !== 'number') return 'numeric answer is missing'
    }
  }
  return null
}

export async function handleTutorRequest(request: Request, env: TutorEnv, deps: HandlerDeps = {}): Promise<Response> {
  const origin = request.headers.get('Origin')
  if (!originAllowed(origin)) return new Response('Origin not allowed', { status: 403 })
  const allowed = origin as string
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(allowed) })
  if (request.method !== 'POST') return json(allowed, 405, { error: 'Use POST' })

  const now = deps.now?.() ?? Date.now()
  const rates = deps.rates ?? ratesShared
  if (!allow(clientIp(request), now, rates, deps.limit ?? RATE_LIMIT)) {
    return json(allowed, 429, { error: 'Too many tutor requests. Wait a few minutes.' })
  }

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) return json(allowed, 413, { error: 'That message is too long.' })
  let body: { message?: unknown; profile?: unknown; history?: unknown; memory?: unknown }
  try {
    body = JSON.parse(raw) as typeof body
  } catch {
    return json(allowed, 400, { error: 'Send JSON.' })
  }
  if (typeof body.message !== 'string' || body.message.trim().length === 0 || body.message.length > 800) {
    return json(allowed, 400, { error: 'Message must be 1 to 800 characters.' })
  }
  const history = Array.isArray(body.history) ? body.history.slice(-8) : []
  let modelText = ''
  try {
    const result = await env.AI.run(TUTOR_MODEL, {
      messages: [
        { role: 'system', content: SYSTEM },
        {
          role: 'user',
          content: JSON.stringify({
            profile: body.profile ?? null,
            memory: body.memory ?? [],
            history,
            message: body.message,
          }),
        },
      ],
      max_tokens: 900,
    })
    modelText = typeof result.response === 'string' ? result.response : ((result as any).choices?.[0]?.message?.content ?? (result.response ? JSON.stringify(result.response) : ''))
  } catch {
    return json(allowed, 502, { error: 'The tutor is unavailable.' })
  }

  try {
    const parsed = extractJson(modelText) as {
      reply?: unknown
      memory?: unknown
      todos?: unknown
      notes?: unknown
      sessionSummary?: unknown
      generated?: unknown
    }
    if (typeof parsed.reply !== 'string' || parsed.reply.trim().length === 0) {
      return json(allowed, 502, { error: 'The tutor reply could not be read.' })
    }
    const generated = parsed.generated ?? null
    const generatedError = generated == null ? null : validateGeneratedSubject(generated)
    return json(allowed, 200, {
      reply: parsed.reply.slice(0, 1200),
      memory: asMemory(parsed.memory),
      todos: asStringList(parsed.todos, 6),
      notes: asStringList(parsed.notes, 4),
      sessionSummary: typeof parsed.sessionSummary === 'string' ? parsed.sessionSummary.slice(0, 240) : '',
      generated: generatedError ? null : generated,
      generatedError,
    })
  } catch {
    return json(allowed, 502, { error: 'The tutor reply could not be read.' })
  }
}

const ratesShared = new Map<string, number[]>()
