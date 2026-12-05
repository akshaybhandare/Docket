/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0C0C0F',
        charcoal: '#141419',
        elevated: '#1B1B22',
        ivory: '#F5F1EB',
        stone: '#9A958E',
        slateMuted: '#7A8294',
        terracotta: '#E8985E',
        sage: '#5EBA8A',
        crimson: '#E25C6E',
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
