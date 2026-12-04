/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: 'rgb(var(--c-base) / <alpha-value>)',
        panel: 'rgb(var(--c-panel) / <alpha-value>)',
        elev: 'rgb(var(--c-elev) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        up: 'rgb(var(--c-up) / <alpha-value>)',
        brand: 'rgb(var(--c-up) / <alpha-value>)',
        risk: 'rgb(var(--c-risk) / <alpha-value>)',
        neutral: 'rgb(var(--c-neutral) / <alpha-value>)',
        blue: 'rgb(var(--c-neutral) / <alpha-value>)',
        amber: 'rgb(var(--c-amber) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        dim: 'rgb(var(--c-dim) / <alpha-value>)',
        slate: {
          100: 'rgb(var(--c-slate-100) / <alpha-value>)',
          200: 'rgb(var(--c-slate-200) / <alpha-value>)',
          300: 'rgb(var(--c-slate-300) / <alpha-value>)',
          400: 'rgb(var(--c-slate-400) / <alpha-value>)',
          500: 'rgb(var(--c-slate-500) / <alpha-value>)',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'SFMono-Regular', 'Consolas', 'monospace'],
        sans: ['Inter', 'PingFang SC', 'Microsoft YaHei', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.9rem',
        '2xl': '1.15rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        soft: 'var(--shadow)',
      },
      maxWidth: {
        content: '1180px',
      },
    },
  },
  plugins: [],
}
