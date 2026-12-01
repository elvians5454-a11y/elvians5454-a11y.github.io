import { Link } from 'react-router-dom'
import { streakLabel } from '../engine/copy.ts'
import { useLearner } from '../state/context.ts'
import { Logo } from './Logo.tsx'

export function Topbar() {
  const { snapshot } = useLearner()
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <Logo />
        <span>Nimbo</span>
      </Link>
      {snapshot && snapshot.profile.streak > 0 ? (
        <p className="streak-pill">
          <Flame />
          {streakLabel(snapshot.profile.streak)}
        </p>
      ) : (
        <p className="streak-pill quiet">On this device</p>
      )}
    </header>
  )
}

function Flame() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M8 1.2c.4 2.2-1.2 3.2-1.2 5.1 0 .8.4 1.4 1.2 1.7-.2-1.6 1.6-2.2 2.1-4.2.9 1.2 2.4 2.6 2.4 5 0 3-2.2 5.2-4.9 5.2S2.6 12 2.6 8.8c0-2.6 2-4.1 3.2-5.8C6.4 4.2 7.2 3.4 8 1.2Z"
        fill="#ff7a59"
      />
    </svg>
  )
}

export function Footer() {
  return (
    <footer className="site-footer">
      <p>Nimbo for Elvians · lessons that learn with you</p>
      <p>
        <a href="mailto:info@elvians.fi">info@elvians.fi</a>
      </p>
    </footer>
  )
}
