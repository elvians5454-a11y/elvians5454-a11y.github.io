import { Component, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Dashboard } from './screens/Dashboard.tsx'
import { Lesson } from './screens/Lesson.tsx'
import { Onboarding } from './screens/Onboarding.tsx'
import { Practice } from './screens/Practice.tsx'
import { Tutor } from './screens/Tutor.tsx'
import { useLearner } from './state/context.ts'
import { LearnerProvider } from './state/learner.tsx'
import { Backdrop } from './ui/Backdrop.tsx'
import { ConnectionNote, Footer, Topbar } from './ui/Chrome.tsx'

function Loading() {
  return (
    <section className="clay panel">
      <p className="eyebrow">One moment</p>
      <h1>Warming up Nimbo…</h1>
    </section>
  )
}

function Problem({ message }: { message: string }) {
  const { reset } = useLearner()
  return (
    <section className="clay panel">
      <p className="eyebrow">Saved progress</p>
      <h1>Nimbo couldn’t open your saved progress.</h1>
      <p className="lede">{message}</p>
      <button className="btn btn-primary" type="button" onClick={() => void reset()}>
        Start fresh
      </button>
    </section>
  )
}

function OnboardingGate() {
  const { snapshot, ready, error } = useLearner()
  if (!ready) return <Loading />
  if (error) return <Problem message={error} />
  if (snapshot) return <Navigate to="/" replace />
  return <Onboarding />
}

function RequireLearner() {
  const { snapshot, ready, error } = useLearner()
  if (!ready) return <Loading />
  if (error) return <Problem message={error} />
  if (!snapshot) return <Navigate to="/onboarding" replace />
  return <Outlet />
}

class LessonBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null }

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : 'The lessons could not be read.' }
  }

  render() {
    if (this.state.message) {
      return (
        <section className="clay panel">
          <p className="eyebrow">Lessons</p>
          <h1>Nimbo couldn’t load its lessons.</h1>
          <p className="lede">{this.state.message}</p>
        </section>
      )
    }
    return this.props.children
  }
}

function Shell() {
  return (
    <div className="world">
      <Backdrop />
      <div className="frame">
        <Topbar />
        <ConnectionNote />
        <main id="main">
          <LessonBoundary>
          <Routes>
            <Route path="/onboarding" element={<OnboardingGate />} />
            <Route element={<RequireLearner />}>
              <Route path="/" element={<Tutor />} />
              <Route path="/learn" element={<Dashboard />} />
              <Route path="/lesson/:subjectId/:skillId" element={<Lesson />} />
              <Route path="/practice/:subjectId/:skillId" element={<Practice />} />
              <Route path="/tutor" element={<Navigate to="/" replace />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </LessonBoundary>
        </main>
        <Footer />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <LearnerProvider>
      <Shell />
    </LearnerProvider>
  )
}
