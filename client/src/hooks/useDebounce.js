/**
 * FILE: client/src/hooks/useDebounce.js
 * PURPOSE (plain English): Delays reacting to fast typing in search boxes until the user pauses briefly, preventing unnecessary API requests on every keystroke.
 * TECHNICAL NOTES: Generic React hook returning a debounced copy of `value` after `delayMs` (default 250ms).
 */

import { useEffect, useState } from 'react';

/**
 * Returns a debounced version of a rapidly changing value.
 * What: Waits `delayMs` after the latest change before updating the returned state.
 * Why: Keeps search filtering responsive and lag-free without flooding the backend API.
 * Returns: Debounced value of the same type.
 */
export function useDebounce(value, delayMs = 250) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debouncedValue;
}
