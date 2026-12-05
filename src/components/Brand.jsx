import { useEffect, useRef, useState } from 'react'
import { loadBrand, saveBrand } from '../lib/brand'

export function Brand() {
  const [name, setName] = useState(loadBrand)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const inputRef = useRef(null)

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editing])

  function commit() {
    const next = draft.trim()
    if (next) {
      setName(next)
      saveBrand(next)
    } else {
      setDraft(name)
    }
    setEditing(false)
  }

  function onKeyDown(e) {
    if (e.key === 'Enter') commit()
    if (e.key === 'Escape') {
      setDraft(name)
      setEditing(false)
    }
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        aria-label="Brand name"
        className="w-auto min-w-[10ch] max-w-full font-editorial text-4xl sm:text-[42px] leading-none tracking-tight text-ivory font-medium bg-transparent border-b border-terracotta/60 outline-none px-0 py-0"
      />
    )
  }

  return (
    <h1 className="m-0">
      <button
        type="button"
        onClick={() => {
          setDraft(name)
          setEditing(true)
        }}
        title="Click to rename"
        aria-label={`Brand name: ${name}. Click to edit`}
        className="bg-transparent border-0 p-0 text-left font-editorial text-4xl sm:text-[42px] leading-none tracking-tight text-ivory font-medium hover:text-ivory/85 transition-colors"
      >
        {name}
      </button>
    </h1>
  )
}
