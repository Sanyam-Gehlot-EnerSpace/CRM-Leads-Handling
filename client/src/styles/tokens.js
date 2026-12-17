/**
 * FILE: client/src/styles/tokens.js
 * PURPOSE (plain English): Keeps the exact brand color codes and status badge colors in one place so charts, icons, and badges always match the design system.
 * TECHNICAL NOTES: Mirrors Tailwind theme tokens from `tailwind.config.js` for use in Recharts, SVG fills, and dynamic status styling.
 */

export const COLORS = Object.freeze({
  indigoPrimary: '#3B3F9E',
  accentGreen: '#8FD18A',
  lavender: '#B9BDF7',
  skyBlue: '#8CC4F8',
  peach: '#F7C98B',
  trackGrey: '#E8EAF2',
  surface: '#F3F5FC',
  ink: '#1E2140',
  muted: '#8A8FA8',
});

export const STATUS_META = Object.freeze({
  new: {
    label: 'New',
    bg: 'bg-[#EEF0FF]',
    text: 'text-[#3B3F9E]',
    dot: 'bg-[#3B3F9E]',
  },
  contacted: {
    label: 'Contacted',
    bg: 'bg-[#E7F4FE]',
    text: 'text-[#1D6FA5]',
    dot: 'bg-[#8CC4F8]',
  },
  qualified: {
    label: 'Qualified',
    bg: 'bg-[#FFF3E0]',
    text: 'text-[#A66316]',
    dot: 'bg-[#F7C98B]',
  },
  converted: {
    label: 'Converted',
    bg: 'bg-[#EAF8E8]',
    text: 'text-[#2D7A2A]',
    dot: 'bg-[#8FD18A]',
  },
  lost: {
    label: 'Lost',
    bg: 'bg-[#F2F3F7]',
    text: 'text-[#6E738D]',
    dot: 'bg-[#8A8FA8]',
  },
});
