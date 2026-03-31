import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { Song } from '../types';

const STORAGE_KEY = 'lokal_music_favorites_v1';

interface FavoritesState {
  songs: Song[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggleFavorite: (song: Song) => Promise<boolean>;
  removeFavorite: (songId: string) => Promise<void>;
}

export const useFavoritesStore = create<FavoritesState>((set, get) => ({
  songs: [],
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) {
        set({ songs: [], hydrated: true });
        return;
      }
      const parsed = JSON.parse(raw) as Song[];
      set({
        songs: Array.isArray(parsed)
          ? parsed.filter((s) => !!s?.id && !!s?.name)
          : [],
        hydrated: true,
      });
    } catch {
      set({ songs: [], hydrated: true });
    }
  },

  toggleFavorite: async (song) => {
    const prev = get().songs;
    const exists = prev.some((s) => s.id === song.id);
    const next = exists
      ? prev.filter((s) => s.id !== song.id)
      : [song, ...prev.filter((s) => s.id !== song.id)];

    set({ songs: next, hydrated: true });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return !exists;
  },

  removeFavorite: async (songId) => {
    const next = get().songs.filter((s) => s.id !== songId);
    set({ songs: next, hydrated: true });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  },
}));

