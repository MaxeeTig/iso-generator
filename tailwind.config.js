/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        panel: '#10131a',
        shell: '#090b10',
        line: 'rgba(255,255,255,0.08)',
        accent: '#6d7cff',
        accent2: '#8b5cf6',
        ok: '#22c55e',
        warn: '#f59e0b',
        err: '#ef4444',
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(109,124,255,.2), 0 10px 30px rgba(0,0,0,.35)',
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
}
