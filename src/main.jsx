import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import { registerAppSW, shouldRegisterSW } from './lib/pwa'

// Production builds only — Vite dev keeps the service worker inactive.
if (shouldRegisterSW(import.meta.env)) {
  registerAppSW().catch(() => {
    // Registration unavailable (private mode, unsupported context) — the app
    // still works as a normal web page.
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
