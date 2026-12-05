const toneClasses = {
  sage: 'border-sage/35 bg-charcoal text-ivory',
  error: 'border-crimson/40 bg-charcoal text-ivory',
  ivory: 'border-ivory/15 bg-charcoal text-ivory',
}

const dotClasses = {
  sage: 'bg-sage',
  error: 'bg-crimson',
  ivory: 'bg-terracotta',
}

export function ToastStack({ toasts, onDismiss }) {
  if (toasts.length === 0) return null
  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none"
      role="status"
      aria-live="polite"
      data-testid="toast-stack"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast-in pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-2xl text-xs ${toneClasses[t.tone] ?? toneClasses.ivory}`}
          data-testid="toast"
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${dotClasses[t.tone] ?? dotClasses.ivory}`} />
          <span>{t.message}</span>
          {t.actionLabel && (
            <button
              type="button"
              onClick={() => {
                t.onAction?.()
                onDismiss?.(t.id)
              }}
              className="ml-1 inline-flex items-center justify-center px-2.5 py-1 rounded-none border border-ivory bg-ivory text-obsidian text-[11px] font-mono uppercase tracking-[0.08em] font-medium hover:bg-transparent hover:text-ivory transition-colors"
            >
              {t.actionLabel}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
