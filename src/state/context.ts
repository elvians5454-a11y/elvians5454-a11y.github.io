import { createContext, useContext } from 'react'
import type { Snapshot } from '../model.ts'

export type LearnerContextValue = {
  snapshot: Snapshot | null
  ready: boolean
  error: string | null
  saveSnapshot: (snapshot: Snapshot) => Promise<void>
  reset: () => Promise<void>
}

export const LearnerContext = createContext<LearnerContextValue | null>(null)

export function useLearner(): LearnerContextValue {
  const value = useContext(LearnerContext)
  if (!value) throw new Error('useLearner must be used inside LearnerProvider')
  return value
}
