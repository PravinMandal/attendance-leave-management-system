import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = sessionStorage.getItem('attendly_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('attendly_token'));
  const [user, setUser] = useState(readStoredUser);
  const [initializing, setInitializing] = useState(Boolean(sessionStorage.getItem('attendly_token')));

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setInitializing(false);
      return undefined;
    }
    api
      .get('/auth/me')
      .then((response) => {
        if (cancelled) return;
        setUser(response.data.user);
        sessionStorage.setItem('attendly_user', JSON.stringify(response.data.user));
      })
      .catch(() => {
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo(() => {
    const login = async (email, password) => {
      const response = await api.post('/auth/login', { email, password });
      const { token: newToken, user: newUser } = response.data;
      sessionStorage.setItem('attendly_token', newToken);
      sessionStorage.setItem('attendly_user', JSON.stringify(newUser));
      setToken(newToken);
      setUser(newUser);
      return newUser;
    };

    const logout = () => {
      sessionStorage.removeItem('attendly_token');
      sessionStorage.removeItem('attendly_user');
      setToken(null);
      setUser(null);
    };

    return { user, token, initializing, login, logout };
  }, [user, token, initializing]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
