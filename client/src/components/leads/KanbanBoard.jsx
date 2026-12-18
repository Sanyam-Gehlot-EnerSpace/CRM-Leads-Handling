/**
 * FILE: client/src/components/leads/KanbanBoard.jsx
 * PURPOSE (plain English): Displays leads organized into five drag-and-drop pipeline columns (New, Contacted, Qualified, Converted, Lost) so reps can advance deals smoothly.
 * TECHNICAL NOTES: Built with `@dnd-kit/core` (`useDraggable`, `useDroppable`, `DragOverlay`, `PointerSensor` with 6px activation distance so card clicks cleanly open `LeadDrawer`). Optimistic updates and rollback are handled by the parent mutation.
 */

import { memo, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { format, isValid } from 'date-fns';
import { Clock, GripVertical } from 'lucide-react';
import clsx from 'clsx';
import { Avatar, Card, ScoreBadge, Skeleton } from '../ui/index.js';
import { STATUS_META } from '../../styles/tokens.js';

const PIPELINE_STAGES = ['new', 'contacted', 'qualified', 'converted', 'lost'];

/**
 * Formats a timestamp into a compact `MMM d` label for Kanban cards.
 * What: Parses ISO string safely using `date-fns`.
 * Why: Keeps Kanban cards scannable and error-free.
 * Returns: Short date string.
 */
function formatCompactDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isValid(d) ? format(d, 'MMM d') : '';
}

/**
 * Presentational card body shared between column cards and the floating DragOverlay.
 * What: Displays lead avatar, name, source, message preview, timestamp, and assignee.
 * Why: Guarantees zero visual mismatch between resting and dragged cards.
 * Returns: Card JSX element.
 */
