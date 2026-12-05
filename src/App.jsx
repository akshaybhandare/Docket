import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Brand } from './components/Brand'
import { Board } from './components/Board'
import { CreateModal } from './components/CreateModal'
import { DetailDrawer } from './components/DetailDrawer'
import { EmptyState } from './components/EmptyState'
import { AttachOrderModal } from './components/AttachOrderModal'
import { OrderModal } from './components/OrderModal'
import { KpiStrip } from './components/KpiStrip'
import { ThemeToggle } from './components/ThemeToggle'
import { ToastStack } from './components/Toast'
import { UnassignedStrip } from './components/UnassignedStrip'
import { getFixtures } from './fixtures/consignments'
import * as api from './lib/api'
import { matchCustomer } from './lib/customers'
import { canUsePocketBase } from './pocketbase'
import { filterAndSort, getConsignmentStats, getKpiSummary } from './lib/stats'
import { stepStatus } from './lib/status'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'due_soon', label: 'Due Soon' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'ready', label: 'Ready for Pickup' },
]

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

export default function App() {
  const [consignments, setConsignments] = useState(() => (useFixtures ? getFixtures() : []))
  const [unassigned, setUnassigned] = useState([])
  const [loaded, setLoaded] = useState(!pbConfigured)
  const [filter, setFilter] = useState('all')
  const [collapsedIds, setCollapsedIds] = useState(() => new Set())
  const [drag, setDrag] = useState(null)
  const [overZone, setOverZone] = useState(null)
  const [toasts, setToasts] = useState([])
  const [createOpen, setCreateOpen] = useState(false)
  const [orderOpen, setOrderOpen] = useState(false)
  const [attachTarget, setAttachTarget] = useState(null)
  const [drawerId, setDrawerId] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const dragRef = useRef(null)
  const localCustomers = useRef([])
  const toastId = useRef(0)
  const toastTimers = useRef([])

  useEffect(() => () => toastTimers.current.forEach(clearTimeout), [])

  const refresh = useCallback(() => {
    if (!pbConfigured) return Promise.resolve()
    const load = () => Promise.all([api.listActiveConsignments(), api.listUnassignedOrders()])
    const apply = ([list, un]) => {
      if (list) setConsignments(list)
      setUnassigned(un ?? [])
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

  function pushToast(message, tone = 'ivory') {
    const id = ++toastId.current
    setToasts((prev) => [...prev, { id, message, tone }])
    const timer = setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
      toastTimers.current = toastTimers.current.filter((t) => t !== timer)
    }, 4200)
    toastTimers.current.push(timer)
  }

  const lookupCustomer = useCallback(
    (query) => {
      if (pbConfigured) return api.findCustomer(query)
      return Promise.resolve(matchCustomer(localCustomers.current, query))
    },
    []
  )

  const visible = useMemo(() => filterAndSort(consignments, filter), [consignments, filter])
  const summary = useMemo(() => getKpiSummary(consignments), [consignments])
  const hasAny = consignments.some((c) => !c.archived)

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

  function setStatus(consignmentId, orderId, status) {
    const current = consignments.find((c) => c.id === consignmentId)
    const order = current?.orders.find((o) => o.id === orderId)
    if (!order || order.status === status) return

    const next = applyStatus(consignments, consignmentId, orderId, status)
    setConsignments(next)

    const nextStats = getConsignmentStats(next.find((c) => c.id === consignmentId))
    if (nextStats.isReady) {
      pushToast(`${current.customer} (#${current.id}) is now Ready for Pickup.`, 'sage')
    }

    if (pbConfigured) {
      api.updateOrderStatus(orderId, status).catch(() => {
        setConsignments((prev) => applyStatus(prev, consignmentId, orderId, order.status))
        pushToast(`Could not save the status for ${order.title}.`, 'error')
      })
    }
  }

  function stepOrder(order, delta, consignmentId) {
    const next = stepStatus(order.status, delta)
    if (next) setStatus(consignmentId, order.id, next)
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

  const fetchDetail = useCallback(
    (id) => {
      if (pbConfigured) return api.getConsignmentDetail(id)
      const found = consignments.find((c) => c.id === id)
      return found ? Promise.resolve(found) : Promise.reject(new Error('not found'))
    },
    [consignments]
  )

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
    ? (orderId, files, existing) =>
        api.uploadOrderPhotos(orderId, files, existing).then((photos) => {
          refresh()
          return photos
        })
    : undefined

  const drawerRemovePhoto = pbConfigured
    ? (orderId, filename, existing) =>
        api.removeOrderPhoto(orderId, filename, existing).then((photos) => {
          refresh()
          return photos
        })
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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        {showDemoBanner && (
          <div
            role="status"
            data-testid="demo-banner"
            className="alert-amber mt-4 px-4 py-3 rounded-xl bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta flex items-center gap-2"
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
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <Brand />
                <span className="date-stamp hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-elevated border hairline text-[10px] font-mono uppercase tracking-[0.18em] text-stone">
                  <span className="date-dot w-1.5 h-1.5 rounded-full bg-sage animate-pulse" />
                  {todayLabel()}
                </span>
                <ThemeToggle />
              </div>
              <p className="mt-1.5 text-[11px] font-mono uppercase tracking-[0.26em] text-stone">
                Bespoke Stitching Tracker
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="btn-primary lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold hover:bg-ivory/90 transition-colors shadow-lg shadow-black/30 border-0"
            >
              + New
            </button>
          </div>

          <div className="mt-4">
            <KpiStrip summary={summary} />
          </div>

          <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div className="filter-tabs flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter consignments">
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
                onClick={() => setCreateOpen(true)}
                className="btn-primary hidden lg:inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold tracking-wide hover:bg-ivory/90 active:scale-[0.98] transition-all shadow-lg shadow-black/40 border-0"
              >
                + New Consignment
              </button>
            </div>
          </div>
        </header>

        <main className="mt-6">
          <UnassignedStrip orders={unassigned} onAttach={(o) => setAttachTarget(o)} />
          {!loaded ? null : showEmpty ? (
            <EmptyState
              mode={hasAny ? 'filtered' : 'no-data'}
              onCreate={() => setCreateOpen(true)}
              onResetFilter={() => setFilter('all')}
            />
          ) : (
            <Board
              consignments={visible}
              collapsedIds={collapsedIds}
              onToggleCollapse={toggleCollapse}
              onStep={stepOrder}
              onOpenDrawer={setDrawerId}
              drag={drag}
              onCardDragStart={cardDragStart}
              onCardDragEnd={clearDrag}
              onZoneDragOver={zoneDragOver}
              onZoneDragLeave={zoneDragLeave}
              onZoneDrop={zoneDrop}
              overZone={overZone}
            />
          )}
        </main>
      </div>

      {createOpen && (
        <CreateModal
          onClose={() => setCreateOpen(false)}
          onSubmit={handleCreate}
          allowPhotos={pbConfigured}
          submitting={submitting}
          lookupCustomer={lookupCustomer}
        />
      )}
      {orderOpen && (
        <OrderModal
          onClose={() => setOrderOpen(false)}
          onSubmit={handleCreateOrder}
          consignments={consignments}
          allowPhotos={pbConfigured}
          submitting={submitting}
        />
      )}
      {attachTarget && (
        <AttachOrderModal
          order={attachTarget}
          consignments={consignments}
          onClose={() => setAttachTarget(null)}
          onAttach={handleAttach}
          submitting={submitting}
        />
      )}
      {drawerId && (
        <DetailDrawer
          key={drawerId}
          consignmentId={drawerId}
          onClose={() => setDrawerId(null)}
          fetchDetail={fetchDetail}
          uploadPhotos={drawerUploadPhotos}
          removePhoto={drawerRemovePhoto}
          saveCustomerProfile={saveCustomerProfile}
          applyProfile={applyCustomerProfile}
        />
      )}
      <ToastStack toasts={toasts} />
    </div>
  )
}
