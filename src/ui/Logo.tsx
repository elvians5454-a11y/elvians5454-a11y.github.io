import { useId } from 'react'

export function Logo({ size = 44 }: { size?: number }) {
  const id = useId().replace(/:/g, '')
  const sun = `${id}-sun`
  const cloud = `${id}-cloud`
  const mint = `${id}-mint`
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 72 72" aria-hidden="true">
      <defs>
        <radialGradient id={sun} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#fff6ea" />
          <stop offset="48%" stopColor="#ffd0a8" />
          <stop offset="100%" stopColor="#ff8a62" />
        </radialGradient>
        <radialGradient id={cloud} cx="32%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="42%" stopColor="#e4dcff" />
          <stop offset="100%" stopColor="#7d72f2" />
        </radialGradient>
        <radialGradient id={mint} cx="30%" cy="30%" r="78%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="46%" stopColor="#d8ffef" />
          <stop offset="100%" stopColor="#3ecf9a" />
        </radialGradient>
      </defs>
      <ellipse cx="36" cy="62" rx="20" ry="5" fill="#c9bdf0" opacity="0.55" />
      <circle cx="50" cy="26" r="11" fill={`url(#${sun})`} />
      <circle cx="24" cy="38" r="13" fill={`url(#${cloud})`} />
      <circle cx="40" cy="32" r="15" fill={`url(#${mint})`} />
      <circle cx="52" cy="42" r="10" fill={`url(#${cloud})`} />
      <ellipse cx="36" cy="46" rx="20" ry="13" fill={`url(#${cloud})`} />
      <ellipse cx="30" cy="34" rx="5" ry="3" fill="#ffffff" opacity="0.9" />
    </svg>
  )
}
