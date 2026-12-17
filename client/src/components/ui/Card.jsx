/**
 * FILE: client/src/components/ui/Card.jsx
 * PURPOSE (plain English): Provides the soft, rounded white card container used across the entire platform, powered by `Surface3D` for tactile depth and optional 3D tilt/glare.
 * TECHNICAL NOTES: Thin wrapper around `Surface3D` so all existing `<Card>` usages inherit the 3D depth system automatically.
 */

import { Surface3D } from './Surface3D.jsx';

/**
 * Rounded dashboard card container built on `Surface3D`.
 * What: Renders elevated card with optional `tilt`, `hover`, `highlight`, and `hot` border.
 * Why: Centralizes card depth tokens and 3D interactions across the entire UI.
 * Returns: `Surface3D` JSX element.
 */
export function Card({
  children,
  className = '',
  hover = false,
  highlight = false,
  tilt = false,
  hot = false,
  elevation = 2,
  ...props
}) {
  return (
    <Surface3D
      elevation={elevation}
      tilt={tilt}
      hover={hover}
      highlight={highlight}
      hot={hot}
      className={className}
      {...props}
    >
      {children}
    </Surface3D>
  );
}
