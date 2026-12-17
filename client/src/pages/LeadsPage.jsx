/**
 * FILE: client/src/pages/LeadsPage.jsx
 * PURPOSE (plain English): Leads management screen (shell placeholder for Phase 6, implemented with Table, Kanban Board, Filters, and Lead Drawer in Phase 8).
 * TECHNICAL NOTES: Placeholder component replaced in Phase 8.
 */

import { Card, EmptyState } from '../components/ui/index.js';

/**
 * Phase 6 placeholder for LeadsPage.
 * What: Renders clean shell frame for Leads route.
 * Why: Enables routing verification in Phase 6 prior to Phase 8 implementation.
 * Returns: Card placeholder JSX.
 */
export function LeadsPage() {
  return (
    <Card>
      <EmptyState
        title="Leads Workspace"
        description="Searchable table, Kanban board, bulk actions, and detail drawer are implemented in Phase 8."
      />
    </Card>
  );
}
