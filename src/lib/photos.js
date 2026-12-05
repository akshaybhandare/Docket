// Media compression + caption helpers (P2).
//
// Browser-native only: no dependencies. Compression is best-effort — any
// decode/canvas failure returns the original file so uploads never stall.

// Decimal megabytes keeps the spec's "1.5 MB" unambiguous (1_500_000 bytes).
export const COMPRESS_THRESHOLD_BYTES = 1_500_000
export const COMPRESS_MAX_DIM = 1600
export const COMPRESS_QUALITY = 0.85
export const CAPTION_MAX_LENGTH = 500

export function shouldCompress(file) {
  if (!file) return false
  const type = String(file.type ?? '')
  if (!type.startsWith('image/')) return false
  const size = Number(file.size)
  return Number.isFinite(size) && size > COMPRESS_THRESHOLD_BYTES
}

export function validateCaption(text) {
  if (text == null) return ''
  return String(text).trim().slice(0, CAPTION_MAX_LENGTH)
}

function defaultCreateCanvas(width, height) {
  if (typeof document === 'undefined') throw new Error('canvas unavailable')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob)
          else reject(new Error('canvas produced no blob'))
        },
        type,
        quality
      )
      return
    }
    if (typeof canvas.convertToBlob === 'function') {
      canvas.convertToBlob({ type, quality }).then(resolve, reject)
      return
    }
    reject(new Error('canvas cannot export a blob'))
  })
}

// Shared upload pipeline: every source (drag, browse, camera, clipboard) goes
// through the same best-effort compression before it reaches PocketBase.
export async function prepareFilesForUpload(files = []) {
  const list = Array.from(files ?? [])
  if (list.length === 0) return []
  return Promise.all(list.map((file) => compressImage(file)))
}

export async function compressImage(
  file,
  {
    maxDim = COMPRESS_MAX_DIM,
    quality = COMPRESS_QUALITY,
    createImageBitmap: decode = typeof createImageBitmap === 'function' ? createImageBitmap : null,
    createCanvas = defaultCreateCanvas,
  } = {}
) {
  if (!shouldCompress(file)) return file

  let bitmap
  try {
    if (typeof decode !== 'function') throw new Error('createImageBitmap unavailable')
    bitmap = await decode(file)

    const sourceWidth = Number(bitmap?.width)
    const sourceHeight = Number(bitmap?.height)
    if (!(sourceWidth > 0) || !(sourceHeight > 0)) throw new Error('invalid image dimensions')

    const scale = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight))
    const width = Math.max(1, Math.round(sourceWidth * scale))
    const height = Math.max(1, Math.round(sourceHeight * scale))

    const canvas = createCanvas(width, height)
    const context = canvas?.getContext?.('2d')
    if (!context) throw new Error('canvas context unavailable')

    context.drawImage(bitmap, 0, 0, width, height)
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality)

    if (typeof File !== 'undefined') {
      return new File([blob], file.name || 'photo.jpg', {
        type: blob.type || 'image/jpeg',
        lastModified: file.lastModified ?? Date.now(),
      })
    }
    return blob
  } catch {
    return file
  } finally {
    try {
      bitmap?.close?.()
    } catch {
      // best-effort cleanup only
    }
  }
}
