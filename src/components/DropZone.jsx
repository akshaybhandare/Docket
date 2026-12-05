import { useRef, useState } from 'react'
import { Camera, ImagePlus, X } from 'lucide-react'

export function DropZone({ files, onFiles, onRemove, disabled = false }) {
  const [over, setOver] = useState(false)
  const inputRef = useRef(null)
  const cameraRef = useRef(null)

  function handleList(fileList) {
    const next = Array.from(fileList ?? []).filter((f) => f.type.startsWith('image/'))
    if (next.length) onFiles(next)
  }

  // Clipboard paste is additive: only image items enter the upload pipeline,
  // everything else (text, links) is left to the focused field.
  function handlePaste(event) {
    if (disabled) return
    const items = event.clipboardData?.items ?? []
    const pasted = []
    for (const item of items) {
      if (item?.kind !== 'file') continue
      if (!String(item.type ?? '').startsWith('image/')) continue
      const file = item.getAsFile?.()
      if (file) pasted.push(file)
    }
    if (pasted.length) {
      event.preventDefault?.()
      onFiles(pasted)
    }
  }

  return (
    <div data-testid="dropzone" onPaste={handlePaste}>
      <div className="flex items-stretch gap-2">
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
          className={`flex-1 min-w-0 rounded-xl border border-dashed px-3 py-3 flex items-center gap-2 cursor-pointer transition-colors ${
            over
              ? 'border-terracotta/60 bg-terracotta/10'
              : 'border-white/[0.12] bg-obsidian/40 hover:border-ivory/25'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <ImagePlus size={15} className="text-stone shrink-0" aria-hidden="true" />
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

        <button
          type="button"
          onClick={() => !disabled && cameraRef.current?.click()}
          disabled={disabled}
          aria-label="Camera"
          className="shrink-0 rounded-xl border border-dashed border-white/[0.12] bg-obsidian/40 px-3 flex flex-col items-center justify-center gap-1 text-[10px] font-mono uppercase tracking-[0.12em] text-stone hover:border-ivory/25 hover:text-ivory transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Camera size={15} aria-hidden="true" />
          Camera
        </button>
        <input
          ref={cameraRef}
          data-testid="camera-input"
          type="file"
          accept="image/*"
          capture="environment"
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
