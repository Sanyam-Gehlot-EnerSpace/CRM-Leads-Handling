/**
 * FILE: client/src/hooks/useLeadStream.js
 * PURPOSE (plain English): Listens to live server updates so new incoming leads pop onto the dashboard immediately with a notification toast, without reloading the page.
 * TECHNICAL NOTES: Opens an EventSource to `/api/stream?token=...`, invalidates TanStack Query dashboard/leads caches on events, and tracks recently highlighted lead IDs.
 */

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { API_BASE_URL, getStoredToken } from '../api/client.js';

/**
 * Subscribes to the backend SSE stream while a user is logged in.
 * What: Handles `connected`, `lead.created`, `lead.merged`, and `lead.updated` events, invalidates queries, and triggers optional toast callback.
 * Why: Achieves sub-second live updates across KPI cards, recent carousel, and leads workspace.
 * Returns: `{ connected, latestHighlightId }`.
 */
export function useLeadStream({ enabled = true, onEvent } = {}) {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [latestHighlightId, setLatestHighlightId] = useState(null);

  useEffect(() => {
    const token = getStoredToken();
    if (!enabled || !token || typeof EventSource === 'undefined') {
      return undefined;
    }

    const url = `${API_BASE_URL}/stream?token=${encodeURIComponent(token)}`;
    const source = new EventSource(url);

    let highlightTimer = null;
    let invalidateTimer = null;

    const scheduleInvalidation = () => {
      if (invalidateTimer) return;
      invalidateTimer = setTimeout(() => {
        invalidateTimer = null;
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        queryClient.invalidateQueries({ queryKey: ['leads'] });
        queryClient.invalidateQueries({ queryKey: ['sources'] });
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
      }, 250);
    };

    const handleLeadChange = (eventName) => (event) => {
      try {
        const data = JSON.parse(event.data);
        const lead = data?.lead;

        // Coalesce burst SSE events (e.g. CSV imports) so dashboard widgets refresh smoothly without request storms
        scheduleInvalidation();

        if (lead?.id && (eventName === 'lead.created' || eventName === 'lead.merged')) {
          setLatestHighlightId(lead.id);
          clearTimeout(highlightTimer);
          highlightTimer = setTimeout(() => setLatestHighlightId(null), 6000);
        }

        if (onEvent) {
          onEvent(eventName, data);
        }
      } catch {
        // Ignore malformed SSE payload frames
      }
    };

    source.addEventListener('connected', () => setConnected(true));
    source.addEventListener('lead.created', handleLeadChange('lead.created'));
    source.addEventListener('lead.merged', handleLeadChange('lead.merged'));
    source.addEventListener('lead.updated', handleLeadChange('lead.updated'));
    source.addEventListener('notification.created', () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      clearTimeout(highlightTimer);
      clearTimeout(invalidateTimer);
      setConnected(false);
      source.close();
    };
  }, [enabled, queryClient, onEvent]);

  return { connected, latestHighlightId };
}
