import type { AgentNote, AgentTodo, MemoryItem, MemoryKind } from '../model.ts'

const KINDS = new Set<MemoryKind>(['name', 'interest', 'goal', 'style', 'fact'])

function kindOf(value: string | undefined): MemoryKind {
  return value && KINDS.has(value as MemoryKind) ? (value as MemoryKind) : 'fact'
}

/** Add facts the assistant extracted, skipping duplicates. */
export function mergeMemory(existing: MemoryItem[], incoming: { kind?: string; text?: string }[]): MemoryItem[] {
  const next = existing.slice(0, 24)
  for (const item of incoming) {
    const text = item.text?.trim().slice(0, 140) ?? ''
    if (text.length < 2) continue
    if (next.some((saved) => saved.text.toLowerCase() === text.toLowerCase())) continue
    next.push({ id: `m-${next.length + 1}-${text.length}`, kind: kindOf(item.kind), text })
    if (next.length >= 24) break
  }
  return next
}

export function mergeTodos(existing: AgentTodo[], incoming: string[]): AgentTodo[] {
  const next = existing.slice(0, 30)
  for (const raw of incoming) {
    const text = raw.trim().slice(0, 140)
    if (text.length < 2) continue
    if (next.some((todo) => todo.text.toLowerCase() === text.toLowerCase())) continue
    next.push({ id: `t-${next.length + 1}`, text, done: false })
  }
  return next.slice(0, 30)
}

export function mergeNotes(existing: AgentNote[], incoming: string[], now: number): AgentNote[] {
  const next = existing.slice(-20)
  for (const raw of incoming) {
    const text = raw.trim().slice(0, 240)
    if (text.length < 2) continue
    if (next.some((note) => note.text.toLowerCase() === text.toLowerCase())) continue
    next.push({ id: `n-${now}-${next.length}`, text, at: now })
  }
  return next.slice(-20)
}

export function openingLines(input: {
  name: string
  memory: MemoryItem[]
  todos: AgentTodo[]
  lessonTitle?: string
}): { greeting: string; suggestions: string[] } {
  const goal = input.memory.find((item) => item.kind === 'goal')
  const interest = input.memory.find((item) => item.kind === 'interest')
  const openTodo = input.todos.find((todo) => !todo.done)
  const suggestions: string[] = []
  if (goal) suggestions.push(`How is this goal going: ${goal.text}?`)
  if (openTodo) suggestions.push(`Pick up the open to-do: ${openTodo.text}`)
  if (interest) suggestions.push(`Give me a short idea about ${interest.text}.`)
  if (input.lessonTitle) suggestions.push(`Continue the lesson on ${input.lessonTitle}.`)
  if (suggestions.length === 0) {
    suggestions.push('Help me plan today.', 'Remember how I like replies.', 'What can you help me with?')
  }
  return {
    greeting: `Hi ${input.name}. I can help with questions, writing, plans, or ideas, and I’ll remember what you tell me.`,
    suggestions: suggestions.slice(0, 3),
  }
}
