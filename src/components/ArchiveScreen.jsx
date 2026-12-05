import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatShortDate } from '../lib/dates'

const labelClass =
  'block text-[10px] font-mono uppercase tracking-[0.18em] text-stone mb-1.5'
const fieldClass =
  'w-full rounded-none bg-obsidian/60 border hairline px-2.5 py-2 text-xs text-ivory placeholder:text-stone/50 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-terracotta'
const metaLabelClass = 'text-[10px] font-mono uppercase tracking-[0.18em] text-stone'
const primaryAction =
  'inline-flex items-center justify-center rounded-none border border-ivory bg-ivory px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] text-obsidian hover:bg-transparent hover:text-ivory transition-colors disabled:opacity-60'
const secondaryAction =
  'inline-flex items-center justify-center rounded-none border hairline bg-transparent px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] text-terracotta hover:text-ivory hover:border-terracotta/60 transition-colors disabled:opacity-60'

function datePart(value) {
  return value ? String(value).slice(0, 10) : ''
}

function shortDate(value) {
  const day = datePart(value)
  return day ? formatShortDate(day) : '—'
}

function searchText(consignment) {
  const orders = consignment.orders ?? []
  return [
    consignment.customer,
    consignment.id,
    consignment.consignmentText,
    ...orders.flatMap((o) => [o.title, o.note]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

export function ArchiveScreen({ loadArchived, onOpen, onRestore, onLoaded, reloadToken = 0 }) {
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('loading')
  const [text, setText] = useState('')
  const [customer, setCustomer] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [restoringId, setRestoringId] = useState(null)

  const loadRef = useRef(loadArchived)
  const loadedRef = useRef(onLoaded)
  useEffect(() => {
    loadRef.current = loadArchived
    loadedRef.current = onLoaded
  })

  const load = useCallback(() => {
    let cancelled = false
    Promise.resolve(loadRef.current?.())
      .then((list) => {
        if (cancelled) return
        const data = Array.isArray(list) ? list : []
        setRows(data)
        setStatus('ready')
        loadedRef.current?.(data.length)
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => load(), [load, reloadToken])

  function retry() {
    setStatus('loading')
    load()
  }

  const customers = useMemo(
    () => [...new Set(rows.map((c) => c.customer).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rows]
  )

  const filtered = useMemo(() => {
    const query = text.trim().toLowerCase()
    return rows.filter((c) => {
      if (query && !searchText(c).includes(query)) return false
      if (customer && c.customer !== customer) return false
      const archived = datePart(c.archivedAt)
      if (fromDate && (!archived || archived < fromDate)) return false
      if (toDate && (!archived || archived > toDate)) return false
      return true
    })
  }, [rows, text, customer, fromDate, toDate])

  function clearFilters() {
    setText('')
    setCustomer('')
    setFromDate('')
    setToDate('')
  }

  async function restore(consignment) {
    setRestoringId(consignment.id)
    let result
    try {
      result = await onRestore?.(consignment.id)
    } catch {
      result = false
    }
    if (result !== false) {
      setRows((prev) => prev.filter((r) => r.id !== consignment.id))
    }
    setRestoringId(null)
  }

  const hasFilters = Boolean(text.trim() || customer || fromDate || toDate)

  return (
    <section className="archive-screen" aria-labelledby="archive-heading">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b hairline pb-3">
        <div>
          <p className="m-0 text-[10px] font-mono uppercase tracking-[0.28em] text-stone">
            Cat. 02 / Archive / Retired batches
          </p>
          <h2
            id="archive-heading"
            className="m-0 mt-1 font-editorial text-2xl text-ivory font-medium"
          >
            Archive
          </h2>
        </div>
        <p className="m-0 text-[11px] font-mono uppercase tracking-[0.16em] text-stone">
          {filtered.length} of {rows.length} records
        </p>
      </div>

      {status === 'loading' && (
        <p
          role="status"
          data-testid="archive-loading"
          className="py-20 text-center text-xs font-mono uppercase tracking-[0.2em] text-stone"
        >
          Opening the archive…
        </p>
      )}

      {status === 'error' && (
        <div
          role="alert"
          className="mt-6 border hairline bg-charcoal/70 px-4 py-5 rounded-none text-center"
        >
          <p className="m-0 text-sm text-ivory">Could not load the archive.</p>
          <p className="mt-1 text-xs text-stone">Check the connection and try again.</p>
          <button type="button" onClick={retry} className={`${secondaryAction} mt-3`}>
            Try again
          </button>
        </div>
      )}

      {status === 'ready' && (
        <>
          {rows.length === 0 ? (
            <div
              data-testid="archive-empty"
              className="mt-6 py-20 text-center border hairline bg-charcoal/50 rounded-none"
            >
              <p className="m-0 font-editorial text-xl italic text-ivory/80">
                The archive is empty — finished work lands here after you archive it.
              </p>
              <p className="mt-1.5 text-xs text-stone">
                Archive a ready consignment from the board and it will appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="search">
                <div>
                  <label htmlFor="archive-search" className={labelClass}>
                    Search archive
                  </label>
                  <input
                    id="archive-search"
                    type="search"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Customer, #id, garment, notes"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="archive-customer" className={labelClass}>
                    Customer
                  </label>
                  <select
                    id="archive-customer"
                    value={customer}
                    onChange={(e) => setCustomer(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">All customers</option>
                    {customers.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="archive-from" className={labelClass}>
                    Archived from
                  </label>
                  <input
                    id="archive-from"
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="archive-to" className={labelClass}>
                    Archived to
                  </label>
                  <input
                    id="archive-to"
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className={fieldClass}
                  />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="m-0 text-[11px] font-mono text-stone" role="status">
                  {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasFilters}
                  className="rounded-none border-0 bg-transparent p-0 text-[11px] font-mono uppercase tracking-[0.12em] text-stone hover:text-ivory transition-colors disabled:opacity-40"
                >
                  Clear filters
                </button>
              </div>

              {filtered.length === 0 ? (
                <div
                  data-testid="archive-filtered-empty"
                  className="mt-4 py-16 text-center border hairline bg-charcoal/50 rounded-none"
                >
                  <p className="m-0 font-editorial text-lg italic text-ivory/80">
                    No archived consignments match these filters.
                  </p>
                  <button type="button" onClick={clearFilters} className={`${secondaryAction} mt-4`}>
                    Clear filters
                  </button>
                </div>
              ) : (
                <ul role="list" className="mt-4 m-0 list-none space-y-3 p-0">
                  {filtered.map((c) => {
                    const pieces = c.orders?.length ?? 0
                    const restoring = restoringId === c.id
                    return (
                      <li
                        key={c.id}
                        data-testid={`archive-row-${c.id}`}
                        className="archive-row rounded-none border hairline border-l-2 border-l-ivory bg-charcoal/80 p-3.5 sm:p-4"
                      >
                        <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr_1fr_auto] lg:items-center">
                          <div>
                            <span className={`${metaLabelClass} block`}>#{c.id}</span>
                            <h3 className="m-0 mt-0.5 font-editorial text-xl font-medium text-ivory">
                              {c.customer}
                            </h3>
                            <p className="m-0 mt-1 text-[11px] font-mono uppercase tracking-[0.12em] text-stone">
                              {pieces} {pieces === 1 ? 'piece' : 'pieces'} · Batch{' '}
                              {shortDate(c.deadline)}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <span className={`${metaLabelClass} block`}>Ready</span>
                              <span className="mt-0.5 block text-xs text-ivory">
                                {shortDate(c.readyAt)}
                              </span>
                            </div>
                            <div>
                              <span className={`${metaLabelClass} block`}>Archived</span>
                              <span className="mt-0.5 block text-xs text-ivory">
                                {shortDate(c.archivedAt)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {(c.orders ?? []).slice(0, 3).map((o) => (
                              <span
                                key={o.id}
                                className="inline-flex items-center gap-1.5 rounded-none border hairline bg-elevated px-2 py-1 text-[11px] text-ivory/85"
                              >
                                <span
                                  className={`h-1.5 w-1.5 ${
                                    o.status === 'FINISHED' ? 'bg-sage' : 'bg-slateMuted'
                                  }`}
                                  aria-hidden="true"
                                />
                                {o.title}
                              </span>
                            ))}
                            {pieces > 3 && (
                              <span className="text-[11px] font-mono text-stone">
                                +{pieces - 3} more
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                            <button
                              type="button"
                              onClick={() => onOpen?.(c.id)}
                              className={secondaryAction}
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={() => restore(c)}
                              disabled={restoring}
                              className={primaryAction}
                            >
                              {restoring ? 'Restoring…' : 'Restore to active'}
                            </button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
