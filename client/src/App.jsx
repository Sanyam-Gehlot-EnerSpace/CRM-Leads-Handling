/**
 * FILE: client/src/App.jsx
 * PURPOSE (plain English): Connects page routing, login protection, data caching, and toast notifications into the main React application.
 * TECHNICAL NOTES: Wraps tree in TanStack QueryClientProvider, Framer MotionConfig (`reducedMotion="user"`), AuthProvider, ToastProvider, and BrowserRouter.
 */

import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './api/authContext.jsx';
import { ThemeProvider } from './styles/themeContext.jsx';
import { PERMISSIONS, can } from './config/permissions.js';
import { ToastProvider, Skeleton } from './components/ui/index.js';
import { AppShell } from './components/layout/AppShell.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { ForbiddenPage } from './pages/ForbiddenPage.jsx';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage }))
);
const LeadsPage = lazy(() =>
  import('./pages/LeadsPage.jsx').then((m) => ({ default: m.LeadsPage }))
);
const SourcesPage = lazy(() =>
  import('./pages/SourcesPage.jsx').then((m) => ({ default: m.SourcesPage }))
);
const ImportPage = lazy(() =>
  import('./pages/ImportPage.jsx').then((m) => ({ default: m.ImportPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage.jsx').then((m) => ({ default: m.AnalyticsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage.jsx').then((m) => ({ default: m.SettingsPage }))
);
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage.jsx').then((m) => ({ default: m.AuditLogsPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage.jsx').then((m) => ({ default: m.NotificationsPage }))
);
const TasksPage = lazy(() =>
  import('./pages/TasksPage.jsx').then((m) => ({ default: m.TasksPage }))
);
const DuplicatesPage = lazy(() =>
  import('./pages/DuplicatesPage.jsx').then((m) => ({ default: m.DuplicatesPage }))
);
const TemplatesPage = lazy(() =>
  import('./pages/TemplatesPage.jsx').then((m) => ({ default: m.TemplatesPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage.jsx').then((m) => ({ default: m.ReportsPage }))
);

/**
 * Route guard restricting page access to users holding the required permission.
 * What: Checks `can(user, permission)` and shows ForbiddenPage (403) when denied.
 * Why: Prevents Sales Staff or Managers from accessing restricted workspace routes directly by URL.
 * Returns: Children JSX or `<ForbiddenPage />`.
 */
function PermissionGuard({ permission, message, children }) {
  const { user } = useAuth();
  if (!can(user, permission)) {
    return <ForbiddenPage message={message} />;
  }
  return children;
}

/**
 * Lightweight route transition fallback shown while lazy page chunks load.
 * What: Renders calm pulsing skeleton bars inside the content area.
 * Why: Keeps route code-splitting smooth with zero layout flash.
 * Returns: Skeleton wrapper JSX.
 */
function PageLoader() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-card" />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/**
 * Route guard ensuring unauthenticated users are redirected to `/login`.
 * What: Waits for initial `/api/auth/me` hydration, then renders children or redirects.
 * Why: Protects private CRM screens while preserving target URL in router state.
 * Returns: Children JSX or `<Navigate>` redirect.
 */
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel rounded-panel p-8 w-full max-w-md space-y-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

/**
 * Redirects already-authenticated visitors away from `/login` to `/`.
 * What: Checks `useAuth().user` and forwards to Dashboard if signed in.
 * Why: Avoids showing login form to an active session.
 * Returns: Login children or `<Navigate to="/" />`.
 */
function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (!loading && user) {
    const from = location.state?.from;
    const target = from ? `${from.pathname}${from.search || ''}` : '/';
    return <Navigate to={target} replace />;
  }
  return children;
}

/**
 * Root application component configuring providers and route table.
 * What: Mounts React Query, MotionConfig, Auth, Toast, and Router.
 * Why: Single top-level composition point for the frontend SPA.
 * Returns: Root JSX tree.
 */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <MotionConfig reducedMotion="user">
          <ToastProvider>
            <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <LoginPage />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route
                    index
                    element={
                      <Suspense fallback={<PageLoader />}>
                        <DashboardPage />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/leads"
                    element={
                      <Suspense fallback={<PageLoader />}>
                        <LeadsPage />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/tasks"
                    element={
                      <Suspense fallback={<PageLoader />}>
                        <TasksPage />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/duplicates"
                    element={
                      <PermissionGuard
                        permission={PERMISSIONS.DUPLICATES_REVIEW}
                        message="Only Managers and Admins can access Duplicate Review."
                      >
                        <Suspense fallback={<PageLoader />}>
                          <DuplicatesPage />
                        </Suspense>
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/templates"
                    element={
                      <PermissionGuard
                        permission={PERMISSIONS.TEMPLATES_READ}
                        message="Sign in to view outreach templates."
                      >
                        <Suspense fallback={<PageLoader />}>
                          <TemplatesPage />
                        </Suspense>
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/sources"
                    element={
                      <PermissionGuard
                        permission={PERMISSIONS.SOURCES_READ}
                        message="Only Admins and Managers can view and configure lead sources."
                      >
                        <Suspense fallback={<PageLoader />}>
                          <SourcesPage />
                        </Suspense>
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/import"
                    element={
                      <PermissionGuard
                        permission={PERMISSIONS.IMPORT_RUN}
                        message="Only Admins and Managers can run bulk CSV or JSON imports."
                      >
                        <Suspense fallback={<PageLoader />}>
                          <ImportPage />
                        </Suspense>
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/analytics"
                    element={
                      <Suspense fallback={<PageLoader />}>
                        <AnalyticsPage />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/reports"
                    element={
                      <PermissionGuard
                        permission={PERMISSIONS.REPORTS_RUN}
                        message="Only Managers and Admins can run custom CSV & PDF reports."
                      >
                        <Suspense fallback={<PageLoader />}>
                          <ReportsPage />
                        </Suspense>
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/audit"
                    element={
                      <PermissionGuard
                        permission={PERMISSIONS.AUDIT_READ}
                        message="Only Admins can view workspace audit logs."
                      >
                        <Suspense fallback={<PageLoader />}>
                          <AuditLogsPage />
                        </Suspense>
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/notifications"
                    element={
                      <Suspense fallback={<PageLoader />}>
                        <NotificationsPage />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <Suspense fallback={<PageLoader />}>
                        <SettingsPage />
                      </Suspense>
                    }
                  />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </MotionConfig>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
