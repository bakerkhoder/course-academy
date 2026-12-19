import { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useLocation } from 'react-router';
import { api } from './api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['me'], queryFn: () => api.get('/auth/me'), staleTime: 5 * 60_000 });
  const user = data?.user ?? null;

  const setUser = (u) => {
    qc.setQueryData(['me'], { user: u });
    qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  };
  const value = {
    user,
    loading: isLoading,
    isStaff: user?.role === 'admin' || user?.role === 'employee',
    isAdmin: user?.role === 'admin',
    login: async (email, password) => setUser((await api.post('/auth/login', { email, password })).user),
    register: async (body) => setUser((await api.post('/auth/register', body)).user),
    logout: async () => {
      try {
        await api.post('/auth/logout');
      } finally {
        // Update the existing 'me' entry in place so every component sees the change immediately
        // (qc.clear() would detach live observers and leave the old user on screen).
        qc.setQueryData(['me'], { user: null });
        // Drop the signed-in user's private data; pages still on screen refetch as a guest.
        qc.resetQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      }
    },
    setUser,
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthCtx);

/** Route guard. roles = undefined means "any signed-in user". */
export function RequireAuth({ roles, children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="center-pad"><div className="spinner" /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
