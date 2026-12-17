/**
 * FILE: client/tailwind.config.js
 * PURPOSE (plain English): Defines the visual brand colors, rounded corners, and soft shadows used across the entire dashboard UI.
 * TECHNICAL NOTES: Custom Tailwind v3 theme tokens matching the Clinexa-inspired pastel/indigo design system in PLAN.md Phase 6.
 */

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        indigoPrimary: '#3B3F9E',
        accentGreen: '#8FD18A',
        lavender: '#B9BDF7',
        skyBlue: '#8CC4F8',
        peach: '#F7C98B',
        trackGrey: '#E8EAF2',
        surface: '#F3F5FC',
        ink: '#1E2140',
        muted: '#8A8FA8',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        panel: '30px',
        card: '22px',
      },
      boxShadow: {
        soft: '0 12px 32px -12px rgba(30, 33, 64, 0.08)',
        card: '0 8px 24px -8px rgba(30, 33, 64, 0.06)',
        pill: '0 16px 36px -12px rgba(59, 63, 158, 0.16)',
      },
    },
  },
  plugins: [],
};
