import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Brand } from './components/Brand'
import { Board } from './components/Board'
import { EmptyState } from './components/EmptyState'
import { InstallButton } from './components/InstallButton'
import { KpiStrip } from './components/KpiStrip'
import { OfflineBadge } from './components/OfflineBadge'
import { ThemeToggle } from './components/ThemeToggle'
import { ToastStack } from './components/Toast'
import { UnassignedStrip } from './components/UnassignedStrip'
import { getFixtures } from './fixtures/consignments'
import * as api from './lib/api'
import {
  ARCHIVE_PAGE_SIZE,
  appendUniqueRows,
  nextArchivePage,
  normalizeArchivePage,
  paginateArchiveList,
} from './lib/archivePaging'
import { matchCustomer, normalizeName } from './lib/customers'
import { canUsePocketBase, pb } from './pocketbase'
import { canArchive, nextReadyAt } from './lib/lifecycle'
import { applySWUpdate, onSWUpdate } from './lib/pwa'
import {
  createOptimisticIds,
  shouldApplyEvent,
  subscribeConsignments,
  subscribeOrders,
  subscribeReconnect,
} from './lib/realtime'
import { resolveArchivedConsignment, resolveTarget, searchAll } from './lib/search'
import { filterAndSort, getConsignmentStats, getKpiSummary } from './lib/stats'
import { stepStatus } from './lib/status'

// R2 perf: overlays and the archive are split out of the initial bundle. They
// mount only on user action, so a null fallback never shifts the board layout.
function lazyComponent(loader, name) {
  return lazy(() => loader().then((module) => ({ default: module[name] })))
}

const ArchiveScreen = lazyComponent(() => import('./components/ArchiveScreen'), 'ArchiveScreen')
const AttachOrderModal = lazyComponent(
  () => import('./components/AttachOrderModal'),
  'AttachOrderModal'
)
const CreateModal = lazyComponent(() => import('./components/CreateModal'), 'CreateModal')
const DetailDrawer = lazyComponent(() => import('./components/DetailDrawer'), 'DetailDrawer')
const OrderModal = lazyComponent(() => import('./components/OrderModal'), 'OrderModal')
const SearchPalette = lazyComponent(() => import('./components/SearchPalette'), 'SearchPalette')

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'due_soon', label: 'Due Soon' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'ready', label: 'Ready for Pickup' },
]

// R-040: board sort. Newest first is the default; the choice persists locally
// and never triggers a refetch — the visible list is re-sorted in memory.
const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest first' },
  { id: 'due-date', label: 'Due date first' },
  { id: 'customer', label: 'Customer A–Z' },
]
const SORT_STORAGE_KEY = 'docket.boardSort'
const DEFAULT_SORT = 'newest'

function loadBoardSort() {
  try {
    const stored = localStorage.getItem(SORT_STORAGE_KEY)
    return SORT_OPTIONS.some((option) => option.id === stored) ? stored : DEFAULT_SORT
  } catch {
    return DEFAULT_SORT
  }
}

const pillBase =
  'px-3.5 py-1.5 rounded-full text-xs font-medium transition-all border cursor-pointer'
const pillActive = 'bg-ivory text-obsidian border-ivory shadow-sm'
const pillIdle = 'bg-charcoal text-stone border-white/[0.08] hover:text-ivory hover:border-white/20'

function todayLabel() {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

const pbConfigured = canUsePocketBase()
const useFixtures = !pbConfigured && import.meta.env.DEV

function localId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
}

// Search runs over whatever the app already holds. Customer records come from
// loaded PocketBase customers (fetched once on first palette open) plus the
// fixtures session store; consignments supply a name-only fallback so legacy
// records without a `customerRecord` still appear.
function derivedCustomerEntries(consignments, localCustomers = [], records = []) {
  const map = new Map()

  function add(entry) {
    if (!entry?.id || !entry.name) return
    map.set(entry.id, { ...map.get(entry.id), ...entry })
  }

  for (const consignment of consignments) {
    if (!consignment?.customer) continue
    const recordId = consignment.customerRecord || null
    add({
      id: recordId || `name:${normalizeName(consignment.customer)}`,
      recordId,
      name: consignment.customer,
      phone: '',
      profileText: consignment.profileText ?? '',
      updated: consignment.updated,
    })
  }

  for (const customer of [...localCustomers, ...records]) {
    if (!customer?.name) continue
    add({
      id: customer.id || `name:${normalizeName(customer.name)}`,
      recordId: customer.id ?? null,
      name: customer.name,
      phone: customer.phone ?? '',
      profileText: customer.profileText ?? '',
      updated: customer.updated,
    })
  }

  return [...map.values()]
}

// Captions live on detail-loaded orders. Merge any cached detail into the board
// copy so garment search sees them once a drawer has been opened, without
// refetching per keystroke.
function mergeSearchConsignments(active, archived, details) {
  const map = new Map()
  for (const consignment of active) map.set(consignment.id, consignment)
  for (const consignment of archived) map.set(consignment.id, consignment)

  return [...map.values()].map((consignment) => {
    const detail = details.get(consignment.id)
    if (!detail) return consignment
    return {
      ...consignment,
      profileText: detail.profileText ?? consignment.profileText,
      consignmentText: detail.consignmentText ?? consignment.consignmentText,
      orders: detail.orders ?? consignment.orders,
    }
  })
}

