/**
 * FILE: client/src/styles/motion.js
 * PURPOSE (plain English): Holds consistent animation spring speeds and reduced-motion/touch helpers so cards, drawers, and lists move smoothly without jarring jumps.
 * TECHNICAL NOTES: Shared Framer Motion presets honoring `prefers-reduced-motion`.
 */

import { useReducedMotion } from 'framer-motion';

export const SPRING_SNAPPY = { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 };
export const SPRING_GENTLE = { type: 'spring', stiffness: 260, damping: 26, mass: 0.9 };

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.045 },
  },
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: SPRING_GENTLE },
};

/**
 * Checks whether the current device primarily uses coarse touch input (phones/tablets).
 * What: Evaluates `matchMedia('(pointer: coarse)')` safely.
 * Why: Disables desktop hover-only 3D tilt/glare effects on touch screens.
 * Returns: Boolean.
 */
export function isTouchDevice() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Wrapper around Framer Motion's `useReducedMotion` with safe SSR fallback.
 * What: Returns true when user requests reduced motion.
 * Why: Keeps 3D tilt, parallax orbs, and confetti strictly opt-in for motion-sensitive users.
 * Returns: Boolean.
 */
export function useReducedMotionSafe() {
  const reduced = useReducedMotion();
  return Boolean(reduced);
}
