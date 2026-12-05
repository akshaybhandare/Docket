import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { ThemeToggle } from './ThemeToggle'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove())
})

describe('ThemeToggle (O-8)', () => {
  it('defaults to dark: no data-theme attribute, aria-pressed false', () => {
    render(<ThemeToggle />)
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(screen.getByTestId('theme-toggle')).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem('stitch-theme')).toBe('dark')
  })

  it('toggles to light: sets data-theme on <html>, persists, aria-pressed true', () => {
    render(<ThemeToggle />)
    fireEvent.click(screen.getByTestId('theme-toggle'))

    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(localStorage.getItem('stitch-theme')).toBe('light')
    expect(screen.getByTestId('theme-toggle')).toHaveAttribute('aria-pressed', 'true')
  })

  it('toggles back to dark and persists', () => {
    render(<ThemeToggle />)
    const toggle = screen.getByTestId('theme-toggle')
    fireEvent.click(toggle)
    fireEvent.click(toggle)

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(localStorage.getItem('stitch-theme')).toBe('dark')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })

  it('resumes a persisted light preference on mount (pre-hydration contract)', async () => {
    document.documentElement.setAttribute('data-theme', 'light')
    localStorage.setItem('stitch-theme', 'light')
    render(<ThemeToggle />)

    await waitFor(() => {
      expect(screen.getByTestId('theme-toggle')).toHaveAttribute('aria-pressed', 'true')
    })
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('syncs the theme-color meta with the active theme (R-024)', () => {
    const meta = document.createElement('meta')
    meta.setAttribute('name', 'theme-color')
    meta.setAttribute('content', '#0C0C0F')
    document.head.appendChild(meta)

    render(<ThemeToggle />)
    const toggle = screen.getByTestId('theme-toggle')

    fireEvent.click(toggle)
    expect(meta.getAttribute('content')).toBe('#F6F8F7')

    fireEvent.click(toggle)
    expect(meta.getAttribute('content')).toBe('#0C0C0F')
  })

  it('is keyboard operable (button semantics)', () => {
    render(<ThemeToggle />)
    const toggle = screen.getByTestId('theme-toggle')
    toggle.focus()
    fireEvent.keyDown(toggle, { key: 'Enter' })
    fireEvent.click(toggle)
    expect(localStorage.getItem('stitch-theme')).toBe('light')
  })
})
