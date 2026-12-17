/**
 * FILE: client/src/pages/ForbiddenPage.jsx
 * PURPOSE (plain English): Shows a friendly "403 Access Denied" screen when a team member visits a page restricted to higher roles (like Admin Settings or Audit Logs).
 * TECHNICAL NOTES: Rendered by `PermissionGuard` in `App.jsx` when `can(user, permission)` returns false.
 */

import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button, Card } from '../components/ui/index.js';

/**
 * 403 Forbidden screen component.
 * What: Displays clear role-restriction message and a button back to the Dashboard.
 * Why: Prevents silent blank screens or API errors when users navigate directly to restricted URLs.
 * Returns: Centered Card JSX.
 */
export function ForbiddenPage({ message = 'Your role does not have access to this page.' }) {
  return (
    <Card className="max-w-lg mx-auto my-12 text-center py-10 px-6 space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
        <ShieldAlert className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="text-xs font-extrabold uppercase tracking-wider text-rose-600">
          403 · Access Restricted
        </p>
        <h2 className="text-xl font-extrabold text-ink">Permission Required</h2>
        <p className="text-sm text-muted">{message}</p>
      </div>
      <div className="pt-2">
        <Link to="/">
          <Button variant="primary">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to Dashboard
          </Button>
        </Link>
      </div>
    </Card>
  );
}
