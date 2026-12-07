import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';
import AuthContext from './authContext';

const TOKEN_KEY = 'stitch_token';

const normalizeUser = (payload) => {
  if (!payload) {
    return null;
  }

  if (payload.user) {
    return payload.user;
  }

  if (payload.data?.user) {
    return payload.data.user;
  }

  if (payload.data) {
    return payload.data;
  }

  return payload;
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem(TOKEN_KEY));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const isInitializing = useRef(true);

  // Parse user role helpers
  const isAdmin = user?.role === 'Administrador' || user?.role === 'Admin' || user?.id_role === 1;
  const isStudent = user?.role === 'Estudiante' || user?.id_role === 3;
  const isTeacher = user?.role === 'Docente' || user?.id_role === 2;
  const isControlEstudios = user?.role === 'Control de Estudios' || user?.id_role === 4;
  const isGestionAcademica = user?.role === 'Gestión Académica' || user?.id_role === 5;

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    async function initAuth() {
      if (token) {
        try {
          const profile = await api.get('/auth/profile');
          setUser(normalizeUser(profile));
        } catch (err) {
          console.error('Failed to restore session:', err);
          logout();
        }
      }
      isInitializing.current = false;
      setLoading(false);
    }

    if (isInitializing.current) {
      initAuth();
    }
  }, [token, logout]);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [logout]);

  const login = async (email, password) => {
    setError(null);
    setLoading(true);
    try {
      const response = await api.post('/auth/login', { email, password });

      const accessToken = response?.access_token || response?.token;

      if (!accessToken) {
        throw new Error('La respuesta del login no devolvió un token válido');
      }

      localStorage.setItem(TOKEN_KEY, accessToken);
      setToken(accessToken);

      const profile = await api.get('/auth/profile');
      const userData = normalizeUser(profile);
      setUser(userData);

      setLoading(false);
      return userData;
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Credenciales inválidas');
      setLoading(false);
      throw err;
    }
  };

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await api.get('/auth/profile');
      const normalized = normalizeUser(profile);
      setUser(normalized);
      return normalized;
    } catch (err) {
      console.error('Error refreshing profile:', err);
      throw err;
    }
  }, []);

  const value = {
    user,
    setUser,
    refreshProfile,
    token,
    loading,
    error,
    login,
    logout,
    isAdmin,
    isStudent,
    isTeacher,
    isControlEstudios,
    isGestionAcademica,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
