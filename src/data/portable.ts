import { isSnapshot } from './repository.ts'
import type { Snapshot } from '../model.ts'

export const PORTABLE_KIND = 'nimbo-learner'

export type PortableFile = {
  kind: typeof PORTABLE_KIND
  exportedAt: number
  snapshot: Snapshot
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A learner file another phone or laptop can open. It is the whole save, not a link to a server. */
export function packSnapshot(snapshot: Snapshot, exportedAt: number): string {
  const file: PortableFile = { kind: PORTABLE_KIND, exportedAt, snapshot }
  return JSON.stringify(file, null, 2)
}

export function unpackSnapshot(raw: string): Snapshot {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('That file is not valid JSON')
  }
  if (!isRecord(parsed) || parsed.kind !== PORTABLE_KIND) {
    throw new Error('That file is not a Nimbo learner file')
  }
  if (!isSnapshot(parsed.snapshot)) {
    throw new Error('That Nimbo file does not contain usable progress')
  }
  return parsed.snapshot
}

export function fileNameFor(snapshot: Snapshot): string {
  const slug = snapshot.profile.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `nimbo-${slug || 'learner'}.json`
}
