/**
 * FILE: client/src/components/ui/HeroOrb3D.jsx
 * PURPOSE (plain English): Displays a lightweight, floating 3D glass funnel emblem on the sign-in screen and empty states without slowing down page load.
 * TECHNICAL NOTES: Pure CSS 3D transforms with zero WebGL/Three.js bundle weight. Automatically simplifies when `prefers-reduced-motion` or `high-contrast` is active.
 */

import { Sparkles } from 'lucide-react';
import { useTheme } from '../../styles/themeContext.jsx';

/**
 * Pure CSS 3D floating orb emblem.
 * What: Renders layered translucent rings rotating gently around a central indigo core.
 * Why: Adds signature 3D polish to LoginPage and empty states with <1KB bundle cost.
 * Returns: Decorative 3D emblem JSX.
 */
export function HeroOrb3D({ size = 'md' }) {
  const { theme } = useTheme();
  const dim = size === 'sm' ? 'w-16 h-16' : 'w-24 h-24';

  if (theme === 'high-contrast') {
    return (
      <div
        aria-hidden="true"
        className={`${dim} mx-auto rounded-3xl border-2 border-white bg-black flex items-center justify-center`}
      >
        <Sparkles className="w-8 h-8 text-[#FFE600]" />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className={`relative ${dim} mx-auto flex items-center justify-center`}>
      <div className="hero-orb-ring hero-orb-ring-1" />
      <div className="hero-orb-ring hero-orb-ring-2" />
      <div className="relative z-10 w-12 h-12 rounded-2xl bg-gradient-to-br from-indigoPrimary via-[#585DC7] to-lavender text-white shadow-depth-4 flex items-center justify-center">
        <Sparkles className="w-5 h-5" />
      </div>
    </div>
  );
}
