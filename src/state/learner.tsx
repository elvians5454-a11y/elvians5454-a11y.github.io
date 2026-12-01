import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRepository } from '../data/repository.ts'
import { createBrowserStore } from '../data/store.ts'
import type { Snapshot } from '../model.ts'
import { LearnerContext } from './context.ts'

export function LearnerProvider({ children }: { children: ReactNode }) {
  const repository = useMemo(() => createRepository(createBrowserStore()), [])
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    repository
      .load()
      .then((saved) => {
        if (cancelled) return
        setSnapshot(saved)
        setReady(true)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : 'Could not read saved progress')
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [repository])

  const writes = useRef(Promise.resolve())
  const saveSnapshot = useCallback(
    async (next: Snapshot) => {
      setSnapshot(next)
      const job = writes.current.then(() => repository.save(next))
      writes.current = job.then(
        () => undefined,
        () => undefined,
      )
      await job
    },
    [repository],
  )

  const reset = useCallback(async () => {
    await repository.clear()
    setSnapshot(null)
    setError(null)
    setReady(true)
  }, [repository])

  const value = useMemo(
    () => ({ snapshot, ready, error, saveSnapshot, reset }),
    [snapshot, ready, error, saveSnapshot, reset],
  )

  return <LearnerContext.Provider value={value}>{children}</LearnerContext.Provider>
}
