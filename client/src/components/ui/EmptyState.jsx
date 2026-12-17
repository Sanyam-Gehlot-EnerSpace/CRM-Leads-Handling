/**
 * FILE: client/src/components/ui/EmptyState.jsx
 * PURPOSE (plain English): Shows a friendly, clear message whenever a list, search, or chart has no data yet (or failed to load).
 * TECHNICAL NOTES: Accepts custom Lucide icon, title, description, and optional action button slot.
 */

import { Inbox } from 'lucide-react';
import { HeroOrb3D } from './HeroOrb3D.jsx';

/**
 * Empty or error state placeholder card content.
 * What: Centers an icon badge (with optional 3D orb accent), headline, explanation, and optional CTA button.
 * Why: Prevents blank white gaps when filters return zero leads or an error occurs.
 * Returns: Centered JSX block.
 */
export function EmptyState({
  icon = Inbox,
  title = 'Nothing here yet',
  description = 'Try adjusting your filters or adding a new record.',
  action = null,
  orb = false,
}) {
  const IconComponent = icon;
  return (
    <div className="relative flex flex-col items-center justify-center text-center py-12 px-4 overflow-hidden">
      {orb ? (
        <div className="mb-3">
          <HeroOrb3D size={84} />
        </div>
      ) : (
        <div className="w-12 h-12 rounded-2xl bg-indigoPrimary/10 text-indigoPrimary flex items-center justify-center mb-3">
          <IconComponent className="w-6 h-6" />
        </div>
      )}
      <h3 className="text-base font-bold text-ink">{title}</h3>
      <p className="text-sm text-muted max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
