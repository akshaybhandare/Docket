import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'

// Header install affordance. Browsers only fire `beforeinstallprompt` when the
// app is installable; until then this renders nothing (and on iOS it never
// renders — Add to Home Screen works through the apple meta tags).
export function InstallButton() {
  const [promptEvent, setPromptEvent] = useState(null)

  useEffect(() => {
    function onBeforeInstallPrompt(event) {
      event.preventDefault()
      setPromptEvent(event)
    }
    function onInstalled() {
      setPromptEvent(null)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!promptEvent) return null

  async function handleInstall() {
    const event = promptEvent
    // Hide for the session as soon as the native prompt opens; whichever
    // outcome the user picks, we do not offer it again this session.
    setPromptEvent(null)
    try {
      await event.prompt()
      await event.userChoice?.catch?.(() => {})
    } catch {
      // Prompt unavailable (already installed, browser policy) — stay hidden.
    }
  }

  return (
    <button
      type="button"
      onClick={handleInstall}
      aria-label="Install Docket"
      title="Install Docket"
      data-testid="install-button"
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-elevated border hairline px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-stone hover:text-ivory hover:border-ivory/25 transition-colors"
    >
      <Download size={12} aria-hidden="true" />
      <span className="hidden sm:inline">Install</span>
    </button>
  )
}
