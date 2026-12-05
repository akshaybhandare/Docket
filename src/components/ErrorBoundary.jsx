import { Component } from 'react'

export class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen atelier-bg flex items-center justify-center p-6" role="alert">
          <div className="max-w-md w-full rounded-2xl bg-charcoal border hairline-strong p-6">
            <h1 className="font-editorial text-2xl text-ivory font-medium mt-0 mb-2">
              Something broke on the board
            </h1>
            <p className="text-xs text-stone leading-relaxed m-0">
              Reload the page to try again. If it keeps happening, check the browser console and
              PocketBase.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary mt-4 px-4 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold hover:bg-ivory/90 transition-colors border-0"
            >
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
