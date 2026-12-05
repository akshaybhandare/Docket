const sectionLabel =
  'm-0 block text-[11px] font-mono uppercase tracking-[0.16em] text-stone'

const textAreaClass =
  'mt-2 block w-full rounded-none border hairline bg-obsidian px-3.5 py-3 text-sm leading-relaxed text-ivory placeholder:text-stone/50 resize-y focus:outline-none focus:border-terracotta/60 transition-colors read-only:text-stone/80'

/**
 * Shared two-section free-text UI for customer notes/measurements.
 *
 * The profile block is the persistent text; the consignment block belongs to
 * this order only. Both are plain textareas — no measurement rows or units.
 */
export function CustomerSections({
  profileText = '',
  consignmentText = '',
  onProfileChange,
  onConsignmentChange,
  profileReadOnly = false,
  onEditProfile,
  showRemember = false,
  rememberProfile = false,
  onRememberChange,
  customerName = '',
  disabled = false,
  idPrefix = 'customer',
  profileActions = null,
}) {
  const profileId = `${idPrefix}-profile-text`
  const consignmentId = `${idPrefix}-consignment-text`
  const profileEditable = !profileReadOnly && typeof onProfileChange === 'function'
  const consignmentEditable = typeof onConsignmentChange === 'function'

  return (
    <div className="space-y-5" data-testid="customer-sections">
      <section className="border-t hairline pt-4">
        <div className="flex items-start justify-between gap-3">
          <label htmlFor={profileId} className={sectionLabel}>
            CUSTOMER PROFILE · REMEMBERED
          </label>
          {profileReadOnly && onEditProfile && (
            <button
              type="button"
              onClick={onEditProfile}
              disabled={disabled}
              className="shrink-0 rounded-none border-0 bg-transparent p-0 text-[11px] font-mono uppercase tracking-[0.12em] text-terracotta hover:text-terracotta/80 transition-colors disabled:opacity-60"
            >
              Edit profile
            </button>
          )}
        </div>
        <textarea
          id={profileId}
          value={profileText}
          onChange={(e) => onProfileChange?.(e.target.value)}
          readOnly={!profileEditable}
          disabled={disabled}
          rows={4}
          placeholder="Remembered notes and measurements for this customer…"
          className={textAreaClass}
        />
        {showRemember && (
          <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-stone">
            <input
              type="checkbox"
              checked={rememberProfile}
              onChange={(e) => onRememberChange?.(e.target.checked)}
              disabled={disabled}
              className="h-3.5 w-3.5 rounded-none border hairline accent-terracotta"
            />
            <span>Remember for {customerName || 'this customer'}</span>
          </label>
        )}
        {profileActions && <div className="mt-2.5">{profileActions}</div>}
      </section>

      <section className="border-t hairline pt-4">
        <label htmlFor={consignmentId} className={sectionLabel}>
          THIS CONSIGNMENT
        </label>
        <textarea
          id={consignmentId}
          value={consignmentText}
          onChange={(e) => onConsignmentChange?.(e.target.value)}
          readOnly={!consignmentEditable}
          disabled={disabled}
          rows={4}
          placeholder="Notes and measurements specific to this consignment…"
          className={textAreaClass}
        />
      </section>
    </div>
  )
}
