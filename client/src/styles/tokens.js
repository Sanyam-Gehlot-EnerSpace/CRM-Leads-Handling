/**
 * FILE: client/src/styles/tokens.js
 * PURPOSE (plain English): Keeps the exact brand color codes, theme chart palettes, and status badge metadata in one place so charts, icons, and badges always match Light, Dark, and High Contrast themes.
 * TECHNICAL NOTES: Provides static `COLORS`, `getChartColors(theme)`, and `STATUS_META` with semantic icon identifiers.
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
  muted: '#6C728F',
});

const THEME_CHART_COLORS = Object.freeze({
  light: COLORS,
  dark: {
    indigoPrimary: '#818CF8',
    accentGreen: '#6ED380',
    lavender: '#8B91E8',
    skyBlue: '#60AFF5',
    peach: '#F5B86B',
    trackGrey: '#2E3558',
    surface: '#14182C',
    ink: '#F1F5F9',
    muted: '#A2AAC6',
  },
  'high-contrast': {
    indigoPrimary: '#FFE600',
    accentGreen: '#6BFF8B',
    lavender: '#D2D7FF',
    skyBlue: '#7AD7FF',
    peach: '#FFBE5C',
    trackGrey: '#404040',
    surface: '#0A0A0A',
    ink: '#FFFFFF',
    muted: '#E0E0E0',
  },
});

/**
 * Returns theme-calibrated hex colors for Recharts fills, SVG gauges, gridlines, and axis ticks.
 * What: Maps `'light' | 'dark' | 'high-contrast'` to accessible hex palettes.
 * Why: Recharts SVG attributes require concrete hex/rgb strings rather than Tailwind utility classes.
 * Returns: Palette object matching `COLORS` keys.
 */
export function getChartColors(theme = 'light') {
  return THEME_CHART_COLORS[theme] || THEME_CHART_COLORS.light;
}

export const STATUS_META = Object.freeze({
  new: {
    label: 'New',
    icon: 'sparkles',
    bg: 'bg-[#EEF0FF] [data-theme=dark]_&:bg-[#2A2F5E] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    text: 'text-[#3B3F9E] [data-theme=dark]_&:text-[#B9BDF7] [data-theme=high-contrast]_&:text-[#FFE600]',
    dot: 'bg-[#3B3F9E] [data-theme=dark]_&:bg-[#818CF8] [data-theme=high-contrast]_&:bg-[#FFE600]',
  },
  contacted: {
    label: 'Contacted',
    icon: 'phone',
    bg: 'bg-[#E7F4FE] [data-theme=dark]_&:bg-[#1B3A57] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    text: 'text-[#1D6FA5] [data-theme=dark]_&:text-[#8CC4F8] [data-theme=high-contrast]_&:text-[#7AD7FF]',
    dot: 'bg-[#8CC4F8]',
  },
  qualified: {
    label: 'Qualified',
    icon: 'star',
    bg: 'bg-[#FFF3E0] [data-theme=dark]_&:bg-[#4A361A] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    text: 'text-[#A66316] [data-theme=dark]_&:text-[#F7C98B] [data-theme=high-contrast]_&:text-[#FFBE5C]',
    dot: 'bg-[#F7C98B]',
  },
  converted: {
    label: 'Converted',
    icon: 'check',
    bg: 'bg-[#EAF8E8] [data-theme=dark]_&:bg-[#1E4627] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    text: 'text-[#246A21] [data-theme=dark]_&:text-[#8FD18A] [data-theme=high-contrast]_&:text-[#6BFF8B]',
    dot: 'bg-[#8FD18A]',
  },
  lost: {
    label: 'Lost',
    icon: 'x',
    bg: 'bg-[#F2F3F7] [data-theme=dark]_&:bg-[#2B304A] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:border-2 [data-theme=high-contrast]_&:border-white',
    text: 'text-[#5A5F78] [data-theme=dark]_&:text-[#CBD5E1] [data-theme=high-contrast]_&:text-white',
    dot: 'bg-[#8A8FA8]',
  },
});
