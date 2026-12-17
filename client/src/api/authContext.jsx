/**
 * FILE: client/src/api/authContext.jsx
 * PURPOSE (plain English): Keeps track of who is currently logged in across every screen and handles signing in or signing out.
 * TECHNICAL NOTES: React Context verifying stored JWT via `/api/auth/me` on boot and listening for global 401 unauthorized events.
 */

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from './client.js';

const AuthContext = createContext(null);

/**
 * Provides authentication state and login/logout helpers to the component tree.
 * What: Hydrates current user from `/api/auth/me` when a stored JWT exists.
 * Why: Protects private dashboard routes and supplies user role/profile to topbar and settings.
 * Returns: Context provider JSX element.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    apiFetch('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('leadpulse:unauthorized', onUnauthorized);
    return () => window.removeEventListener('leadpulse:unauthorized', onUnauthorized);
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const res = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook to access the current authenticated user, loading state, login, and logout actions.
 * What: Reads AuthContext safely.
 * Why: Avoids prop-drilling user info across pages and layout bars.
 * Returns: `{ user, loading, login, logout }`.
 */
export function useAuth({ optional = false } = {}) {
  const ctx = useContext(AuthContext);
  if (!ctx && !optional) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx || null;
}