function KanbanCardContent({ lead, highlighted = false, dragging = false }) {
  return (
    <Card
      hover={!dragging}
      tilt={!dragging}
      hot={lead.temperature === 'hot'}
      highlight={highlighted}
      className={clsx(
        'p-3.5 space-y-2.5 select-none',
        dragging && 'shadow-pill ring-2 ring-indigoPrimary/40 rotate-[1deg]'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Avatar name={lead.full_name} size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-ink truncate">{lead.full_name}</p>
            <p className="text-[11px] text-muted truncate">{lead.source_name || 'Direct'}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <ScoreBadge
            compact
            readOnly
            score={lead.score ?? 0}
            temperature={lead.temperature || 'cold'}
            breakdown={lead.score_breakdown}
          />
          <GripVertical className="w-3.5 h-3.5 text-muted/60 mt-0.5" aria-hidden="true" />
        </div>
      </div>

      {lead.message && (
        <p className="text-[11px] text-ink/75 line-clamp-2 leading-relaxed">{lead.message}</p>
      )}

      <div className="pt-2 border-t border-trackGrey/60 flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 text-muted font-medium">
          <Clock className="w-3 h-3" aria-hidden="true" />
          {formatCompactDate(lead.submitted_at || lead.created_at)}
        </span>

        <div className="flex items-center gap-1.5 min-w-0">
          <Avatar
            name={lead.assignee_name || 'Unassigned'}
            src={lead.assignee_avatar}
            size="sm"
            className="w-5 h-5 text-[9px]"
          />
          <span className="text-[11px] font-semibold text-ink truncate max-w-[84px]">
            {lead.assignee_name || 'Unassigned'}
          </span>
        </div>
      </div>
    </Card>
  );
}

/**
 * Draggable Kanban lead card wrapper.
 * What: Connects `useDraggable` and opens the Lead Drawer on click.
 * Why: Separates drag interaction from click-to-inspect cleanly.
 * Returns: Draggable div JSX element.
 */
const DraggableLeadCard = memo(function DraggableLeadCard({
  lead,
  highlighted,
  onSelectLead,
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: lead.id,
    data: { lead },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="button"
      tabIndex={0}
      aria-label={`${lead.full_name}, stage ${STATUS_META[lead.status]?.label || lead.status}`}
      onClick={() => onSelectLead(lead.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectLead(lead.id);
        }
      }}
      className={clsx(
        'cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigoPrimary rounded-card transition-opacity',
        isDragging && 'opacity-35'
      )}
    >
      <KanbanCardContent lead={lead} highlighted={highlighted} />
    </div>
  );
});

/**
 * Droppable pipeline stage column.
 * What: Renders stage title, lead count pill, and stacked draggable cards.
 * Why: Provides clear drop targets with visual hover feedback during drags.
 * Returns: Column section JSX element.
 */
const PipelineColumn = memo(function PipelineColumn({
  status,
  leads,
  latestHighlightId,
  onSelectLead,
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = STATUS_META[status];

  return (
    <section
      ref={setNodeRef}
      aria-label={`${meta.label} stage`}
      data-stage={status}
      className={clsx(
        'flex flex-col rounded-panel p-3 min-w-[260px] flex-1 bg-white/55 border transition-colors min-h-[420px]',
        isOver ? 'border-indigoPrimary bg-lavender/20' : 'border-white/80'
      )}
    >
      <header className="flex items-center justify-between gap-2 px-1 pb-3">
        <div className="flex items-center gap-2">
          <span className={clsx('w-2.5 h-2.5 rounded-full', meta.dot)} aria-hidden="true" />
          <h3 className="text-xs font-extrabold text-ink uppercase tracking-wide [data-theme=high-contrast]_&:bg-black [data-theme=high-contrast]_&:px-1.5 [data-theme=high-contrast]_&:rounded">
            {meta.label}
          </h3>
        </div>
        <span className="text-[11px] font-bold text-muted bg-white/90 px-2 py-0.5 rounded-full border border-trackGrey/60">
          {leads.length}
        </span>
      </header>

      <div className="flex-1 space-y-2.5">
        {leads.length === 0 ? (
          <div className="h-24 rounded-2xl border border-dashed border-trackGrey flex items-center justify-center text-[11px] font-medium text-muted">
            Drop leads here
          </div>
        ) : (
          leads.map((lead) => (
            <DraggableLeadCard
              key={lead.id}
              lead={lead}
              highlighted={Boolean(latestHighlightId && lead.id === latestHighlightId)}
              onSelectLead={onSelectLead}
            />
          ))
        )}
      </div>
    </section>
  );
});

/**
 * Drag-and-drop 5-stage Kanban Pipeline Board.
 * What: Groups leads by pipeline status and fires `onMoveStage(leadId, nextStatus)` on cross-column drop.
 * Why: Gives sales reps a fast visual workflow matching the pastel-indigo design system.
 * Returns: Memoized Kanban board JSX element.
 */
export const KanbanBoard = memo(function KanbanBoard({
  leads = [],
  onMoveStage,
  onSelectLead,
  latestHighlightId = null,
  isLoading = false,
}) {
  const [activeLead, setActiveLead] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const grouped = useMemo(() => {
    const map = {
      new: [],
      contacted: [],
      qualified: [],
      converted: [],
      lost: [],
    };
    for (const lead of leads) {
      const key = map[lead.status] ? lead.status : 'new';
      map[key].push(lead);
    }
    return map;
  }, [leads]);

  const handleDragStart = (event) => {
    const lead = event.active?.data?.current?.lead || null;
    setActiveLead(lead);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    setActiveLead(null);

    if (!over || !active) return;
    const targetStatus = String(over.id);
    if (!PIPELINE_STAGES.includes(targetStatus)) return;

    const draggedLead = active.data?.current?.lead;
    if (!draggedLead || draggedLead.status === targetStatus) return;

    onMoveStage(draggedLead.id, targetStatus);
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {PIPELINE_STAGES.map((stage) => (
          <div key={stage} className="rounded-panel bg-white/55 border border-white/80 p-3 space-y-3">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-28 w-full rounded-card" />
            <Skeleton className="h-28 w-full rounded-card" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveLead(null)}
    >
      <div className="flex gap-3.5 overflow-x-auto pb-2">
        {PIPELINE_STAGES.map((status) => (
          <PipelineColumn
            key={status}
            status={status}
            leads={grouped[status]}
            latestHighlightId={latestHighlightId}
            onSelectLead={onSelectLead}
          />
        ))}
      </div>

      <DragOverlay>
        {activeLead ? <KanbanCardContent lead={activeLead} dragging /> : null}
      </DragOverlay>
    </DndContext>
  );
});
