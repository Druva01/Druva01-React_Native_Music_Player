import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { Song } from '../types';

const PLAYLISTS_STORAGE_KEY = 'lokal_music_playlists_v1';

export interface Playlist {
  id: string;
  name: string;
  songs: Song[];
  updatedAt: number;
}

interface PlaylistsState {
  playlists: Playlist[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  createPlaylist: (name: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
  addSongToPlaylist: (playlistId: string, song: Song) => Promise<void>;
  removeSongFromPlaylist: (playlistId: string, songId: string) => Promise<void>;
}

const persist = async (playlists: Playlist[]) => {
  await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
};

const normalizeName = (name: string) => name.trim();

export const usePlaylistsStore = create<PlaylistsState>((set, get) => ({
  playlists: [],
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY);
      if (!raw) {
        set({ playlists: [], hydrated: true });
        return;
      }
      const parsed = JSON.parse(raw) as Playlist[];
      const playlists = Array.isArray(parsed)
        ? parsed
            .filter((p) => !!p?.id && !!p?.name && Array.isArray(p?.songs))
            .map((p) => ({
              ...p,
              name: normalizeName(p.name),
              songs: p.songs.filter((s) => !!s?.id && !!s?.name),
              updatedAt: Number(p.updatedAt) || Date.now(),
            }))
            .sort((a, b) => b.updatedAt - a.updatedAt)
        : [];
      set({ playlists, hydrated: true });
    } catch {
      set({ playlists: [], hydrated: true });
    }
  },

  createPlaylist: async (name) => {
    const trimmed = normalizeName(name);
    if (!trimmed) {
      return;
    }
    const now = Date.now();
    const prev = get().playlists;
    const exists = prev.some((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      return;
    }
    const next: Playlist[] = [
      {
        id: `${now}_${Math.random().toString(36).slice(2, 8)}`,
        name: trimmed,
        songs: [],
        updatedAt: now,
      },
      ...prev,
    ];
    set({ playlists: next, hydrated: true });
    await persist(next);
  },

  deletePlaylist: async (id) => {
    const next = get().playlists.filter((p) => p.id !== id);
    set({ playlists: next, hydrated: true });
    await persist(next);
  },

  renamePlaylist: async (id, name) => {
    const trimmed = normalizeName(name);
    if (!trimmed) {
      return;
    }
    const next = get()
      .playlists.map((p) =>
        p.id === id ? { ...p, name: trimmed, updatedAt: Date.now() } : p
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
    set({ playlists: next, hydrated: true });
    await persist(next);
  },

  addSongToPlaylist: async (playlistId, song) => {
    const next = get()
      .playlists.map((p) => {
        if (p.id !== playlistId) {
          return p;
        }
        const songs = [song, ...p.songs.filter((s) => s.id !== song.id)];
        return { ...p, songs, updatedAt: Date.now() };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
    set({ playlists: next, hydrated: true });
    await persist(next);
  },

  removeSongFromPlaylist: async (playlistId, songId) => {
    const next = get()
      .playlists.map((p) =>
        p.id === playlistId
          ? {
              ...p,
              songs: p.songs.filter((s) => s.id !== songId),
              updatedAt: Date.now(),
            }
          : p
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
    set({ playlists: next, hydrated: true });
    await persist(next);
  },
}));