export default function App() {
  const [consignments, setConsignments] = useState(() => (useFixtures ? getFixtures() : []))
  const [unassigned, setUnassigned] = useState([])
  const [loaded, setLoaded] = useState(!pbConfigured)
  const [view, setView] = useState('board')
  const [archivedCount, setArchivedCount] = useState(null)
  const [archiveReload, setArchiveReload] = useState(0)
  const [filter, setFilter] = useState('all')
  const [boardSort, setBoardSort] = useState(loadBoardSort)
  const [collapsedIds, setCollapsedIds] = useState(() => new Set())
  const [drag, setDrag] = useState(null)
  const [overZone, setOverZone] = useState(null)
  const [toasts, setToasts] = useState([])
  const [createOpen, setCreateOpen] = useState(false)
  const [orderOpen, setOrderOpen] = useState(false)
  const [attachTarget, setAttachTarget] = useState(null)
  const [drawerId, setDrawerId] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [searchActive, setSearchActive] = useState(0)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchArchived, setSearchArchived] = useState([])
  // Pages fetched on demand to extend the palette beyond the loaded archive
  // pages. Kept separate from `searchArchived` so a deep-link still resolves
  // the result by id (the page itself is not part of the archive pager).
  const [searchExtended, setSearchExtended] = useState([])
  const [searchCustomerRecords, setSearchCustomerRecords] = useState([])
  const [detailCache, setDetailCache] = useState(() => new Map())
  const [highlightOrderId, setHighlightOrderId] = useState(null)
  const [createInitial, setCreateInitial] = useState(null)
  const [detailRefresh, setDetailRefresh] = useState(0)
  const [archiveRealtimeEvent, setArchiveRealtimeEvent] = useState(null)
  // Own writes register their ids here so the matching realtime echo is ignored.
  const [optimisticIds] = useState(() => createOptimisticIds())
  const dragRef = useRef(null)
  const localCustomers = useRef([])
  const archiveCache = useRef([])
  const searchLoadedRef = useRef(false)
  const searchExtendTermRef = useRef(null)
  const highlightTimerRef = useRef(null)
  const updateToastShown = useRef(false)
  const toastId = useRef(0)
  const toastTimers = useRef(new Map())
  const viewRef = useRef(view)
  const drawerIdRef = useRef(drawerId)
  const realtimeSeq = useRef(0)
  // R-038: view swaps must not start subscribing before the previous SDK
  // teardown completes. `subscribeConsignments` serializes the swap internally;
  // this ref records the teardown promise for the next mount/effect.
  const realtimeTeardown = useRef(Promise.resolve())

  useEffect(() => {
    viewRef.current = view
  }, [view])

  useEffect(() => {
    drawerIdRef.current = drawerId
  }, [drawerId])

  useEffect(() => {
    const timers = toastTimers.current
    return () => {
      timers.forEach(clearTimeout)
      timers.clear()
    }
  }, [])

  useEffect(() => () => {
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
  }, [])

  // 200 ms input debounce; matching itself is client-side and cheap.
  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(searchQuery), 200)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Lazy first-open load: archived consignments + customer records (for phone
  // matching). Both are reused for subsequent opens; a failure degrades to the
  // data already in memory rather than blocking search.
  useEffect(() => {
    if (!searchOpen || !pbConfigured || searchLoadedRef.current) return
    searchLoadedRef.current = true
    setSearchLoading(true)

    const loadArchived =
      typeof api.listArchivedConsignments === 'function'
        ? Promise.resolve(
            api.listArchivedConsignments({ page: 1, perPage: ARCHIVE_PAGE_SIZE })
          ).catch(() => null)
        : Promise.resolve(null)
    const loadCustomers =
      typeof api.listCustomers === 'function'
        ? Promise.resolve(api.listCustomers()).catch(() => [])
        : Promise.resolve([])

    Promise.all([loadArchived, loadCustomers])
      .then(([archived, customers]) => {
        const firstPage = normalizeArchivePage(archived, { page: 1, perPage: ARCHIVE_PAGE_SIZE })
        // Merge so pages already loaded through the Archive view survive a
        // palette open (search covers every loaded archive page).
        setSearchArchived((prev) => appendUniqueRows(prev, firstPage.items))
        setSearchCustomerRecords(Array.isArray(customers) ? customers : [])
      })
      .finally(() => setSearchLoading(false))
  }, [searchOpen])

  // ⌘K / Ctrl+K toggles the palette even while an input has focus. Repeat
  // events are ignored so holding the chord does not flicker the dialog.
  useEffect(() => {
    function onSearchShortcut(event) {
      if (event.key !== 'k' && event.key !== 'K') return
      if (!event.metaKey && !event.ctrlKey) return
      if (event.repeat) return
      event.preventDefault()
      if (searchOpen) {
        setSearchOpen(false)
        setSearchQuery('')
        setSearchTerm('')
        setSearchActive(0)
      } else {
        setSearchOpen(true)
        setSearchQuery('')
        setSearchTerm('')
        setSearchActive(0)
      }
    }

    window.addEventListener('keydown', onSearchShortcut)
    return () => window.removeEventListener('keydown', onSearchShortcut)
  }, [searchOpen])

  const refresh = useCallback(() => {
    if (!pbConfigured) return Promise.resolve()
    const loadCount = () =>
      typeof api.countArchivedConsignments === 'function'
        ? api.countArchivedConsignments().catch(() => null)
        : Promise.resolve(null)
    const load = () =>
      Promise.all([api.listActiveConsignments(), api.listUnassignedOrders(), loadCount()])
    const apply = ([list, un, count]) => {
      if (list) setConsignments(list)
      setUnassigned(un ?? [])
      if (typeof count === 'number') setArchivedCount(count)
      setLoaded(true)
    }
    // StrictMode/HMR can abort the first in-flight pair; retry once before
    // surfacing an error so a transient abort never shows a false failure.
    return load()
      .catch(() => new Promise((resolve) => setTimeout(resolve, 350)).then(load))
      .then(apply)
      .catch((err) => {
        setLoaded(true)
        // PocketBase auto-cancels duplicate in-flight requests (StrictMode/HMR);
        // that abort is not a real load failure.
        if (!err?.isAbort) {
          pushToast('Could not load the board. Is PocketBase running?', 'error')
        }
      })
  }, [])

  useEffect(() => {
    if (!pbConfigured) return
    refresh()
  }, [refresh])

  // --- T4 scoped realtime -------------------------------------------------
  // One consignments subscription per mounted view (board/archive); orders are
  // subscribed only while a drawer is open. Fixtures mode (no pbConfigured)
  // never reaches these effects.

  const handleConsignmentEvent = useCallback(
    (event) => {
      if (!shouldApplyEvent(event, optimisticIds)) return
      const record = event?.record
      if (!record?.id) return

      if (event.action === 'delete') {
        setConsignments((prev) => prev.filter((c) => c.id !== record.id))
        setSearchArchived((prev) => prev.filter((c) => c.id !== record.id))
        if (drawerIdRef.current === record.id) setDrawerId(null)
        return
      }

      const mapped =
        typeof api.mapConsignment === 'function'
          ? api.mapConsignment(record, [])
          : { id: record.id, orders: [] }
      const action = event.action === 'create' ? 'create' : 'update'

      setConsignments((prev) => {
        const existing = prev.find((c) => c.id === record.id)
        if (!existing) return [...prev, mapped]
        return prev.map((c) =>
          c.id === record.id ? { ...c, ...mapped, orders: c.orders ?? [] } : c
        )
      })

      // Keep the palette's loaded archive pages in sync without growing the
      // search set to unloaded pages.
      setSearchArchived((prev) => {
        if (!prev.some((c) => c.id === record.id)) return prev
        return prev.map((c) =>
          c.id === record.id ? { ...c, ...mapped, orders: c.orders ?? [] } : c
        )
      })

      if (viewRef.current === 'archive') {
        setArchiveRealtimeEvent({
          seq: ++realtimeSeq.current,
          action,
          consignment: mapped,
        })
      }

      if (drawerIdRef.current === record.id) setDetailRefresh((n) => n + 1)

      // A newly created active consignment only carries summary fields; fill
      // its orders once so the rebuilt board row is complete.
      if (action === 'create' && !mapped.archived && typeof api.getConsignmentDetail === 'function') {
        Promise.resolve(api.getConsignmentDetail(record.id))
          .then((detail) => {
            if (!detail) return
            setConsignments((prev) =>
              prev.map((c) =>
                c.id === record.id
                  ? { ...c, ...detail, id: c.id, orders: detail.orders ?? c.orders }
                  : c
              )
            )
            setDetailCache((cache) => {
              const next = new Map(cache)
              next.set(record.id, detail)
              return next
            })
          })
          .catch(() => {
            // The drawer will fetch its own detail when opened.
          })
      }
    },
    [optimisticIds]
  )

  const handleOrderEvent = useCallback(
    (event) => {
      if (!shouldApplyEvent(event, optimisticIds)) return
      const record = event?.record
      if (!record?.id) return

      const related = Array.isArray(record.consignment) ? record.consignment[0] : record.consignment
      const mapped =
        typeof api.mapOrder === 'function'
          ? api.mapOrder(record)
          : { id: record.id, consignment: related }
      const consignmentId = mapped.consignment ?? related

      if (event.action === 'delete') {
        setConsignments((prev) =>
          prev.map((c) =>
            c.id === consignmentId
              ? { ...c, orders: (c.orders ?? []).filter((o) => o.id !== mapped.id) }
              : c
          )
        )
      } else {
        setConsignments((prev) =>
          prev.map((c) => {
            if (c.id !== consignmentId) return c
            const orders = c.orders ?? []
            const exists = orders.some((o) => o.id === mapped.id)
            return {
              ...c,
              orders: exists
                ? orders.map((o) => (o.id === mapped.id ? { ...o, ...mapped } : o))
                : [...orders, mapped],
            }
          })
        )
      }

      if (drawerIdRef.current === consignmentId) setDetailRefresh((n) => n + 1)
    },
    [optimisticIds]
  )

  useEffect(() => {
    if (!pbConfigured) return undefined
    let cancelled = false
    let unsubscribe = null
    // Start this view only after the previous view's serialized teardown has
    // settled, so a rapid swap can never attach the new handler before the old
    // SDK topic is dropped (R-038).
    realtimeTeardown.current.then(() => {
      if (cancelled) return
      unsubscribe = subscribeConsignments({ view, onUpdate: handleConsignmentEvent }, pb)
    })
    return () => {
      cancelled = true
      realtimeTeardown.current = Promise.resolve(unsubscribe?.())
    }
  }, [view, handleConsignmentEvent])

  useEffect(() => {
    if (!pbConfigured || !drawerId) return undefined
    return subscribeOrders(drawerId, handleOrderEvent, pb)
  }, [drawerId, handleOrderEvent])

  useEffect(() => {
    if (!pbConfigured) return undefined
    return subscribeReconnect(() => refresh(), { pbClient: pb })
  }, [refresh])

  function dismissToast(id) {
    const timer = toastTimers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      toastTimers.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }

  function pushToast(message, tone = 'ivory', options = {}) {
    const { actionLabel, onAction, durationMs = 4200 } = options
    const id = ++toastId.current
    setToasts((prev) => [...prev, { id, message, tone, actionLabel, onAction }])
    const timer = setTimeout(() => {
      toastTimers.current.delete(id)
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, durationMs)
    toastTimers.current.set(id, timer)
  }

  // SW update state (PROD-only registration lives in main.jsx). The toast is
  // persistent and user-initiated: Reload asks the waiting worker to activate,
  // which fires controllerchange and reloads onto the new shell.
  useEffect(() => {
    return onSWUpdate((worker) => {
      if (updateToastShown.current) return
      updateToastShown.current = true
      const id = ++toastId.current
      setToasts((prev) => [
        ...prev,
        {
          id,
          message: 'A new version of Docket is ready.',
          tone: 'ivory',
          actionLabel: 'Reload',
          onAction: () => applySWUpdate(worker),
        },
      ])
    })
  }, [])

  const lookupCustomer = useCallback(
    (query) => {
      if (pbConfigured) return api.findCustomer(query)
      return Promise.resolve(matchCustomer(localCustomers.current, query))
    },
    []
  )

  // R-039: existing-customer list for the create modal, reusing the same
  // fixtures session store the typeahead matches against. PocketBase reads go
  // through `api.listCustomers` (shared `customers-search-list` request key).
  const listCustomerOptions = useCallback(() => {
    if (pbConfigured) return api.listCustomers()
    return Promise.resolve(localCustomers.current)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(SORT_STORAGE_KEY, boardSort)
    } catch {
      // Storage may be unavailable (private mode); sorting still works.
    }
  }, [boardSort])

  const visible = useMemo(
    () => filterAndSort(consignments, filter, undefined, boardSort),
    [consignments, filter, boardSort]
  )
  const summary = useMemo(() => getKpiSummary(consignments), [consignments])
  const archivedTotal = pbConfigured
    ? archivedCount
    : consignments.filter((c) => c.archived).length
  const hasAny = consignments.some((c) => !c.archived)

  const searchConsignments = useMemo(
    () =>
      mergeSearchConsignments(
        consignments,
        pbConfigured ? appendUniqueRows(searchArchived, searchExtended) : [],
        detailCache
      ),
    [consignments, searchArchived, searchExtended, detailCache]
  )

  const searchCustomerEntries = useMemo(
    () =>
      derivedCustomerEntries(
        searchConsignments,
        pbConfigured ? [] : localCustomers.current,
        pbConfigured ? searchCustomerRecords : []
      ),
    [searchConsignments, searchCustomerRecords]
  )

  const searchGroups = useMemo(
    () => searchAll({ customers: searchCustomerEntries, consignments: searchConsignments, query: searchTerm }).groups,
    [searchCustomerEntries, searchConsignments, searchTerm]
  )

  // True when the current query has no archived match at all — the trigger for
  // fetching one more archive page (bounded by the reported total).
  const archivedMatchCount = useMemo(() => {
    if (!pbConfigured || !searchTerm) return 0
    let count = 0
    for (const group of searchGroups) {
      for (const item of group.allItems ?? []) {
        if (item.archived) count += 1
      }
    }
    return count
  }, [searchGroups, searchTerm])

  function resetSearch() {
    setSearchQuery('')
    setSearchTerm('')
    setSearchActive(0)
  }

  function openSearch() {
    resetSearch()
    setSearchOpen(true)
  }

  function closeSearch() {
    setSearchOpen(false)
    resetSearch()
  }

  function openCreate(initial = null) {
    setCreateInitial(initial ?? null)
    setCreateOpen(true)
  }

  function clearHighlight() {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current)
      highlightTimerRef.current = null
    }
    setHighlightOrderId(null)
  }

  function openDrawer(id) {
    clearHighlight()
    setDrawerId(id)
  }

  function openDrawerWithHighlight(consignmentId, orderId) {
    clearHighlight()
    if (orderId) {
      setHighlightOrderId(orderId)
      highlightTimerRef.current = setTimeout(() => {
        setHighlightOrderId(null)
        highlightTimerRef.current = null
      }, 2000)
    }
    setDrawerId(consignmentId)
  }

  function closeDrawer() {
    clearHighlight()
    setDrawerId(null)
  }

  // T3 — archived targets may not be on a loaded archive page. Resolve that
  // single id on demand (page-aware fetch) before opening the detail; the
  // drawer still owns its own fetch, so a failure never blocks the open.
  async function openArchivedTarget(consignmentId, orderId = null) {
    setView('archive')

    if (pbConfigured && consignmentId) {
      const loaded = [...archiveCache.current, ...searchArchived]
      try {
        const resolved = await resolveArchivedConsignment(
          consignmentId,
          loaded,
          typeof api.getArchivedConsignmentsById === 'function'
            ? api.getArchivedConsignmentsById
            : undefined
        )
        if (resolved) {
          setDetailCache((cache) => {
            const next = new Map(cache)
            next.set(resolved.id, resolved)
            return next
          })
        }
      } catch {
        // Fall through: the drawer retries its own detail fetch.
      }
    }

    if (orderId) openDrawerWithHighlight(consignmentId, orderId)
    else openDrawer(consignmentId)
  }

  // Deep-links reuse the existing drawer / archive / create-modal state.
  function handleSearchSelect(item) {
    const target = item?.target ?? resolveTarget(item)
    closeSearch()
    if (!target) return

    if (target.kind === 'create-customer') {
      const record =
        searchCustomerEntries.find((customer) => customer.id === target.customer.id) ??
        searchCustomerEntries.find(
          (customer) => normalizeName(customer.name) === normalizeName(target.customer.name)
        )
      openCreate({
        id: record?.recordId ?? undefined,
        name: target.customer.name || record?.name || '',
        phone: target.customer.phone || record?.phone || '',
        profileText: record?.profileText ?? '',
      })
      return
    }

    if (target.kind === 'garment') {
      if (item.archived) {
        openArchivedTarget(target.consignmentId, target.orderId)
      } else {
        setView('board')
        openDrawerWithHighlight(target.consignmentId, target.orderId)
      }
      return
    }

    if (target.kind === 'archive-detail') {
      openArchivedTarget(target.consignmentId)
      return
    }

    setView('board')
    openDrawer(target.consignmentId)
  }

  function applyStatus(list, consignmentId, orderId, status) {
    return list.map((c) =>
      c.id !== consignmentId
        ? c
        : {
            ...c,
            orders: c.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
          }
    )
  }

  function persistReadyAt(consignmentId, readyAt) {
    if (!pbConfigured) return
    // Metadata must never block or fail the status move.
    Promise.resolve(api.setConsignmentReadyAt?.(consignmentId, readyAt)).catch(() => {})
  }

  function setStatus(consignmentId, orderId, status) {
    const current = consignments.find((c) => c.id === consignmentId)
    const order = current?.orders.find((o) => o.id === orderId)
    if (!order || order.status === status) return

    const next = applyStatus(consignments, consignmentId, orderId, status)
    const nextStats = getConsignmentStats(next.find((c) => c.id === consignmentId))
    const readyAt = nextReadyAt(nextStats, current.readyAt, new Date().toISOString())
    const readyChanged = (readyAt ?? null) !== (current.readyAt ?? null)
    const withReadyAt = readyChanged
      ? next.map((c) => (c.id === consignmentId ? { ...c, readyAt } : c))
      : next
    setConsignments(withReadyAt)

    if (readyChanged) {
      optimisticIds.add(consignmentId)
      persistReadyAt(consignmentId, readyAt)
    }
    if (nextStats.isReady) {
      pushToast(`${current.customer} (#${current.id}) is now Ready for Pickup.`, 'sage')
    }

    if (pbConfigured) {
      optimisticIds.add(orderId)
      api.updateOrderStatus(orderId, status).catch(() => {
        setConsignments((prev) =>
          prev.map((c) => {
            if (c.id !== consignmentId) return c
            const orders = c.orders.map((o) =>
              o.id === orderId ? { ...o, status: order.status } : o
            )
            const reverted = { ...c, orders }
            return {
              ...reverted,
              readyAt: nextReadyAt(getConsignmentStats(reverted), c.readyAt, new Date().toISOString()),
            }
          })
        )
        pushToast(`Could not save the status for ${order.title}.`, 'error')
      })
    }
  }

  function stepOrder(order, delta, consignmentId) {
    const next = stepStatus(order.status, delta)
    if (next) setStatus(consignmentId, order.id, next)
  }

  function handleArchive(id) {
    const current = consignments.find((c) => c.id === id)
    if (!current) return
    if (!canArchive({ isReady: getConsignmentStats(current).isReady, archived: current.archived })) {
      return
    }

    const archivedAt = new Date().toISOString()
    const archiveLocal = (archived) => {
      setConsignments((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, archived, archivedAt: archived ? archivedAt : null } : c
        )
      )
      if (pbConfigured) {
        setArchivedCount((n) =>
          typeof n === 'number' ? Math.max(0, n + (archived ? 1 : -1)) : n
        )
      }
    }

    archiveLocal(true)
    if (drawerId === id) closeDrawer()

    const undo = () => {
      archiveLocal(false)
      if (!pbConfigured) return
      optimisticIds.add(id)
      Promise.resolve(api.restoreConsignment?.(id)).catch(() => {
        archiveLocal(true)
        pushToast(`Could not restore ${current.customer}.`, 'error')
      })
    }

    const announce = () =>
      pushToast(`Archived ${current.customer}.`, 'ivory', {
        actionLabel: 'Undo',
        onAction: undo,
        durationMs: 8000,
      })

    if (pbConfigured) {
      optimisticIds.add(id)
      Promise.resolve(api.archiveConsignment?.(id, archivedAt))
        .then(announce)
        .catch(() => {
          archiveLocal(false)
          pushToast(`Could not archive ${current.customer}.`, 'error')
        })
    } else {
      announce()
    }
  }

  // T3 — page-at-a-time archive loading. Fixtures slice the in-session list;
  // PocketBase asks for one server page and returns the total for the header.
  const loadArchived = useCallback(
    (page = 1) => {
      if (!pbConfigured) {
        const list = consignments.filter((c) => c.archived)
        const result = paginateArchiveList(list, { page, perPage: ARCHIVE_PAGE_SIZE })
        archiveCache.current = page === 1 ? result.items : appendUniqueRows(archiveCache.current, result.items)
        return Promise.resolve(result)
      }

      const pending =
        typeof api.listArchivedConsignments === 'function'
          ? api.listArchivedConsignments({ page, perPage: ARCHIVE_PAGE_SIZE })
          : Promise.resolve({ items: [], total: 0, page, perPage: ARCHIVE_PAGE_SIZE })

      return Promise.resolve(pending).then((result) => {
        const normalized = normalizeArchivePage(result, {
          page,
          perPage: ARCHIVE_PAGE_SIZE,
        })
        archiveCache.current =
          page === 1
            ? normalized.items
            : appendUniqueRows(archiveCache.current, normalized.items)
        // Every page the Archive view loads joins the palette's search source.
        setSearchArchived((prev) => appendUniqueRows(prev, normalized.items))
        return normalized
      })
    },
    [consignments]
  )

  // Palette search extension: when the current query has no archived match and
  // the server reports more rows than are loaded, fetch exactly one more page
  // for this debounce settle. The term guard prevents a page cascade and
  // `nextArchivePage` stops at the reported total (no unbounded fetch).
  useEffect(() => {
    if (!pbConfigured || !searchOpen || !searchTerm) {
      searchExtendTermRef.current = null
      return undefined
    }
    if (searchArchived.length === 0) return undefined
    if (archivedMatchCount > 0) return undefined
    if (typeof archivedTotal !== 'number') return undefined
    if (searchExtendTermRef.current === searchTerm) return undefined
    if (typeof api.listArchivedConsignments !== 'function') return undefined

    const seen = new Set()
    for (const row of [...searchArchived, ...searchExtended]) {
      if (row?.id) seen.add(row.id)
    }
    const page = nextArchivePage(seen.size, archivedTotal)
    if (!page) return undefined

    searchExtendTermRef.current = searchTerm
    let cancelled = false
    Promise.resolve(api.listArchivedConsignments({ page, perPage: ARCHIVE_PAGE_SIZE }))
      .then((result) => {
        if (cancelled) return
        const normalized = normalizeArchivePage(result, {
          page,
          perPage: ARCHIVE_PAGE_SIZE,
        })
        setSearchExtended((prev) => appendUniqueRows(prev, normalized.items))
      })
      .catch(() => {
        // Degrade to the archive rows already in memory.
      })

    return () => {
      cancelled = true
    }
  }, [
    searchOpen,
    searchTerm,
    archivedMatchCount,
    archivedTotal,
    searchArchived,
    searchExtended,
  ])

  const handleArchiveLoaded = useCallback(
    (total) => {
      if (pbConfigured && typeof total === 'number') setArchivedCount(total)
    },
    []
  )

  async function handleRestore(id) {
    const cached = archiveCache.current.find((c) => c.id === id)
    const current = consignments.find((c) => c.id === id)
    const item = cached ?? current
    if (!item) return false

    const snapshot = current ?? null
    const applyRestore = () => {
      setConsignments((prev) => {
        if (prev.some((c) => c.id === id)) {
          return prev.map((c) => (c.id === id ? { ...c, archived: false, archivedAt: null } : c))
        }
        return [{ ...item, archived: false, archivedAt: null }, ...prev]
      })
      if (pbConfigured) {
        setArchivedCount((n) => (typeof n === 'number' ? Math.max(0, n - 1) : n))
      }
    }
    const rollback = () => {
      setConsignments((prev) =>
        snapshot
          ? prev.map((c) => (c.id === id ? snapshot : c))
          : prev.filter((c) => c.id !== id)
      )
      if (pbConfigured) {
        setArchivedCount((n) => (typeof n === 'number' ? n + 1 : n))
      }
    }

    applyRestore()

    if (pbConfigured) {
      optimisticIds.add(id)
      try {
        await api.restoreConsignment?.(id)
      } catch {
        rollback()
        pushToast(`Could not restore ${item.customer}.`, 'error')
        return false
      }
    }

    archiveCache.current = archiveCache.current.filter((c) => c.id !== id)
    pushToast(`Restored ${item.customer}.`, 'ivory')
    return true
  }

  function toggleCollapse(id) {
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleCreate(payload) {
    setSubmitting(true)
    try {
      const profileText = payload.profileText ?? ''
      const consignmentText = payload.consignmentText ?? ''
      if (pbConfigured) {
        let customerId = payload.customerId
        let profilesAvailable = true
        try {
          if (!customerId) {
            const createdCustomer = await api.createCustomer({
              name: payload.customer,
              phone: payload.phone ?? '',
              profileText,
            })
            customerId = createdCustomer?.id
          } else if (payload.rememberProfile) {
            await api.updateCustomerProfile(customerId, profileText)
          }
        } catch {
          // The deployment may not have the customers migration yet. Never block
          // consignment creation on profile memory — fall back to the Slice 1
          // payload and tell the owner to apply the migration.
          profilesAvailable = false
          customerId = null
          pushToast(
            'Customer profiles need the latest PocketBase migration. This consignment was saved without profile memory — restart PocketBase to enable profiles.',
            'error'
          )
        }

        const created = await api.createConsignment({
          customer: payload.customer,
          deadline: payload.deadline,
          orders: payload.orders,
          photos: payload.photos,
          ...(profilesAvailable ? { customerId, profileText, consignmentText } : {}),
        })
        if (created?.id) optimisticIds.add(created.id)
        await refresh()
        pushToast(
          `Created consignment #${created.id} for ${payload.customer} (${payload.orders.length} pieces).`,
          'ivory'
        )
      } else {
        let customerId = payload.customerId
        if (!customerId) {
          customerId = localId('cu')
          localCustomers.current = [
            ...localCustomers.current,
            {
              id: customerId,
              name: payload.customer,
              phone: payload.phone ?? '',
              profileText,
            },
          ]
        } else if (payload.rememberProfile) {
          localCustomers.current = localCustomers.current.map((c) =>
            c.id === customerId ? { ...c, profileText } : c
          )
        }

        const id = localId('AT')
        const created = {
          id,
          customer: payload.customer,
          created: new Date().toISOString(),
          customerRecord: customerId,
          profileText,
          consignmentText,
          deadline: payload.deadline,
          archived: false,
          orders: payload.orders.map((o) => ({
            id: localId('o'),
            title: o.title,
            note: o.note,
            status: 'YET_TO_START',
            deadline: o.deadline,
            photos: [],
          })),
        }
        setConsignments((prev) => [created, ...prev])
        pushToast(`Created consignment #${id} for ${payload.customer} (${payload.orders.length} pieces).`, 'ivory')
      }
      setCreateOpen(false)
      setCreateInitial(null)
    } catch {
      pushToast('Could not create the consignment.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCreateOrder(payload) {
    setSubmitting(true)
    try {
      if (pbConfigured) {
        const created = await api.createOrder(payload)
        if (created?.id) optimisticIds.add(created.id)
        if (payload.files?.length) await api.uploadOrderPhotos(created.id, payload.files, [])
        await refresh()
      } else {
        const order = {
          id: localId('o'),
          title: payload.title,
          note: payload.note,
          status: 'YET_TO_START',
          deadline: payload.deadline,
          photos: [],
        }
        if (payload.consignment) {
          setConsignments((prev) =>
            prev.map((c) => (c.id === payload.consignment ? { ...c, orders: [...c.orders, order] } : c))
          )
        } else {
          setUnassigned((prev) => [...prev, { ...order, consignment: null }])
        }
      }
      pushToast(`Created order “${payload.title}”.`, 'ivory')
      setOrderOpen(false)
    } catch {
      pushToast('Could not create the order.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleAttach(orderId, consignmentId) {
    setSubmitting(true)
    try {
      if (pbConfigured) {
        optimisticIds.add(orderId)
        await api.attachOrder(orderId, consignmentId)
        await refresh()
      } else {
        const order = unassigned.find((o) => o.id === orderId)
        if (order) {
          setConsignments((list) =>
            list.map((c) =>
              c.id === consignmentId
                ? { ...c, orders: [...c.orders, { ...order, consignment: consignmentId }] }
                : c
            )
          )
        }
        setUnassigned((prev) => prev.filter((o) => o.id !== orderId))
      }
      pushToast('Order attached to consignment.', 'sage')
      setAttachTarget(null)
    } catch {
      pushToast('Could not attach the order.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  // E4/E5 — optimistic in-place edit of the batch fields and order rows.
  // The drawer passes the matched customer record (or null) plus the final
  // order draft. We resolve the customer, patch the consignment, patch kept
  // orders, detach removed orders, create new ones, then persist the final
  // sequence. Any failure restores the pre-edit board + unassigned snapshot.
  async function handleSaveEdit(consignmentId, edit) {
    const snapshot = consignments
    const snapshotUnassigned = unassigned
    const current = consignments.find((c) => c.id === consignmentId)
    if (!current) return

    const customerName = (edit.customer ?? '').trim()
    const phone = (edit.phone ?? '').trim()
    const deadline = edit.deadline ?? ''
    const consignmentText = (edit.consignmentText ?? '').trim()

    const cleanOrders = (edit.orders ?? [])
      .filter((order) => (order.title ?? '').trim())
      .map((order, position) => ({
        id: order.id || null,
        title: (order.title ?? '').trim(),
        note: (order.note ?? '').trim(),
        status: order.status ?? 'YET_TO_START',
        deadline: order.deadline || null,
        position,
      }))

    const keptIds = new Set(cleanOrders.map((order) => order.id).filter(Boolean))
    const removedIds = current.orders
      .filter((order) => !keptIds.has(order.id))
      .map((order) => order.id)
    for (const id of edit.removedOrderIds ?? []) {
      if (id && !removedIds.includes(id)) removedIds.push(id)
    }

    const optimisticOrders = cleanOrders.map((order) => ({
      id: order.id ?? localId('o'),
      title: order.title,
      note: order.note,
      status: order.status,
      deadline: order.deadline,
      photos: current.orders.find((o) => o.id === order.id)?.photos ?? [],
      position: order.position,
      consignment: consignmentId,
    }))
    const removedOrders = current.orders.filter((order) => removedIds.includes(order.id))

    // Optimistic: the board and drawer agree the moment Save is pressed.
    setConsignments((prev) =>
      prev.map((c) =>
        c.id === consignmentId
          ? {
              ...c,
              customer: customerName,
              deadline,
              consignmentText,
              orders: optimisticOrders,
            }
          : c
      )
    )
    if (removedOrders.length) {
      setUnassigned((prev) => [
        ...prev,
        ...removedOrders.map((order) => ({ ...order, consignment: null })),
      ])
    }

    function rollback() {
      setConsignments(snapshot)
      setUnassigned(snapshotUnassigned)
    }

    if (!pbConfigured) {
      let customerId = edit.customerRecord || null
      let profileText = current.profileText ?? ''
      if (!customerId) {
        const match = matchCustomer(localCustomers.current, { name: customerName, phone })
        if (match?.status === 'ambiguous') {
          rollback()
          throw new Error('ambiguous customer')
        }
        if (match?.customer) {
          customerId = match.customer.id
          profileText = match.customer.profileText ?? profileText
        } else {
          customerId = localId('cu')
          localCustomers.current = [
            ...localCustomers.current,
            { id: customerId, name: customerName, phone, profileText },
          ]
        }
      } else if (phone) {
        localCustomers.current = localCustomers.current.map((c) =>
          c.id === customerId ? { ...c, phone } : c
        )
      }
      const result = {
        customer: customerName,
        customerRecord: customerId,
        profileText,
        deadline,
        consignmentText,
        orders: optimisticOrders,
      }
      setConsignments((prev) =>
        prev.map((c) => (c.id === consignmentId ? { ...c, ...result } : c))
      )
      if (current.archived) setArchiveReload((n) => n + 1)
      return result
    }

    try {
      // Suppress echoes for every record this save will touch.
      optimisticIds.add(consignmentId)
      for (const order of cleanOrders) if (order.id) optimisticIds.add(order.id)
      for (const id of removedIds) optimisticIds.add(id)

      let resolvedCustomerId = edit.customerRecord || null
      if (!resolvedCustomerId) {
        const result = await api.findCustomer({ name: customerName, phone })
        if (result?.status === 'ambiguous') throw new Error('ambiguous customer')
        resolvedCustomerId = result?.customer?.id ?? null
      }

      if (!resolvedCustomerId) {
        const created = await api.createCustomer({
          name: customerName,
          phone,
          profileText: current.profileText ?? '',
        })
        resolvedCustomerId = created?.id ?? null
      } else if (phone) {
        await api.updateCustomer(resolvedCustomerId, { phone })
      }

      const saved = await api.updateConsignment(consignmentId, {
        customer: customerName,
        deadline,
        consignmentText,
        customerRecord: resolvedCustomerId,
      })

      const merged = {
        customer: saved?.customer ?? customerName,
        customerRecord: saved?.customerRecord ?? resolvedCustomerId,
        profileText: saved?.profileText ?? current.profileText ?? '',
        deadline: saved?.deadline ?? deadline,
        consignmentText: saved?.consignmentText ?? consignmentText,
      }

      const existing = cleanOrders.filter((order) => order.id)
      const added = cleanOrders.filter((order) => !order.id)

      // Best-effort per part: run every kept-order patch and detach together
      // and only roll back once after all have settled.
      const settled = await Promise.allSettled([
        ...existing.map((order) =>
          api.updateOrder(order.id, {
            title: order.title,
            note: order.note,
            status: order.status,
            deadline: order.deadline,
          })
        ),
        ...removedIds.map((id) => api.removeOrderFromConsignment(id)),
      ])
      const failure = settled.find((result) => result.status === 'rejected')
      if (failure) throw failure.reason

      const createdIds = []
      for (const order of added) {
        const created = await api.createOrderForConsignment(consignmentId, {
          title: order.title,
          note: order.note,
          status: order.status,
          deadline: order.deadline,
        })
        if (created?.id) {
          createdIds.push(created.id)
          optimisticIds.add(created.id)
        }
      }

      let createdIndex = 0
      const finalIds = cleanOrders
        .map((order) => order.id ?? createdIds[createdIndex++])
        .filter(Boolean)
      if (finalIds.length) await api.reorderOrders(consignmentId, finalIds)

      let detailAfter = null
      try {
        detailAfter = await api.getConsignmentDetail(consignmentId)
      } catch {
        detailAfter = null
      }
      await refresh()
      if (current.archived) setArchiveReload((n) => n + 1)
      return detailAfter
        ? { ...detailAfter, ...merged, orders: detailAfter.orders ?? optimisticOrders }
        : { ...merged, orders: optimisticOrders }
    } catch (err) {
      rollback()
      pushToast(`Could not save changes to ${current.customer}.`, 'error')
      throw err
    }
  }

  const fetchDetail = useCallback(
    (id) => {
      const remember = (detail) => {
        setDetailCache((cache) => {
          const next = new Map(cache)
          next.set(id, detail)
          return next
        })
        return detail
      }

      if (pbConfigured) return api.getConsignmentDetail(id).then(remember)
      const found = consignments.find((c) => c.id === id)
      if (!found) return Promise.reject(new Error('not found'))
      // Fixtures keep captions in the in-memory store; merge them the same way
      // PocketBase's detail does so a reopened drawer shows saved captions.
      return Promise.all(
        (found.orders ?? []).map(async (order) => {
          const rows = await api.listOrderPhotos(order.id)
          const photoMeta = {}
          for (const row of rows) photoMeta[row.filename] = row.caption ?? ''
          return { ...order, photoMeta }
        })
      ).then((orders) => remember({ ...found, orders }))
    },
    [consignments]
  )

  // Mirror the editing save pattern: persist, and on failure toast + rethrow so
  // the drawer can roll its optimistic caption back.
  async function handleSavePhotoCaption(orderId, filename, caption) {
    try {
      optimisticIds.add(orderId)
      return await api.upsertOrderPhotoMeta(orderId, filename, { caption })
    } catch (err) {
      pushToast('Could not save the caption.', 'error')
      throw err
    }
  }

  function cardDragStart(e, order, consignmentId) {
    const payload = { orderId: order.id, consignmentId }
    dragRef.current = payload
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', JSON.stringify(payload))
    setDrag(payload)
  }

  function clearDrag() {
    dragRef.current = null
    setDrag(null)
    setOverZone(null)
  }

  function zoneDragOver(e, consignmentId, status) {
    if (!dragRef.current) return
    if (dragRef.current.consignmentId !== consignmentId) {
      e.dataTransfer.dropEffect = 'none'
      return
    }
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setOverZone(`${consignmentId}:${status}`)
  }

  function zoneDragLeave(e, consignmentId, status) {
    const related = e.relatedTarget
    if (related && e.currentTarget.contains(related)) return
    if (overZone === `${consignmentId}:${status}`) setOverZone(null)
  }

  function zoneDrop(e, consignmentId, status) {
    e.preventDefault()
    const payload = dragRef.current
    if (!payload || payload.consignmentId !== consignmentId) return
    setStatus(consignmentId, payload.orderId, status)
    clearDrag()
  }

  const drawerUploadPhotos = pbConfigured
    ? (orderId, files, existing) => {
        optimisticIds.add(orderId)
        return api.uploadOrderPhotos(orderId, files, existing).then((photos) => {
          refresh()
          return photos
        })
      }
    : undefined

  const drawerRemovePhoto = pbConfigured
    ? (orderId, filename, existing) => {
        // Metadata-deleting path: removes the file reference *and* the
        // matching `order_photos` row so no orphan rows survive (O-13B).
        optimisticIds.add(orderId)
        return api.deleteOrderPhoto(orderId, filename, existing).then((photos) => {
          refresh()
          return photos
        })
      }
    : undefined

  const saveCustomerProfile = useCallback((customerId, profileText) => {
    if (pbConfigured) return api.updateCustomerProfile(customerId, profileText)
    localCustomers.current = localCustomers.current.map((customer) =>
      customer.id === customerId ? { ...customer, profileText } : customer
    )
    return Promise.resolve({ id: customerId, profileText })
  }, [])

  const applyCustomerProfile = useCallback((consignmentId, customerId) => {
    if (pbConfigured) return api.applyProfileToConsignment(consignmentId, customerId)
    const customer = localCustomers.current.find((c) => c.id === customerId)
    const profileText = customer?.profileText ?? ''
    setConsignments((prev) =>
      prev.map((c) =>
        c.id === consignmentId ? { ...c, customerRecord: customerId, profileText } : c
      )
    )
    return Promise.resolve({ profileText })
  }, [])

  const showEmpty = visible.length === 0
  const showDemoBanner = !pbConfigured

  return (
    <div className="atelier-bg min-h-screen">
      <OfflineBadge />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        {showDemoBanner && (
          <div
            role="status"
            data-testid="demo-banner"
            className="alert-amber mt-4 px-4 py-3 rounded-xl bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta flex flex-wrap items-center gap-2 break-words"
          >
            <span className="w-2 h-2 rounded-full bg-terracotta shrink-0" />
            Demo data — PocketBase not connected. Set <code className="font-mono">VITE_POCKETBASE_URL</code> in{' '}
            <code className="font-mono">.env</code> to load the workshop board.
          </div>
        )}
        <header className="masthead pt-6 pb-5 stitch-divider">
          <p className="masthead-code" aria-hidden="true">
            Cat. 01 / Workshop Edition / {new Date().getFullYear()}
          </p>
          <div className="flex items-start justify-between flex-wrap gap-y-3">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <Brand />
                <span className="date-stamp hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-elevated border hairline text-[10px] font-mono uppercase tracking-[0.18em] text-stone">
                  <span className="date-dot w-1.5 h-1.5 rounded-full bg-sage animate-pulse" />
                  {todayLabel()}
                </span>
                <ThemeToggle />
                <InstallButton />
                <button
                  type="button"
                  onClick={openSearch}
                  data-testid="search-trigger"
                  aria-label="Search"
                  className="search-trigger inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-elevated border hairline text-[10px] font-mono uppercase tracking-[0.18em] text-stone hover:text-ivory hover:border-ivory/25 transition-colors"
                >
                  <Search size={12} aria-hidden="true" />
                  <span className="hidden sm:inline">Search</span>
                  <kbd className="hidden md:inline border hairline px-1 py-0.5 text-[9px] tracking-normal">
                    ⌘K
                  </kbd>
                </button>
              </div>
              <p className="mt-1.5 text-[11px] font-mono uppercase tracking-[0.26em] text-stone hidden md:block">
                The Work Board
              </p>
            </div>
            {view === 'board' && (
              <button
                type="button"
                onClick={() => openCreate()}
                className="btn-primary lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold hover:bg-ivory/90 transition-colors shadow-lg shadow-black/30 border-0"
              >
                + New
              </button>
            )}
          </div>

          {view === 'board' && (
            <div className="mt-4">
              <KpiStrip summary={summary} />
            </div>
          )}

          <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <div
                className="filter-tabs flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Views"
                data-testid="view-switch"
              >
                <button
                  type="button"
                  onClick={() => setView('board')}
                  aria-pressed={view === 'board'}
                  className={`${pillBase} ${view === 'board' ? pillActive : pillIdle}`}
                >
                  Board
                </button>
                <button
                  type="button"
                  onClick={() => setView('archive')}
                  aria-pressed={view === 'archive'}
                  className={`${pillBase} ${view === 'archive' ? pillActive : pillIdle}`}
                >
                  Archive
                  {archivedTotal != null && (
                    <span className="ml-1.5 text-[10px] opacity-80 tabular-nums">
                      {archivedTotal}
                    </span>
                  )}
                </button>
              </div>

              {view === 'board' && (
                <div
                  className="filter-tabs flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Filter consignments"
                >
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      aria-pressed={filter === f.id}
                      className={`${pillBase} ${filter === f.id ? pillActive : pillIdle}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              {view === 'board' && (
                <label className="sort-control inline-flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-stone">
                    Sort
                  </span>
                  <select
                    aria-label="Sort consignments"
                    value={boardSort}
                    onChange={(e) => setBoardSort(e.target.value)}
                    className="min-h-11 rounded-none border hairline bg-charcoal px-3 py-2 text-xs font-mono uppercase tracking-[0.12em] text-ivory focus:outline-none focus:border-terracotta/60 transition-colors"
                  >
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {view === 'board' && (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setOrderOpen(true)}
                  className="btn-secondary hidden lg:inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-elevated border hairline text-xs font-medium text-ivory hover:border-ivory/25 transition-colors"
                >
                  + New Order
                </button>
                <button
                  type="button"
                  onClick={() => openCreate()}
                  className="btn-primary hidden lg:inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold tracking-wide hover:bg-ivory/90 active:scale-[0.98] transition-all shadow-lg shadow-black/40 border-0"
                >
                  + New Consignment
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="mt-6">
          {view === 'archive' ? (
            <Suspense fallback={<section className="archive-screen min-h-[60vh]" aria-hidden="true" />}>
              <ArchiveScreen
                loadArchived={loadArchived}
                onOpen={openDrawer}
                onRestore={handleRestore}
                onLoaded={handleArchiveLoaded}
                reloadToken={archiveReload}
                realtimeEvent={archiveRealtimeEvent}
              />
            </Suspense>
          ) : (
            <>
              <UnassignedStrip orders={unassigned} onAttach={(o) => setAttachTarget(o)} />
              {!loaded ? null : showEmpty ? (
                <EmptyState
                  mode={hasAny ? 'filtered' : 'no-data'}
                  onCreate={() => openCreate()}
                  onResetFilter={() => setFilter('all')}
                />
              ) : (
                <Board
                  consignments={visible}
                  collapsedIds={collapsedIds}
                  onToggleCollapse={toggleCollapse}
                  onStep={stepOrder}
                  onOpenDrawer={openDrawer}
                  onArchive={handleArchive}
                  drag={drag}
                  onCardDragStart={cardDragStart}
                  onCardDragEnd={clearDrag}
                  onZoneDragOver={zoneDragOver}
                  onZoneDragLeave={zoneDragLeave}
                  onZoneDrop={zoneDrop}
                  overZone={overZone}
                />
              )}
            </>
          )}
        </main>
      </div>

      {searchOpen && (
        <Suspense fallback={null}>
          <SearchPalette
            open={searchOpen}
            onClose={closeSearch}
            groups={searchGroups}
            activeIndex={searchActive}
            onActiveChange={setSearchActive}
            onSelect={handleSearchSelect}
            loading={searchLoading}
            query={searchQuery}
            onQueryChange={(next) => {
              setSearchQuery(next)
              setSearchActive(0)
            }}
          />
        </Suspense>
      )}

      {createOpen && (
        <Suspense fallback={null}>
          <CreateModal
            initialCustomer={createInitial}
            onClose={() => {
              setCreateOpen(false)
              setCreateInitial(null)
            }}
            onSubmit={handleCreate}
            allowPhotos={pbConfigured}
            submitting={submitting}
            lookupCustomer={lookupCustomer}
            listCustomers={listCustomerOptions}
          />
        </Suspense>
      )}
      {orderOpen && (
        <Suspense fallback={null}>
          <OrderModal
            onClose={() => setOrderOpen(false)}
            onSubmit={handleCreateOrder}
            consignments={consignments}
            allowPhotos={pbConfigured}
            submitting={submitting}
          />
        </Suspense>
      )}
      {attachTarget && (
        <Suspense fallback={null}>
          <AttachOrderModal
            order={attachTarget}
            consignments={consignments}
            onClose={() => setAttachTarget(null)}
            onAttach={handleAttach}
            submitting={submitting}
          />
        </Suspense>
      )}
      {drawerId && (
        <Suspense fallback={null}>
          <DetailDrawer
            key={drawerId}
            consignmentId={drawerId}
            onClose={closeDrawer}
            highlightOrderId={highlightOrderId}
            fetchDetail={fetchDetail}
            uploadPhotos={drawerUploadPhotos}
            removePhoto={drawerRemovePhoto}
            savePhotoCaption={handleSavePhotoCaption}
            saveCustomerProfile={saveCustomerProfile}
            applyProfile={applyCustomerProfile}
            onArchive={handleArchive}
            saveEdit={handleSaveEdit}
            lookupCustomer={lookupCustomer}
            refreshToken={detailRefresh}
          />
        </Suspense>
      )}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
