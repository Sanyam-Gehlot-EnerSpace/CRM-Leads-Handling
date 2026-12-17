/**
 * FILE: client/src/components/ui/Surface3D.jsx
 * PURPOSE (plain English): Provides our signature 3D-feel depth container with 5 elevation shadow layers, inner glass highlights, and subtle mouse-tracking tilt + spotlight glare on desktop.
 * TECHNICAL NOTES: Automatically disables tilt, glare, and blur when `theme === 'high-contrast'`, `prefers-reduced-motion` is active, or on coarse touch devices.
 */

import { useRef, useState } from 'react';
import clsx from 'clsx';
import { useTheme } from '../../styles/themeContext.jsx';
import { isTouchDevice, useReducedMotionSafe } from '../../styles/motion.js';

const ELEVATION_CLASSES = {
  1: 'shadow-depth-1',
  2: 'shadow-depth-2',
  3: 'shadow-depth-3',
  4: 'shadow-depth-4',
  5: 'shadow-depth-5',
};

/**
 * Reusable 3D elevation surface container with optional pointer-tracked tilt and spotlight glare.
 * What: Applies 5-level depth shadows, subtle inner rim light, and 3D perspective rotation on hover.
 * Why: Establishes one consistent tactile depth language across KPI cards, charts, Kanban cards, and modals.
 * Returns: Interactive `<div>` element.
 */
export function Surface3D({
  children,
  elevation = 2,
  tilt = false,
  hover = false,
  highlight = false,
  hot = false,
  className = '',
  style = {},
  ...props
}) {
  const ref = useRef(null);
  const { theme } = useTheme();
  const reducedMotion = useReducedMotionSafe();
  const [tiltState, setTiltState] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const enableTilt = tilt && theme !== 'high-contrast' && !reducedMotion && !isTouchDevice();

  const handleMouseMove = (e) => {
    if (!enableTilt || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const ry = (px - 0.5) * 6; // max ±3deg
    const rx = (0.5 - py) * 6;
    setTiltState({
      rx: Number(rx.toFixed(2)),
      ry: Number(ry.toFixed(2)),
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    if (tiltState.active) {
      setTiltState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    }
  };

  const transformStyle = enableTilt
    ? {
        transform: tiltState.active
          ? `perspective(900px) rotateX(${tiltState.rx}deg) rotateY(${tiltState.ry}deg) translateY(-2px)`
          : 'perspective(900px) rotateX(0deg) rotateY(0deg)',
        transition: tiltState.active ? 'transform 80ms ease-out' : 'transform 240ms ease-out',
      }
    : {};

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ ...transformStyle, ...style }}
      className={clsx(
        'relative surface-3d bg-white/95 rounded-card border border-white/80 p-5 transition-shadow duration-200',
        ELEVATION_CLASSES[elevation] || ELEVATION_CLASSES[2],
        hover && 'hover:-translate-y-0.5 hover:shadow-depth-4 motion-reduce:hover:translate-y-0',
        highlight && 'ring-2 ring-accentGreen ring-offset-2 ring-offset-surface',
        hot && 'hot-lead-ring',
        className
      )}
      {...props}
    >
      {enableTilt && tiltState.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-card opacity-60 transition-opacity"
          style={{
            background: `radial-gradient(circle at ${tiltState.gx}% ${tiltState.gy}%, rgba(255,255,255,0.35), transparent 58%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}
