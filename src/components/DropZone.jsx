import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'

export function DropZone({ files, onFiles, onRemove, disabled = false }) {
  const [over, setOver] = useState(false)
  const inputRef = useRef(null)

  function handleList(fileList) {
    const next = Array.from(fileList).filter((f) => f.type.startsWith('image/'))
    if (next.length) onFiles(next)
  }

  return (
    <div data-testid="dropzone">
      <div
        onDragOver={(e) => {
          if (disabled) return
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (disabled) return
          e.preventDefault()
          setOver(false)
          handleList(e.dataTransfer.files)
        }}
        onClick={() => !disabled && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) inputRef.current?.click()
        }}
        className={`rounded-xl border border-dashed px-3 py-3 flex items-center gap-2 cursor-pointer transition-colors ${
          over
            ? 'border-terracotta/60 bg-terracotta/10'
            : 'border-white/[0.12] bg-obsidian/40 hover:border-ivory/25'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <ImagePlus size={15} className="text-stone shrink-0" />
        <span className="text-[11px] font-mono text-stone">
          Drop reference photos or click to browse
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          disabled={disabled}
          onChange={(e) => {
            handleList(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <span
              key={`${f.name}-${i}`}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-elevated border hairline text-[11px] text-ivory/85"
            >
              {f.name.length > 22 ? `${f.name.slice(0, 19)}…` : f.name}
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={`Remove ${f.name}`}
                className="text-stone hover:text-crimson transition-colors bg-transparent border-0 p-0"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
