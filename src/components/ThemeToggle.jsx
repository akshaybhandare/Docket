import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

const STORAGE_KEY = 'stitch-theme'
const THEME_COLOR = { dark: '#0C0C0F', light: '#F6F8F7' }

function readTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function applyTheme(theme) {
  if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light')
  else document.documentElement.removeAttribute('data-theme')

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', THEME_COLOR[theme] ?? THEME_COLOR.dark)

  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // storage unavailable — theme applies for this session only
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    const existing = document.documentElement.getAttribute('data-theme')
    if (existing) return existing === 'light' ? 'light' : 'dark'
    return readTheme()
  })

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const isLight = theme === 'light'

  return (
    <button
      type="button"
      onClick={() => setTheme(isLight ? 'dark' : 'light')}
      aria-pressed={isLight}
      aria-label={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
      title={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
      data-testid="theme-toggle"
      className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-elevated border hairline text-stone hover:text-ivory hover:border-ivory/25 transition-colors p-0"
    >
      {isLight ? <Moon size={14} strokeWidth={1.8} /> : <Sun size={14} strokeWidth={1.8} />}
      <span className="theme-label" aria-hidden="true">
        {isLight ? 'Light' : 'Dark'}
      </span>
    </button>
  )
}
