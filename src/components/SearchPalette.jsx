import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { GROUP_CAP } from '../lib/search'
import { useFocusTrap } from '../lib/useFocusTrap'

const NO_GROUPS = new Set()

function groupTotal(group) {
  if (typeof group?.total === 'number') return group.total
  const list = group?.allItems ?? group?.items
  return Array.isArray(list) ? list.length : 0
}

function mergeRanges(ranges) {
  if (!Array.isArray(ranges)) return []
  const sorted = ranges
    .filter((range) => range && range.end > range.start)
    .sort((a, b) => a.start - b.start || b.end - a.end)

  const merged = []
  for (const range of sorted) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end)
    } else {
      merged.push({ ...range })
    }
  }
  return merged
}

function renderHighlighted(text, ranges) {
  const value = text == null ? '' : String(text)
  const safe = mergeRanges(ranges).filter((range) => range.start >= 0 && range.end <= value.length)
  if (safe.length === 0) return value

  const parts = []
  let cursor = 0
  for (const range of safe) {
    if (range.start > cursor) parts.push(value.slice(cursor, range.start))
    parts.push(
      <mark key={`${range.start}-${range.end}`} className="search-mark">
        {value.slice(range.start, range.end)}
      </mark>
    )
    cursor = range.end
  }
  if (cursor < value.length) parts.push(value.slice(cursor))
  return parts
}

