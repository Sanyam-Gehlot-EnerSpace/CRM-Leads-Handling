/**
 * FILE: client/tailwind.config.js
 * PURPOSE (plain English): Defines the visual brand colors, rounded corners, and soft shadows used across the entire dashboard UI, backed by CSS variables so Light, Dark, and High Contrast themes switch cleanly.
 * TECHNICAL NOTES: Uses `<alpha-value>` RGB CSS variables defined in `client/src/index.css`.
 */

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        indigoPrimary: 'rgb(var(--indigo-rgb) / <alpha-value>)',
        accentGreen: 'rgb(var(--green-rgb) / <alpha-value>)',
        lavender: 'rgb(var(--lavender-rgb) / <alpha-value>)',
        skyBlue: 'rgb(var(--sky-rgb) / <alpha-value>)',
        peach: 'rgb(var(--peach-rgb) / <alpha-value>)',
        trackGrey: 'rgb(var(--track-rgb) / <alpha-value>)',
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
        cardBg: 'rgb(var(--card-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        muted: 'rgb(var(--muted-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        panel: '30px',
        card: '22px',
      },
      boxShadow: {
        soft: '0 12px 32px -12px rgba(30, 33, 64, 0.12)',
        card: '0 8px 24px -8px rgba(30, 33, 64, 0.08)',
        pill: '0 16px 36px -12px rgba(59, 63, 158, 0.18)',
        'depth-1': '0 2px 6px -2px rgba(30, 33, 64, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.7)',
        'depth-2': '0 8px 20px -6px rgba(30, 33, 64, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        'depth-3': '0 14px 30px -8px rgba(30, 33, 64, 0.13), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
        'depth-4': '0 22px 44px -12px rgba(59, 63, 158, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
        'depth-5': '0 30px 60px -16px rgba(30, 33, 64, 0.24), inset 0 1px 0 rgba(255, 255, 255, 1)',
      },
    },
  },
  plugins: [],
};
