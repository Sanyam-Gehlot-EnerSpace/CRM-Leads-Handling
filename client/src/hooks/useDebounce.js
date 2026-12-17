/**
 * FILE: client/src/hooks/useDebounce.js
 * PURPOSE (plain English): Waits briefly until a user pauses typing before firing a search query, keeping the app fast and responsive.
 * TECHNICAL NOTES: Standard React debounce hook defaulting to 300ms delay.
 */

import { useEffect, useState } from 'react';

/**
 * Returns a debounced copy of `value` that only updates after `delayMs` of inactivity.
 * What: Schedules a timeout whenever `value` changes and cleans up previous timers.
 * Why: Prevents firing dozens of API search requests on every single keystroke.
 * Returns: Debounced value.
 */
export function useDebounce(value, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
