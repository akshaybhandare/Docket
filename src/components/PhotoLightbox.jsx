import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useFocusTrap } from '../lib/useFocusTrap'

const navBtn =
  'lightbox-control shrink-0 rounded-none border-0 bg-transparent p-2.5 text-bandMuted hover:text-bandText transition-colors disabled:opacity-30 disabled:cursor-not-allowed'

function clampIndex(index, total) {
  if (total <= 0) return 0
  return Math.min(Math.max(Number(index) || 0, 0), total - 1)
}

// Full-screen viewer scoped to one order's photos. It always renders on a dark
// canvas, so text uses the band tokens (which stay light in both themes) rather
// than `text-ivory` (which flips to ink in the light theme).
export function PhotoLightbox({
  photos = [],
  initialIndex = 0,
  title = '',
  captionFor,
  urlFor,
  onClose,
}) {
  const total = photos.length
  const [index, setIndex] = useState(() => clampIndex(initialIndex, total))
  const trapRef = useFocusTrap(total > 0)
  const closeRef = useRef(null)

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose?.()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setIndex((current) => (total < 2 ? current : (current - 1 + total) % total))
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setIndex((current) => (total < 2 ? current : (current + 1) % total))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, total])

  if (total === 0) return null

  const safeIndex = clampIndex(index, total)
  const current = photos[safeIndex]
  const caption = captionFor?.(current) || current

  function navigate(delta) {
    setIndex((value) => (total < 2 ? value : (value + delta + total) % total))
  }

  return (
    <div
      ref={trapRef}
      data-testid="photo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={title ? `Photo viewer — ${title}` : 'Photo viewer'}
      className="photo-lightbox fixed inset-0 z-[60] bg-black/95 flex flex-col"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/15">
        <p className="m-0 text-[11px] font-mono uppercase tracking-[0.16em] text-bandMuted tabular-nums">
          {title ? `${title} · ` : ''}
          {safeIndex + 1} / {total}
        </p>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close photo viewer"
          className="lightbox-control shrink-0 rounded-none border-0 bg-transparent p-2 text-bandMuted hover:text-bandText transition-colors"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center gap-2 sm:gap-4 p-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Previous photo"
          disabled={total < 2}
          className={navBtn}
        >
          <ChevronLeft size={22} />
        </button>

        <figure
          className="m-0 min-w-0 max-w-full max-h-full flex flex-col items-center gap-3"
          onClick={(event) => event.stopPropagation()}
        >
          <img
            src={urlFor?.(current)}
            alt={caption}
            className="max-h-[76vh] max-w-full object-contain"
          />
          <figcaption className="max-w-[70ch] text-center text-xs font-mono text-bandText break-words m-0">
            {caption}
          </figcaption>
        </figure>

        <button
          type="button"
          onClick={() => navigate(1)}
          aria-label="Next photo"
          disabled={total < 2}
          className={navBtn}
        >
          <ChevronRight size={22} />
        </button>
      </div>
    </div>
  )
}
