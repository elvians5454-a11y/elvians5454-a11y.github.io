type MasteryRingProps = {
  value: number
  color: string
}

export function MasteryRing({ value, color }: MasteryRingProps) {
  const radius = 22
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(1, Math.max(0, value))
  const offset = circumference * (1 - clamped)
  const percent = Math.round(clamped * 100)
  return (
    <svg className="mastery-ring" width="68" height="68" viewBox="0 0 64 64" role="img" aria-label={`${percent}% mastery`}>
      <circle cx="32" cy="32" r={radius} fill="rgba(255,255,255,0.7)" stroke="rgba(40,30,70,0.08)" strokeWidth="8" />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 32 32)"
      />
      <text x="32" y="36" textAnchor="middle" fontSize="13" fontWeight="800" fill="#241b3a" fontFamily="Nunito, sans-serif">
        {percent}
      </text>
    </svg>
  )
}
