/**
 * FILE: client/src/components/dashboard/RecentLeadsCarousel.jsx
 * PURPOSE (plain English): Displays a horizontally scrollable row of the latest incoming leads with previous/next arrow buttons, assignee info, inquiry snippet, live highlight ring for new arrivals, and a "View all" link.
 * TECHNICAL NOTES: Uses native CSS scroll-snap (`scrollBy` smooth scrolling) for zero-lag 60fps scrolling, `date-fns` formatting, and `React.memo` to avoid unnecessary re-renders.
 */

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid } from 'date-fns';
import { ArrowUpRight, ChevronLeft, ChevronRight, Clock, Inbox } from 'lucide-react';
import { Avatar, Card, EmptyState, ScoreBadge, Skeleton, StatusBadge } from '../ui/index.js';

/**
 * Formats an ISO timestamp into a concise human-readable date and time string.
 * What: Parses timestamp and renders e.g. `Dec 17, 2:15 PM`.
 * Why: Prevents runtime errors if a timestamp is missing or malformed.
 * Returns: Formatted date string.
 */
function formatLeadTime(isoString) {
  if (!isoString) return 'Just now';
  const date = new Date(isoString);
  if (!isValid(date)) return 'Just now';
  return format(date, 'MMM d, h:mm a');
}

/**
 * Horizontally scrollable Recent / Follow-up Leads carousel.
 * What: Renders lead cards with Avatar, name, status, inquiry snippet, timestamp, source, assignee, prev/next buttons, and SSE highlight ring.
 * Why: Surfaces fresh leads directly on the Hero Dashboard for fast sales follow-up.
 * Returns: Memoized section JSX element.
 */
export const RecentLeadsCarousel = memo(function RecentLeadsCarousel({
  leads = [],
  latestHighlightId = null,
  isLoading = false,
}) {
  const trackRef = useRef(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollPrev(el.scrollLeft > 4);
    setCanScrollNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [leads.length, updateScrollButtons]);

  const scrollByCard = useCallback((direction) => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(280, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  }, []);

  return (
    <section aria-label="Recent Leads" className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-ink tracking-tight">Recent Leads</h2>
          <p className="text-xs text-muted">Latest inquiries across all connected channels</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollByCard(-1)}
              disabled={!canScrollPrev}
              aria-label="Previous recent leads"
              className="w-8 h-8 rounded-full bg-white/90 border border-white shadow-xs flex items-center justify-center text-ink hover:bg-white hover:text-indigoPrimary disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByCard(1)}
              disabled={!canScrollNext}
              aria-label="Next recent leads"
              className="w-8 h-8 rounded-full bg-white/90 border border-white shadow-xs flex items-center justify-center text-ink hover:bg-white hover:text-indigoPrimary disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <Link
            to="/leads"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-xs font-bold text-indigoPrimary shadow-xs border border-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary"
          >
            <span>View all</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="space-y-3">
              <div className="flex items-center gap-3">
                <Skeleton className="w-10 h-10 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-4 w-32" />
            </Card>
          ))}
        </div>
      ) : leads.length === 0 ? (
        <Card>
          <EmptyState
            icon={Inbox}
            title="No recent leads yet"
            description="Submit a lead from your website form, ad webhook, or CSV importer to see it appear live here."
            className="py-8"
          />
        </Card>
      ) : (
        <div
          ref={trackRef}
          onScroll={updateScrollButtons}
          className="flex gap-4 overflow-x-auto pb-2 pt-1 px-0.5 scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {leads.map((lead) => {
            const isHighlighted = Boolean(latestHighlightId && lead.id === latestHighlightId);
            return (
              <Link
                key={lead.id}
                to={`/leads?lead=${lead.id}`}
                className="snap-start shrink-0 w-[272px] sm:w-[292px] block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary rounded-card"
              >
                <Card
                  hover
                  tilt
                  hot={lead.temperature === 'hot'}
                  highlight={isHighlighted}
                  className="h-full flex flex-col justify-between gap-3.5 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={lead.full_name} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink truncate">{lead.full_name}</p>
                        <p className="text-[11px] font-medium text-muted truncate">
                          {lead.source_name || 'Direct'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={lead.status} />
                      <ScoreBadge
                        compact
                        score={lead.score ?? 0}
                        temperature={lead.temperature || 'cold'}
                        breakdown={lead.score_breakdown}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-ink/80 leading-relaxed line-clamp-2 min-h-[34px]">
                    {lead.message || 'New inquiry submitted — ready for sales follow-up.'}
                  </p>

                  <div className="pt-2.5 border-t border-trackGrey/60 flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-muted font-medium shrink-0">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {formatLeadTime(lead.submitted_at)}
                    </span>

                    <div className="flex items-center gap-1.5 min-w-0">
                      <Avatar
                        name={lead.assignee_name || 'Unassigned'}
                        src={lead.assignee_avatar}
                        size="sm"
                        className="w-5 h-5 text-[9px]"
                      />
                      <span className="font-semibold text-ink truncate max-w-[96px]">
                        {lead.assignee_name || 'Unassigned'}
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
});
