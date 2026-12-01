import { describe, expect, it } from 'vitest'
import { beginSnapshot } from '../engine/progress.ts'
import { createMemoryStore } from './store.ts'
import { createRemoteRepository, createRepository, isSnapshot } from './repository.ts'
import type { Snapshot } from '../model.ts'

function sample(): Snapshot {
  return beginSnapshot(
    {
      name: 'Richard',
      goalSubjectId: 'math-basics',
      createdAt: 10,
      streak: 1,
      lastActiveDay: '2026-12-01',
    },
    10,
  )
}

describe('learner repository', () => {
  it('round-trips a snapshot through a key-value store', async () => {
    const repo = createRepository(createMemoryStore())
    expect(await repo.load()).toBeNull()
    const snapshot = sample()
    await repo.save(snapshot)
    expect(await repo.load()).toEqual(snapshot)
    await repo.clear()
    expect(await repo.load()).toBeNull()
  })

  it('rejects a corrupt save instead of guessing', async () => {
    const repo = createRepository(createMemoryStore({ 'nimbo.snapshot.v1': '{"version":1}' }))
    await expect(repo.load()).rejects.toThrow(/not a Nimbo snapshot/)
    expect(isSnapshot({ version: 2 })).toBe(false)
  })

  it('uses the remote client without knowing which backend it is', async () => {
    const saved = new Map<string, Snapshot>()
    const client = {
      async fetchSnapshot(id: string) {
        return saved.get(id) ?? null
      },
      async upsertSnapshot(id: string, snapshot: Snapshot) {
        saved.set(id, snapshot)
      },
      async deleteSnapshot(id: string) {
        saved.delete(id)
      },
    }
    const repo = createRemoteRepository(client, 'learner-1')
    const snapshot = sample()
    await repo.save(snapshot)
    expect(await repo.load()).toEqual(snapshot)
    await repo.clear()
    expect(await repo.load()).toBeNull()
  })
})
