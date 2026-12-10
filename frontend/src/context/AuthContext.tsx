import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../api/client';
import type { QualityTier, Track, User } from '../types/music';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  hasAdmin: boolean;
  favoriteIds: Set<string>;
  followingArtistIds: Set<string>;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  login: (emailOrUsername: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    username: string;
    displayName: string;
    password: string;
    accountType?: 'user' | 'artist';
  }) => Promise<void>;
  bootstrapAdmin: (payload: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
  updateSettings: (payload: { displayName?: string; preferredQuality?: QualityTier }) => Promise<void>;
  toggleFavorite: (track: Track) => Promise<void>;
  toggleFollowArtist: (artistId: string) => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [followingArtistIds, setFollowingArtistIds] = useState<Set<string>>(new Set());
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const refreshUserData = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setFavoriteIds(new Set());
      setFollowingArtistIds(new Set());
      return;
    }
    try {
      const [{ user: me }, favRes, followRes] = await Promise.all([
        apiRequest<{ user: User }>('/auth/me'),
        apiRequest<{ tracks: Track[] }>('/library/favorites'),
        apiRequest<{ artists: { id: string }[] }>('/library/following'),
      ]);
      setUser(me);
      setFavoriteIds(new Set(favRes.tracks.map((t) => t.id)));
      setFollowingArtistIds(new Set(followRes.artists.map((a) => a.id)));
    } catch {
      setStoredToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const status = await apiRequest<{ hasAdmin: boolean }>('/auth/bootstrap-status');
        setHasAdmin(status.hasAdmin);
      } catch {
        // ignore
      }
      await refreshUserData();
      setLoading(false);
    })();
  }, [refreshUserData]);

  const login = async (emailOrUsername: string, password: string) => {
    const res = await apiRequest<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ emailOrUsername, password }),
    });
    setStoredToken(res.token);
    setUser(res.user);
    await refreshUserData();
    setAuthModalOpen(false);
  };

  const register = async (payload: {
    email: string;
    username: string;
    displayName: string;
    password: string;
    accountType?: 'user' | 'artist';
  }) => {
    const res = await apiRequest<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    setUser(res.user);
    await refreshUserData();
    setAuthModalOpen(false);
  };

  const bootstrapAdmin = async (payload: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  }) => {
    const res = await apiRequest<{ token: string; user: User }>('/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    setUser(res.user);
    setHasAdmin(true);
    await refreshUserData();
    setAuthModalOpen(false);
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setFavoriteIds(new Set());
    setFollowingArtistIds(new Set());
  };

  const updateSettings = async (payload: { displayName?: string; preferredQuality?: QualityTier }) => {
    const updated = await apiRequest<{ displayName: string; preferredQuality: QualityTier }>(
      '/auth/settings',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
    setUser((prev) => (prev ? { ...prev, ...updated } : prev));
  };

  const toggleFavorite = async (track: Track) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const isFav = favoriteIds.has(track.id);
    if (isFav) {
      await apiRequest(`/library/favorites/${track.id}`, { method: 'DELETE' });
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        next.delete(track.id);
        return next;
      });
    } else {
      await apiRequest(`/library/favorites/${track.id}`, { method: 'POST' });
      setFavoriteIds((prev) => new Set(prev).add(track.id));
    }
  };

  const toggleFollowArtist = async (artistId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const following = followingArtistIds.has(artistId);
    if (following) {
      await apiRequest(`/library/following/${artistId}`, { method: 'DELETE' });
      setFollowingArtistIds((prev) => {
        const next = new Set(prev);
        next.delete(artistId);
        return next;
      });
    } else {
      await apiRequest(`/library/following/${artistId}`, { method: 'POST' });
      setFollowingArtistIds((prev) => new Set(prev).add(artistId));
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        hasAdmin,
        favoriteIds,
        followingArtistIds,
        authModalOpen,
        openAuthModal: () => setAuthModalOpen(true),
        closeAuthModal: () => setAuthModalOpen(false),
        login,
        register,
        bootstrapAdmin,
        logout,
        updateSettings,
        toggleFavorite,
        toggleFollowArtist,
        refreshUserData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
