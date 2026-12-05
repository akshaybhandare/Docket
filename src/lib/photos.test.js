import { describe, expect, it, vi } from 'vitest'
import {
  CAPTION_MAX_LENGTH,
  COMPRESS_MAX_DIM,
  COMPRESS_QUALITY,
  COMPRESS_THRESHOLD_BYTES,
  compressImage,
  shouldCompress,
  validateCaption,
} from './photos'

function fileOf({ name = 'photo.jpg', type = 'image/jpeg', size = 0 } = {}) {
  return { name, type, size }
}

describe('compression constants', () => {
  it('uses the approved 1.5 MB threshold, 1600 px max, JPEG 0.85', () => {
    // Decimal megabytes (1.5 × 1_000_000) is the documented phone-photo cut-off.
    expect(COMPRESS_THRESHOLD_BYTES).toBe(1_500_000)
    expect(COMPRESS_MAX_DIM).toBe(1600)
    expect(COMPRESS_QUALITY).toBe(0.85)
    expect(CAPTION_MAX_LENGTH).toBe(500)
  })
})

describe('shouldCompress', () => {
  it('compresses image files strictly larger than 1.5 MB', () => {
    expect(shouldCompress(fileOf({ size: COMPRESS_THRESHOLD_BYTES + 1 }))).toBe(true)
  })

  it('leaves a file exactly at the threshold untouched', () => {
    expect(shouldCompress(fileOf({ size: COMPRESS_THRESHOLD_BYTES }))).toBe(false)
  })

  it('leaves smaller image files untouched', () => {
    expect(shouldCompress(fileOf({ size: 640_000 }))).toBe(false)
  })

  it('ignores non-image files even when they are huge', () => {
    expect(shouldCompress(fileOf({ type: 'application/pdf', size: 9_000_000 }))).toBe(false)
    expect(shouldCompress(fileOf({ type: 'video/mp4', size: 9_000_000 }))).toBe(false)
  })

  it('returns false for missing files and unknown sizes', () => {
    expect(shouldCompress(null)).toBe(false)
    expect(shouldCompress(undefined)).toBe(false)
    expect(shouldCompress({ type: 'image/jpeg' })).toBe(false)
  })
})

describe('validateCaption', () => {
  it('maps null and undefined to an empty string', () => {
    expect(validateCaption(null)).toBe('')
    expect(validateCaption(undefined)).toBe('')
  })

  it('trims surrounding whitespace', () => {
    expect(validateCaption('  hand-embroidered hem  ')).toBe('hand-embroidered hem')
  })

  it('keeps captions up to 500 characters', () => {
    const text = 'a'.repeat(CAPTION_MAX_LENGTH)
    expect(validateCaption(text)).toBe(text)
  })

  it('clamps captions longer than 500 characters after trimming', () => {
    const text = `  ${'a'.repeat(CAPTION_MAX_LENGTH + 25)}  `
    expect(validateCaption(text)).toBe('a'.repeat(CAPTION_MAX_LENGTH))
  })
})

describe('compressImage', () => {
  it('returns the original file unchanged below the threshold', async () => {
    const file = fileOf({ size: 100 })
    const createImageBitmap = vi.fn()

    expect(await compressImage(file, { createImageBitmap })).toBe(file)
    expect(createImageBitmap).not.toHaveBeenCalled()
  })

  it('returns the original file unchanged for non-image types', async () => {
    const file = fileOf({ type: 'application/pdf', size: 9_000_000 })
    const createImageBitmap = vi.fn()

    expect(await compressImage(file, { createImageBitmap })).toBe(file)
    expect(createImageBitmap).not.toHaveBeenCalled()
  })

  it('falls back to the original file when decoding fails', async () => {
    const file = fileOf({ size: 2_000_000 })
    const createImageBitmap = vi.fn().mockRejectedValue(new Error('HEIC unsupported'))

    expect(await compressImage(file, { createImageBitmap })).toBe(file)
  })

  it('falls back to the original file when the canvas context is unavailable', async () => {
    const file = fileOf({ size: 2_000_000 })
    const createImageBitmap = vi.fn().mockResolvedValue({ width: 3200, height: 1200 })
    const createCanvas = vi.fn(() => ({ width: 1600, height: 600, getContext: () => null }))

    expect(await compressImage(file, { createImageBitmap, createCanvas })).toBe(file)
  })

  it('downscales the longest edge to 1600 px preserving aspect and JPEG 0.85', async () => {
    const file = fileOf({ name: 'phone.jpg', size: 2_000_000 })
    const bitmap = { width: 3200, height: 1200, close: vi.fn() }
    const createImageBitmap = vi.fn().mockResolvedValue(bitmap)
    const drawImage = vi.fn()
    const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' })
    const toBlob = vi.fn((callback) => callback(blob))
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage })),
      toBlob,
    }
    const createCanvas = vi.fn((width, height) => {
      canvas.width = width
      canvas.height = height
      return canvas
    })

    const result = await compressImage(file, { createImageBitmap, createCanvas })

    expect(createCanvas).toHaveBeenCalledWith(1600, 600)
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1600, 600)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85)
    expect(result).not.toBe(file)
    expect(result.name).toBe('phone.jpg')
    expect(result.type).toBe('image/jpeg')
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('does not upscale images already within the max dimension', async () => {
    const file = fileOf({ size: 2_000_000 })
    const bitmap = { width: 800, height: 600, close: vi.fn() }
    const createImageBitmap = vi.fn().mockResolvedValue(bitmap)
    const toBlob = vi.fn((callback) => callback(new Blob(['x'], { type: 'image/jpeg' })))
    const createCanvas = vi.fn((width, height) => ({
      width,
      height,
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob,
    }))

    await compressImage(file, { createImageBitmap, createCanvas })

    expect(createCanvas).toHaveBeenCalledWith(800, 600)
  })

  it('honours explicit maxDim and quality options', async () => {
    const file = fileOf({ size: 2_000_000 })
    const bitmap = { width: 4000, height: 2000, close: vi.fn() }
    const createImageBitmap = vi.fn().mockResolvedValue(bitmap)
    const toBlob = vi.fn((callback) => callback(new Blob(['x'], { type: 'image/jpeg' })))
    const createCanvas = vi.fn((width, height) => ({
      width,
      height,
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob,
    }))

    await compressImage(file, {
      createImageBitmap,
      createCanvas,
      maxDim: 1000,
      quality: 0.7,
    })

    expect(createCanvas).toHaveBeenCalledWith(1000, 500)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.7)
  })
})
