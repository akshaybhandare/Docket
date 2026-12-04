import { useState } from 'react'
import { Plus } from 'lucide-react'
import { canUsePocketBase } from './pocketbase'

export default function App() {
  const [open, setOpen] = useState(false)
  const connected = canUsePocketBase()

  return (
    <main className="app-shell">
      <section className="welcome-panel">
        <p className="eyebrow">React · Vite · PocketBase</p>
        <h1>Atelier <em>Flow</em></h1>
        <p className="intro">A clean foundation is ready for the product you describe next.</p>
        <div className={`connection ${connected ? 'online' : ''}`}>
          <span /> {connected ? 'PocketBase endpoint configured' : 'Demo mode · add VITE_POCKETBASE_URL to connect PocketBase'}
        </div>
        <button className="primary" onClick={() => setOpen(true)}><Plus size={16} /> Start defining the workflow</button>
      </section>
      {open && <div className="notice" role="dialog" aria-modal="true"><button aria-label="Close" onClick={() => setOpen(false)}>×</button><h2>Foundation ready</h2><p>The visual direction can follow the provided reference, while the screens, data model, and flows will be driven by your actual requirements.</p></div>}
    </main>
  )
}
