/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: 'rgb(var(--c-obsidian) / <alpha-value>)',
        charcoal: 'rgb(var(--c-charcoal) / <alpha-value>)',
        elevated: 'rgb(var(--c-elevated) / <alpha-value>)',
        ivory: 'rgb(var(--c-ivory) / <alpha-value>)',
        stone: 'rgb(var(--c-stone) / <alpha-value>)',
        slateMuted: 'rgb(var(--c-slate-muted) / <alpha-value>)',
        terracotta: 'rgb(var(--c-terracotta) / <alpha-value>)',
        sage: 'rgb(var(--c-sage) / <alpha-value>)',
        crimson: 'rgb(var(--c-crimson) / <alpha-value>)',
        link: 'rgb(var(--c-link) / <alpha-value>)',
        carbon: 'rgb(var(--c-carbon) / <alpha-value>)',
        bandText: 'rgb(var(--c-band-text) / <alpha-value>)',
        bandMuted: 'rgb(var(--c-band-muted) / <alpha-value>)',
        bandWarn: 'rgb(var(--c-band-warn) / <alpha-value>)',
        bandReady: 'rgb(var(--c-band-ready) / <alpha-value>)',
        bandProgress: 'rgb(var(--c-band-progress) / <alpha-value>)',
      },
      fontFamily: {
        editorial: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      transitionTimingFunction: {
        atelier: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      transitionDuration: {
        atelier: '180ms',
      },
      boxShadow: {
        'ready-glow': '0 0 24px rgba(94, 186, 138, 0.12)',
        drawer: '-24px 0 64px rgba(0, 0, 0, 0.45)',
        modal: '0 28px 80px rgba(0, 0, 0, 0.5)',
      },
    },
  },
  plugins: [],
}
