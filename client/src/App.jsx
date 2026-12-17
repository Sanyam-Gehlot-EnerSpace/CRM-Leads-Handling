/**
 * FILE: client/src/App.jsx
 * PURPOSE (plain English): Connects page routing, login protection, data caching, and toast notifications into the main React application.
 * TECHNICAL NOTES: Wraps tree in TanStack QueryClientProvider, Framer MotionConfig (`reducedMotion="user"`), AuthProvider, ToastProvider, and BrowserRouter.
 */

import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './api/authContext.jsx';
import { ToastProvider, Skeleton } from './components/ui/index.js';
import { AppShell } from './components/layout/AppShell.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { LeadsPage } from './pages/LeadsPage.jsx';
import { SourcesPage } from './pages/SourcesPage.jsx';
import { ImportPage } from './pages/ImportPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';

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
  if (!loading && user) {
    return <Navigate to="/" replace />;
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
                  <Route index element={<DashboardPage />} />
                  <Route path="/leads" element={<LeadsPage />} />
                  <Route path="/sources" element={<SourcesPage />} />
                  <Route path="/import" element={<ImportPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