export function SearchPalette({
  open,
  onClose,
  groups = [],
  activeIndex = 0,
  onActiveChange,
  onSelect,
  loading = false,
  query,
  onQueryChange,
}) {
  const trapRef = useFocusTrap(open)
  const inputRef = useRef(null)
  const [localQuery, setLocalQuery] = useState(query ?? '')
  const value = query === undefined ? localQuery : query

  // Expansions are scoped to a query+open session: changing the query or
  // reopening the palette derives an empty set without an effect (so every
  // group collapses back to the 8-cap). Bumping a session counter on reopen
  // means a previous expansion can never be restored.
  const [openSession, setOpenSession] = useState({ open, seq: 0 })
  if (openSession.open !== open) {
    setOpenSession({ open, seq: open ? openSession.seq + 1 : openSession.seq })
  }
  const sessionSeq = openSession.open === open ? openSession.seq : open ? openSession.seq + 1 : openSession.seq
  const resetKey = `${sessionSeq}:${value}`
  const [expansionState, setExpansionState] = useState(() => ({ key: resetKey, groups: new Set() }))
  const expandedGroups = expansionState.key === resetKey ? expansionState.groups : NO_GROUPS

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const { renderedGroups, flatEntries, total, matchedGroupCount } = useMemo(() => {
    const entries = []
    const rendered = []
    let sum = 0
    let matched = 0

    for (const group of groups) {
      const groupCount = groupTotal(group)
      sum += groupCount
      if (groupCount > 0) matched += 1
      if (groupCount === 0) continue

      const expanded = expandedGroups.has(group.id)
      const items = Array.isArray(group.items) ? group.items : []
      const allItems = Array.isArray(group.allItems) ? group.allItems : items
      const visibleItems = expanded ? allItems : items.slice(0, GROUP_CAP)
      if (!Array.isArray(visibleItems) || visibleItems.length === 0) continue

      const groupEntries = visibleItems.map((item) => {
        const index = entries.length
        const entry = {
          id: `search-option-${group.id}-${index}`,
          group,
          item,
          index,
        }
        entries.push(entry)
        return entry
      })

      rendered.push({
        group,
        entries: groupEntries,
        total: groupCount,
        expanded,
        allLength: Array.isArray(allItems) ? allItems.length : groupEntries.length,
      })
    }

    return { renderedGroups: rendered, flatEntries: entries, total: sum, matchedGroupCount: matched }
  }, [groups, expandedGroups])

  const length = flatEntries.length
  const numericIndex = Number.isInteger(activeIndex) ? activeIndex : 0
  const safeIndex = length > 0 ? ((numericIndex % length) + length) % length : -1
  const activeEntry = safeIndex >= 0 ? flatEntries[safeIndex] : null
  const activeOptionId = activeEntry?.id

  useEffect(() => {
    if (!open || !activeOptionId) return
    const element = document.getElementById(activeOptionId)
    element?.scrollIntoView?.({ block: 'nearest' })
  }, [open, activeOptionId])

  function moveActive(delta) {
    if (length === 0) return
    const current = safeIndex < 0 ? 0 : safeIndex
    onActiveChange?.((current + delta + length) % length)
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveActive(1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive(-1)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      // Keep the palette's Escape from reaching global drawer/modal handlers.
      event.stopPropagation()
      onClose?.()
      return
    }
    if (event.key === 'Enter') {
      if (!activeEntry) return
      if (event.target?.closest?.('button')) return
      event.preventDefault()
      onSelect?.(activeEntry.item)
    }
  }

  function handleQueryChange(event) {
    const next = event.target.value
    if (query === undefined) setLocalQuery(next)
    onQueryChange?.(next)
  }

  function expandGroup(groupId) {
    setExpansionState((current) => {
      const groups = current.key === resetKey ? new Set(current.groups) : new Set()
      groups.add(groupId)
      return { key: resetKey, groups }
    })
  }

  if (!open) return null

  const trimmedQuery = String(value ?? '').trim()
  const statusText = loading
    ? 'Loading archived records…'
    : `${total} result${total === 1 ? '' : 's'} in ${matchedGroupCount} group${matchedGroupCount === 1 ? '' : 's'}`
  const listboxIds = renderedGroups.map(({ group }) => `search-listbox-${group.id}`)

  return (
    <div
      className="search-palette-backdrop fixed inset-0 z-[60] flex items-start justify-center bg-black/75 p-4 backdrop-blur-sm sm:p-6"
      data-testid="search-palette-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-palette-title"
        className="search-palette modal-animate flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden border hairline-strong rounded-none bg-charcoal"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          onClose?.()
        }}
      >
        <h2 id="search-palette-title" className="sr-only">
          Search
        </h2>

        <div className="flex shrink-0 items-center gap-2 border-b hairline px-4 py-3">
          <Search size={16} aria-hidden="true" className="shrink-0 text-stone" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search"
            aria-autocomplete="list"
            aria-expanded={total > 0}
        aria-controls={total > 0 ? listboxIds.join(' ') : undefined}
        aria-activedescendant={activeOptionId}
        value={value}
        onChange={handleQueryChange}
        onKeyDown={handleKeyDown}
            placeholder="Search customers, consignments, garments…"
            className="min-w-0 flex-1 border-0 bg-transparent font-mono text-sm text-ivory outline-none placeholder:text-stone/50"
          />
          <span className="hidden shrink-0 font-mono text-[10px] uppercase tracking-[0.16em] text-stone sm:inline">
            {loading ? 'Loading archive' : `${total} found`}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="search-palette-close shrink-0 border-0 bg-transparent p-1.5 text-stone transition-colors hover:text-ivory"
          >
            <X size={16} />
          </button>
        </div>

        {/* A scrollable region must be reachable by keyboard (axe
            scrollable-region-focusable); it is not a result option itself. */}
        <div className="min-h-0 flex-1 overflow-y-auto" tabIndex={0} aria-label="Search results">
          {total === 0 ? (
            <p className="m-0 px-4 py-10 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-stone">
              {trimmedQuery ? (
                <>
                  No pieces match “{trimmedQuery}”. Try a name, code, or note.
                </>
              ) : (
                'No pieces to search yet.'
              )}
            </p>
          ) : (
            <div className="py-1">
              {renderedGroups.map(({ group, entries, total: groupCount, expanded, allLength }) => {
                const labelId = `search-group-${group.id}`
                const listboxId = `search-listbox-${group.id}`
                return (
                  <div key={group.id} role="group" aria-labelledby={labelId} className="search-group">
                    <div
                      id={labelId}
                      className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b hairline bg-charcoal/95 px-4 py-2 backdrop-blur-sm"
                    >
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-stone">
                        {String(group.label ?? group.id).toUpperCase()}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums tracking-[0.12em] text-stone">
                        {String(groupCount).padStart(2, '0')}
                      </span>
                    </div>

                    {/* One listbox per group so "Show all" (a button) stays
                        outside the owned-option tree — avoids
                        aria-required-children while keeping visual grouping. */}
                    <div
                      id={listboxId}
                      role="listbox"
                      aria-label={String(group.label ?? group.id)}
                    >
                      {entries.map((entry) => {
                        const { item } = entry
                        const selected = entry.index === safeIndex
                        return (
                          <div
                            key={entry.id}
                            id={entry.id}
                            role="option"
                            aria-selected={selected}
                            className="search-option cursor-pointer border-l-2 border-transparent px-4 py-2.5"
                            onMouseEnter={() => onActiveChange?.(entry.index)}
                            onClick={() => onSelect?.(item)}
                          >
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="min-w-0 truncate text-sm text-ivory">
                                {renderHighlighted(item.primary, item.highlight?.primary)}
                              </span>
                              {item.archived && (
                                <span className="shrink-0 border border-ivory/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-stone">
                                  ARCHIVED
                                </span>
                              )}
                            </div>
                            {item.secondary ? (
                              <span className="mt-0.5 block truncate font-mono text-[11px] text-stone">
                                {renderHighlighted(item.secondary, item.highlight?.secondary)}
                              </span>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>

                    {!expanded && allLength > entries.length ? (
                      <button
                        type="button"
                        onClick={() => expandGroup(group.id)}
                        className="w-full border-0 border-t hairline bg-transparent px-4 py-2 text-left font-mono text-[10px] uppercase tracking-[0.16em] text-stone transition-colors hover:bg-white/5 hover:text-ivory"
                      >
                        Show all {groupCount}
                      </button>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div role="status" aria-live="polite" className="sr-only">
          {statusText}
        </div>
      </div>
    </div>
  )
}
