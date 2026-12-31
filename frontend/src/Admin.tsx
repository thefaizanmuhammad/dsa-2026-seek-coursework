import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react'
import App from './App'
import { api, unlock, lock, message } from './api'
import './admin.css'

const idleLimit = 15 * 60 * 1000
function signOut() {
  lock()
  window.location.replace('/admin')
}

export default function Admin() {
  const [state, setState] = useState<
    'checking' | 'unavailable' | 'locked' | 'verifying' | 'unlocked'
  >('checking')
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => {
    document.title = 'Library admin · Seek'
    document.documentElement.dataset.theme =
      localStorage.getItem('seek-theme') === 'dark' ? 'dark' : 'light'
    const controller = new AbortController()
    api<{ readOnly: boolean }>('access', 'GET', undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setState(data.readOnly === false ? 'locked' : 'unavailable')
      })
      .catch(() => {
        if (!controller.signal.aborted) setState('unavailable')
      })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (state !== 'unlocked') return
    let last = Date.now()
    let timer = window.setTimeout(signOut, idleLimit)
    function activity() {
      if (Date.now() - last >= idleLimit) {
        signOut()
        return
      }
      last = Date.now()
      clearTimeout(timer)
      timer = window.setTimeout(signOut, idleLimit)
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) signOut()
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    for (const event of events)
      window.addEventListener(event, activity, { capture: true, passive: true })
    window.addEventListener('pagehide', lock)
    window.addEventListener('pageshow', restore)
    return () => {
      clearTimeout(timer)
      for (const event of events)
        window.removeEventListener(event, activity, true)
      window.removeEventListener('pagehide', lock)
      window.removeEventListener('pageshow', restore)
    }
  }, [state])
  async function verify(file: File) {
    setState('verifying')
    setError('')
    try {
      if (file.size > 128 || !file.name.toLowerCase().endsWith('.key'))
        throw Error('Select your SEEK owner.key file.')
      await unlock((await file.text()).trim())
      setState('unlocked')
    } catch (e) {
      lock()
      setError(message(e))
      setState('locked')
    }
  }
  if (state === 'unlocked') return <App signOut={signOut} />
  return (
    <main className="adminPage">
      <div className="adminTop">
        <a className="brand" href="/">
          <img src="/seek.svg" alt="" />
          Seek
        </a>
        <a className="textAction" href="/">
          <ArrowLeft size={16} />
          Back to library
        </a>
      </div>
      <section className="adminPanel" aria-labelledby="adminTitle">
        <div className="adminArt" aria-hidden="true" />
        <div className="adminBody">
          <h1 id="adminTitle">Library admin</h1>
          {state === 'checking' ? (
            <p role="status">Checking access…</p>
          ) : state === 'unavailable' ? (
            <p role="alert">Administration is unavailable on this server.</p>
          ) : (
            <>
              <p>
                Use your private key file to manage documents and saved items on
                this computer.
              </p>
              <input
                hidden
                type="file"
                aria-label="Owner key file"
                ref={picker}
                accept=".key"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void verify(file)
                }}
              />
              <button
                className="primary"
                disabled={state === 'verifying'}
                onClick={() => picker.current?.click()}
              >
                <KeyRound size={18} />
                {state === 'verifying' ? 'Verifying…' : 'Choose key file'}
              </button>
              {error && <p role="alert">{error}</p>}
              <details>
                <summary>Where is my key?</summary>
                <p>
                  On Windows, open <code>%LOCALAPPDATA%\\SEEK</code> in File
                  Explorer and choose <strong>owner.key</strong>. Keep this file
                  private.
                </p>
              </details>
            </>
          )}
        </div>
        <div className="adminNote">
          <ShieldCheck size={18} />
          Locks on reload or after 15 minutes of inactivity.
        </div>
      </section>
    </main>
  )
}
