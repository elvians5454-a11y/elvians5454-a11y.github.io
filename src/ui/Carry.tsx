import { useEffect, useId, useState, type ChangeEvent } from 'react'
import { fileNameFor, packSnapshot, unpackSnapshot } from '../data/portable.ts'
import type { Snapshot } from '../model.ts'
import { useLearner } from '../state/context.ts'

type InstallEvent = Event & { prompt: () => Promise<void> }

export function Carry() {
  const { snapshot, saveSnapshot } = useLearner()
  const [message, setMessage] = useState<string | null>(null)
  const [incoming, setIncoming] = useState<Snapshot | null>(null)
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null)
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches)
  const fileId = useId()

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as InstallEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setInstallEvent(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!snapshot) return null

  async function saveCopy() {
    const file = new File([packSnapshot(snapshot!, Date.now())], fileNameFor(snapshot!), { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Nimbo progress' })
        setMessage('Shared. Open that file on another device and bring it in there.')
        return
      } catch {
        // Fall through to a download if the share sheet was dismissed or rejected.
      }
    }
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    URL.revokeObjectURL(url)
    setMessage('Saved a copy. Move that file to a phone or another computer, then bring it in.')
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      setIncoming(unpackSnapshot(await file.text()))
      setMessage(null)
    } catch (reason: unknown) {
      setIncoming(null)
      setMessage(reason instanceof Error ? reason.message : 'Could not read that file')
    }
  }

  return (
    <section className="clay carry-card" aria-labelledby="carry-heading">
      <div className="section-head">
        <h2 id="carry-heading">Keep learning everywhere</h2>
      </div>
      <p className="lede">
        {installed
          ? 'Nimbo is installed on this device, so lessons open offline.'
          : 'Lessons are already on this device. Install Nimbo, or carry your progress to another one.'}
      </p>
      <div className="row-actions">
        {installEvent && !installed ? (
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              void installEvent.prompt().then(() => setInstallEvent(null))
            }}
          >
            Install Nimbo
          </button>
        ) : null}
        <button className="btn btn-ghost" type="button" onClick={() => void saveCopy()}>
          Save a copy
        </button>
        <label className="btn btn-ghost" htmlFor={fileId}>
          Bring in a file
        </label>
        <input id={fileId} className="file-input" type="file" accept="application/json,.json" onChange={(event) => void onFile(event)} />
      </div>
      {!installed && !installEvent ? (
        <p className="skill-note">On a phone, add Nimbo to your home screen. It keeps working when the connection drops.</p>
      ) : null}
      {message ? <p className="resume-note">{message}</p> : null}
      {incoming ? (
        <div className="confirm-reset">
          <p>
            Replace this device with {incoming.profile.name}&apos;s progress ({incoming.attempts.length} answers)?
          </p>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              void saveSnapshot(incoming).then(() => {
                setIncoming(null)
                setMessage(`Now learning as ${incoming.profile.name}.`)
              })
            }}
          >
            Use this file
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setIncoming(null)}>
            Cancel
          </button>
        </div>
      ) : null}
    </section>
  )
}
