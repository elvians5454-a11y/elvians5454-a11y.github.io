export function dayKey(timestamp: number): string {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function daysBetween(earlier: string, later: string): number {
  const [ay, am, ad] = earlier.split('-').map(Number)
  const [by, bm, bd] = later.split('-').map(Number)
  const start = Date.UTC(ay ?? 0, (am ?? 1) - 1, ad ?? 1)
  const end = Date.UTC(by ?? 0, (bm ?? 1) - 1, bd ?? 1)
  return Math.round((end - start) / 86_400_000)
}

export function nextStreak(streak: number, lastActiveDay: string | null, now: number): {
  streak: number
  lastActiveDay: string
} {
  const today = dayKey(now)
  if (lastActiveDay === today) {
    return { streak: Math.max(streak, 1), lastActiveDay: today }
  }
  if (lastActiveDay && daysBetween(lastActiveDay, today) === 1) {
    return { streak: Math.max(streak, 0) + 1, lastActiveDay: today }
  }
  return { streak: 1, lastActiveDay: today }
}
