import { extract } from './importFile'
import Picker from './Picker'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Pencil, Trash2, Upload, X } from 'lucide-react'
import { api, download, message, type Doc } from './api'
type Props = {
  owner: boolean
  doc?: Doc
  docs: Doc[]
  open: (id: number | null) => void
  reload: (id?: number) => Promise<void>
}
export default function Reader({ doc, docs, open, reload, owner }: Props) {
  const [attachment, attach] = useState<File>()
  const [queue, setQueue] = useState<File[]>([])
  const [progress, setProgress] = useState('')
  const stop = useRef(false)
  const [auto, setAuto] = useState(false)
  const [added, setAdded] = useState<Doc[]>([])
  const choices = Array.from(
    new Map(
      [...(doc?.outgoing ?? []), ...added, ...docs]
        .filter((d) => d.id !== doc?.id)
        .map((d) => [d.id, d]),
    ).values(),
  )
  const dialog = useRef<HTMLDialogElement>(null)
  const [editing, edit] = useState(!doc)
  const [confirming, confirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState(doc?.title ?? '')
  const [body, setBody] = useState(doc?.body ?? '')
  const [links, setLinks] = useState(doc?.links ?? [])
  const [error, setError] = useState('')
  async function closeReader() {
    const panel = dialog.current
    if (!panel || panel.classList.contains('leaving')) return
    panel.classList.add('leaving')
    panel.inert = true
    await Promise.allSettled(
      panel.getAnimations().map((animation) => animation.finished),
    )
    if (panel.isConnected) open(null)
  }
  async function importMany() {
    stop.current = false
    setBusy(true)
    setError('')
    const retry: File[] = []
    let firstError = ''
    for (let i = 0; i < queue.length; i++) {
      if (stop.current) {
        retry.push(...queue.slice(i))
        break
      }
      const file = queue[i]
      setProgress(i + 1 + ' / ' + queue.length + ' · ' + file.name)
      try {
        const body = await extract(file)
        const form = new FormData()
        form.append(
          'data',
          JSON.stringify({
            title: file.name.replace(/\.[^.]+$/, ''),
            body,
            links: [],
            filename: file.name,
          }),
        )
        form.append('original', file)
        await api('documents', 'POST', form)
      } catch (e) {
        firstError ||= file.name + ' · ' + message(e)
        retry.push(file)
        if (e instanceof TypeError) {
          retry.push(...queue.slice(i + 1))
          break
        }
      }
    }
    setProgress('')
    setBusy(false)
    setQueue(retry)
    await reload()
    if (!retry.length) void closeReader()
    else
      setError(
        queue.length -
          retry.length +
          ' added. ' +
          retry.length +
          ' remaining. ' +
          firstError,
      )
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  async function submit(remove = false) {
    setBusy(true)
    setError('')
    try {
      const fields = {
        title: title.trim(),
        body: body.trim(),
        links,
        autoLink: auto,
        filename: attachment?.name,
      }
      const form = new FormData()
      if (attachment) {
        form.append('data', JSON.stringify(fields))
        form.append('original', attachment)
      }
      await api(
        doc ? 'documents/' + doc.id : 'documents',
        remove ? 'DELETE' : doc ? 'PUT' : 'POST',
        remove ? undefined : attachment ? form : fields,
      )
      await reload(remove ? undefined : doc?.id)
      if (!doc || remove) void closeReader()
      else {
        attach(undefined)
        setAuto(false)
        edit(false)
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  async function importText(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      const text = await extract(file)
      setBody(text)
      attach(file)
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''))
      setError('')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="readerTitle"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) void closeReader()
      }}
    >
      <div className="toolbar">
        <h2 id="readerTitle">
          {editing ? (doc ? 'Edit document' : 'Add document') : doc?.title}
        </h2>
        <button aria-label="Close" disabled={busy} onClick={closeReader}>
          <X />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {queue.length ? (
        <section>
          <h3>{queue.length} files selected</h3>
          <p>
            Each file becomes a separate note. The filename becomes its title.
            Imported files stay saved if you stop.
          </p>
          <div className="checks">
            {queue.slice(0, 30).map((file, i) => (
              <p key={i}>{file.name}</p>
            ))}
          </div>
          <p role="status">{progress}</p>
          <div className="actions">
            {busy ? (
              <button
                onClick={() => {
                  stop.current = true
                }}
              >
                Stop after this file
              </button>
            ) : (
              <>
                <button
                  onClick={() => {
                    setQueue([])
                    setError('')
                  }}
                >
                  Back
                </button>
                <button className="primary" onClick={importMany}>
                  Import files
                </button>
              </>
            )}
          </div>
        </section>
      ) : editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <label>
            Title
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={240}
            />
          </label>
          <label>
            Document text
            <textarea
              required
              rows={7}
              maxLength={2000000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <label className="upload">
            <Upload size={16} />
            {busy
              ? 'Working…'
              : (attachment?.name ??
                'Import PDF, Word (.docx), TXT or Markdown')}
            <input
              type="file"
              multiple={!doc && !body && !title}
              disabled={busy}
              accept=".txt,.md,.pdf,.docx"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 1)
                  setQueue(Array.from(e.target.files))
                else importText(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {!doc && !title && !body && (
            <p>Select multiple files to import a collection.</p>
          )}
          {
            <fieldset>
              <legend>Links to other documents</legend>
              <label>
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={(e) => setAuto(e.target.checked)}
                />
                Automatically link up to 3 notes with matching title terms
              </label>
              <Picker
                exclude={[...links, doc?.id ?? 0]}
                choose={(d) => {
                  setAdded([d, ...added])
                  setLinks([...links, d.id])
                }}
              />
              <div className="checks">
                {choices.map((d) => (
                  <label key={d.id}>
                    <input
                      type="checkbox"
                      checked={links.includes(d.id)}
                      onChange={(e) =>
                        setLinks(
                          e.target.checked
                            ? [...links, d.id]
                            : links.filter((id) => id !== d.id),
                        )
                      }
                    />
                    {d.title}
                  </label>
                ))}
              </div>
            </fieldset>
          }
          <div className="actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!doc) return void closeReader()
                setTitle(doc.title)
                setBody(doc.body)
                setLinks(doc.links)
                attach(undefined)
                setAuto(false)
                setError('')
                edit(false)
              }}
            >
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              {doc ? 'Save changes' : 'Add to library'}
            </button>
          </div>
        </form>
      ) : (
        doc && (
          <>
            <div className="meta">
              {doc.body.split(/\s+/).length} words
              <span />
              PageRank {(doc.rank * 100).toFixed(2)}%
            </div>
            {owner && doc.filename && (
              <button
                className="download"
                onClick={() => download(doc).catch((e) => setError(message(e)))}
              >
                Download original · {doc.filename}
              </button>
            )}
            <div className="prose">{doc.body}</div>
            {['Links to', 'Linked from', 'Related by topic'].map((label, i) => {
              const list = [doc.outgoing, doc.incoming, doc.related][i] ?? []
              return (
                list.length > 0 && (
                  <section className="related" key={label}>
                    <strong>{label}</strong>
                    {list.map((d) => (
                      <button key={d.id} onClick={() => open(d.id)}>
                        {d.title}
                        <ArrowUpRight size={15} />
                      </button>
                    ))}
                  </section>
                )
              )
            })}
            {owner &&
              (confirming ? (
                <>
                  <p>Delete this document and remove all links to it?</p>
                  <div className="actions">
                    <button onClick={() => confirm(false)}>Cancel</button>
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() => submit(true)}
                    >
                      Delete permanently
                    </button>
                  </div>
                </>
              ) : (
                <div className="actions">
                  <button className="danger" onClick={() => confirm(true)}>
                    <Trash2 size={16} />
                    Delete
                  </button>
                  <button
                    className="primary"
                    onClick={() => {
                      setTitle(doc.title)
                      setBody(doc.body)
                      setLinks(doc.links)
                      edit(true)
                    }}
                  >
                    <Pencil size={16} />
                    Edit document
                  </button>
                </div>
              ))}
          </>
        )
      )}
    </dialog>
  )
}
