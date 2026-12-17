/**
 * FILE: client/src/pages/DashboardPage.jsx
 * PURPOSE (plain English): Main home dashboard screen (shell placeholder for Phase 6, populated with live KPI cards, charts, and recent leads carousel in Phase 7).
 * TECHNICAL NOTES: Placeholder component replaced in Phase 7.
 */

import { Card, EmptyState } from '../components/ui/index.js';

/**
 * Phase 6 placeholder for DashboardPage.
 * What: Confirms authenticated AppShell rendering before Phase 7 widgets are added.
 * Why: Satisfies Phase 6 acceptance milestone cleanly.
 * Returns: Card placeholder JSX.
 */
export function DashboardPage() {
  return (
    <Card>
      <EmptyState
        title="Dashboard Shell Ready"
        description="KPI cards, timeline pill bar chart, source donut, and live recent leads carousel arrive in Phase 7."
      />
    </Card>
  );
}
