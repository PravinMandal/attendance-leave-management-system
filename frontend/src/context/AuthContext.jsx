import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem('attendly_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('attendly_token'));
  const [user, setUser] = useState(readStoredUser);
  const [initializing, setInitializing] = useState(Boolean(localStorage.getItem('attendly_token')));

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
        localStorage.setItem('attendly_user', JSON.stringify(response.data.user));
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
      localStorage.setItem('attendly_token', newToken);
      localStorage.setItem('attendly_user', JSON.stringify(newUser));
      setToken(newToken);
      setUser(newUser);
      return newUser;
    };

    const logout = () => {
      localStorage.removeItem('attendly_token');
      localStorage.removeItem('attendly_user');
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
