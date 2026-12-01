import { dayKey } from '../engine/streak.ts'
import type { Attempt } from '../model.ts'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function AccuracyChart({ attempts, now }: { attempts: Attempt[]; now: number }) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const when = new Date(now)
    when.setHours(12, 0, 0, 0)
    when.setDate(when.getDate() - (6 - index))
    const key = dayKey(when.getTime())
    const rows = attempts.filter((attempt) => dayKey(attempt.at) === key)
    const correct = rows.filter((attempt) => attempt.correct).length
    return {
      key,
      label: WEEKDAYS[when.getDay()] ?? '',
      total: rows.length,
      accuracy: rows.length === 0 ? 0 : correct / rows.length,
    }
  })
  const any = days.some((day) => day.total > 0)

  return (
    <section className="clay chart-card" aria-labelledby="accuracy-heading">
      <div className="section-head">
        <h2 id="accuracy-heading">Accuracy over time</h2>
        <p>Last 7 days on this device.</p>
      </div>
      {any ? (
        <div className="chart" role="img" aria-label={describe(days)}>
          {days.map((day) => (
            <div key={day.key} className="chart-col">
              <div className="chart-track">
                <div
                  className={day.total === 0 ? 'chart-bar empty' : 'chart-bar'}
                  style={{ height: day.total === 0 ? '8%' : `${Math.max(12, Math.round(day.accuracy * 100))}%` }}
                />
              </div>
              <span>{day.label}</span>
              <span className="chart-count">{day.total === 0 ? '—' : `${Math.round(day.accuracy * 100)}%`}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="empty-copy">Accuracy shows up after your first answered question. Placement counts.</p>
      )}
    </section>
  )
}

function describe(days: { label: string; total: number; accuracy: number }[]): string {
  return days
    .map((day) => (day.total === 0 ? `${day.label}: no answers` : `${day.label}: ${Math.round(day.accuracy * 100)} percent`))
    .join(', ')
}
