import type { Attempt, OpenRound, Profile, ReviewCard, SkillModel, Snapshot } from '../model.ts'
import type { KeyValueStore } from './store.ts'

export const SNAPSHOT_KEY = 'nimbo.snapshot.v1'

export type LearnerRepository = {
  load(): Promise<Snapshot | null>
  save(snapshot: Snapshot): Promise<void>
  clear(): Promise<void>
}

/**
 * A future Supabase (or any HTTP) backend only needs these three calls.
 * Nimbo does not import a client or read a secret; wire one in at the edge.
 */
export type RemoteSnapshotClient = {
  fetchSnapshot(learnerId: string): Promise<unknown | null>
  upsertSnapshot(learnerId: string, snapshot: Snapshot): Promise<void>
  deleteSnapshot?(learnerId: string): Promise<void>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isProfile(value: unknown): value is Profile {
  if (!isRecord(value)) return false
  return (
    typeof value.name === 'string' &&
    typeof value.goalSubjectId === 'string' &&
    typeof value.createdAt === 'number' &&
    typeof value.streak === 'number' &&
    (value.lastActiveDay === null || typeof value.lastActiveDay === 'string')
  )
}

function isSkill(value: unknown): value is SkillModel {
  if (!isRecord(value)) return false
  return (
    typeof value.skillId === 'string' &&
    typeof value.pLearn === 'number' &&
    typeof value.ability === 'number' &&
    typeof value.attempts === 'number' &&
    typeof value.correct === 'number' &&
    typeof value.streak === 'number' &&
    (value.lastSeen === null || typeof value.lastSeen === 'number')
  )
}

function isCard(value: unknown): value is ReviewCard {
  if (!isRecord(value)) return false
  return (
    typeof value.questionId === 'string' &&
    typeof value.skillId === 'string' &&
    typeof value.ef === 'number' &&
    typeof value.intervalDays === 'number' &&
    typeof value.repetitions === 'number' &&
    typeof value.dueAt === 'number'
  )
}

function isOpenRound(value: unknown): value is OpenRound {
  if (!isRecord(value)) return false
  return (
    typeof value.subjectId === 'string' &&
    typeof value.skillId === 'string' &&
    typeof value.questionId === 'string' &&
    Array.isArray(value.seenIds) &&
    value.seenIds.every((id) => typeof id === 'string') &&
    typeof value.completed === 'number' &&
    typeof value.correctCount === 'number' &&
    typeof value.openingMastery === 'number' &&
    (value.status === 'asking' || value.status === 'feedback' || value.status === 'finished') &&
    (value.nextQuestionId == null || typeof value.nextQuestionId === 'string') &&
    (value.feedback == null || isRoundFeedback(value.feedback))
  )
}

function isRoundFeedback(value: unknown): boolean {
  if (!isRecord(value)) return false
  return (
    typeof value.correct === 'boolean' &&
    typeof value.expected === 'number' &&
    typeof value.pLearnBefore === 'number' &&
    typeof value.pLearnAfter === 'number' &&
    typeof value.responseTimeMs === 'number'
  )
}

function isAttempt(value: unknown): value is Attempt {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.questionId === 'string' &&
    typeof value.skillId === 'string' &&
    typeof value.subjectId === 'string' &&
    typeof value.correct === 'boolean' &&
    typeof value.at === 'number' &&
    (value.source === 'placement' || value.source === 'practice')
  )
}

function recordOf<T>(value: unknown, guard: (item: unknown) => item is T): Record<string, T> | null {
  if (!isRecord(value)) return null
  const entries = Object.entries(value)
  if (!entries.every(([, item]) => guard(item))) return null
  return value as Record<string, T>
}

export function isSnapshot(value: unknown): value is Snapshot {
  if (!isRecord(value) || value.version !== 1) return false
  if (!isProfile(value.profile)) return false
  if (!recordOf(value.skills, isSkill)) return false
  if (!recordOf(value.ratings, (item): item is number => typeof item === 'number')) return false
  if (!recordOf(value.cards, isCard)) return false
  if (!Array.isArray(value.attempts) || !value.attempts.every(isAttempt)) return false
  if (value.openRound != null && !isOpenRound(value.openRound)) return false
  return typeof value.updatedAt === 'number'
}

export function createRepository(store: KeyValueStore): LearnerRepository {
  return {
    async load() {
      const raw = await store.get(SNAPSHOT_KEY)
      if (!raw) return null
      let parsed: unknown
      try {
        parsed = JSON.parse(raw)
      } catch {
        throw new Error('Saved progress could not be read')
      }
      if (!isSnapshot(parsed)) throw new Error('Saved progress is not a Nimbo snapshot')
      return parsed
    },
    async save(snapshot) {
      await store.set(SNAPSHOT_KEY, JSON.stringify(snapshot))
    },
    async clear() {
      await store.remove(SNAPSHOT_KEY)
    },
  }
}

export function createRemoteRepository(client: RemoteSnapshotClient, learnerId: string): LearnerRepository {
  return {
    async load() {
      const raw = await client.fetchSnapshot(learnerId)
      if (raw == null) return null
      if (!isSnapshot(raw)) throw new Error('Remote progress is not a Nimbo snapshot')
      return raw
    },
    async save(snapshot) {
      await client.upsertSnapshot(learnerId, snapshot)
    },
    async clear() {
      if (!client.deleteSnapshot) {
        throw new Error('This remote store does not support deleting progress')
      }
      await client.deleteSnapshot(learnerId)
    },
  }
}
