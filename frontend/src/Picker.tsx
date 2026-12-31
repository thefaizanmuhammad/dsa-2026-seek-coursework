import { useState, useEffect } from 'react'
import { api, type Doc, message } from './api'
export default function Picker({
  choose,
  exclude = [],
}: {
  choose: (d: Doc) => void
  exclude?: number[]
}) {
  const [term, setTerm] = useState('')
  const [rows, setRows] = useState<Doc[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    if (!term) return
    const controller = new AbortController()
    const timer = setTimeout(
      () =>
        api<Doc[]>(
          'documents?limit=24&filter=' + encodeURIComponent(term),
          'GET',
          undefined,
          controller.signal,
        )
          .then((data) => {
            setRows(data)
            setError('')
          })
          .catch((e) => {
            if (!controller.signal.aborted) setError(message(e))
          }),
      180,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term])
  return (
    <div className="picker">
      <input
        type="search"
        aria-label="Find by title or ID"
        maxLength={120}
        placeholder="Find by title or ID"
        value={term}
        onChange={(e) => {
          setTerm(e.target.value)
          setRows([])
        }}
      />
      {term && (
        <div>
          {error ||
            rows
              .filter((d) => !exclude.includes(d.id))
              .map((d) => (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => {
                    choose(d)
                    setTerm('')
                    setRows([])
                  }}
                >
                  #{d.id} {d.title}
                </button>
              ))}
        </div>
      )}
    </div>
  )
}
