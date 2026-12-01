import { describe, expect, it } from 'vitest'
import { mergeMemory, mergeNotes, mergeTodos, openingLines } from './memory.ts'

describe('assistant memory', () => {
  it('stores new facts and skips duplicates', () => {
    const first = mergeMemory([], [
      { kind: 'goal', text: 'Learn Finnish' },
      { kind: 'style', text: 'Likes short replies' },
    ])
    const second = mergeMemory(first, [
      { kind: 'goal', text: 'learn finnish' },
      { kind: 'interest', text: 'Clay illustration' },
    ])
    expect(second.map((item) => item.text)).toEqual(['Learn Finnish', 'Likes short replies', 'Clay illustration'])
    expect(second[2]?.kind).toBe('interest')
  })

  it('adds to-dos and notes, and greets from what it remembers', () => {
    const todos = mergeTodos([], ['Send the invoice'])
    const notes = mergeNotes([], ['Call the studio on Friday'], 40)
    expect(todos[0]?.done).toBe(false)
    expect(notes[0]?.text).toMatch(/studio/)
    const opening = openingLines({
      name: 'Richard',
      memory: [{ id: 'm-1', kind: 'goal', text: 'Learn Finnish' }],
      todos,
      lessonTitle: 'Addition',
    })
    expect(opening.greeting).toMatch(/Richard/)
    expect(opening.suggestions.some((line) => line.includes('Learn Finnish'))).toBe(true)
    expect(opening.suggestions.some((line) => line.includes('invoice'))).toBe(true)
  })
})
