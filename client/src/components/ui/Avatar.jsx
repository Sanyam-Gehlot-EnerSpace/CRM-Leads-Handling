/**
 * FILE: client/src/components/ui/Avatar.jsx
 * PURPOSE (plain English): Shows a circular profile picture for a lead or team member, or cleanly falls back to colored initials if no photo is available.
 * TECHNICAL NOTES: Deterministic pastel background palette derived from the person's name.
 */

import clsx from 'clsx';

const AVATAR_BG = [
  'bg-[#B9BDF7]/45 text-[#3B3F9E] [data-theme=dark]_&:bg-[#373D6E] [data-theme=dark]_&:text-[#E0E4FF] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-white',
  'bg-[#8FD18A]/35 text-[#1F5C1C] [data-theme=dark]_&:bg-[#1E4627] [data-theme=dark]_&:text-[#A7F3D0] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#6BFF8B]',
  'bg-[#8CC4F8]/40 text-[#155284] [data-theme=dark]_&:bg-[#1B3A57] [data-theme=dark]_&:text-[#BAE6FD] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#7AD7FF]',
  'bg-[#F7C98B]/45 text-[#7A4407] [data-theme=dark]_&:bg-[#4A361A] [data-theme=dark]_&:text-[#FDE68A] [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:text-[#FFE600]',
];

/**
 * Extracts up to two uppercase initials from a full name.
 * What: Splits name by whitespace and takes first letter of first and last tokens.
 * Why: Clean fallback inside circular avatars.
 * Returns: 1-2 character uppercase string.
 */
function getInitials(name = '?') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Circular avatar component.
 * What: Displays `src` image when provided, otherwise renders pastel initials.
 * Why: Ensures team members and recent leads always look polished even without external avatar URLs.
 * Returns: Circular `<div>` or `<img>`.
 */
export function Avatar({ name = 'User', src = null, size = 'md', className = '' }) {
  const sizes = {
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-10 h-10 text-xs',
    lg: 'w-12 h-12 text-sm',
  };

  const colorIdx = name
    ? name.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_BG.length
    : 0;

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        loading="lazy"
        decoding="async"
        className={clsx(
          'rounded-full object-cover bg-surface shrink-0 border border-white',
          sizes[size],
          className
        )}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={clsx(
        'lp-avatar rounded-full flex items-center justify-center font-bold shrink-0 border border-white/80',
        AVATAR_BG[colorIdx],
        sizes[size],
        className
      )}
    >
      {getInitials(name)}
    </div>
  );
}
