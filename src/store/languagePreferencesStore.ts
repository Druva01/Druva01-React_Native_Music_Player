import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const STORAGE_KEY = 'lokal_music_preferred_languages_v1';

interface LanguagePreferencesState {
  preferredLanguageIds: string[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setPreferredLanguages: (ids: string[]) => Promise<void>;
}

export const useLanguagePreferencesStore = create<LanguagePreferencesState>((set) => ({
  preferredLanguageIds: [],
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          set({
            preferredLanguageIds: parsed.filter((x) => typeof x === 'string'),
            hydrated: true,
          });
          return;
        }
      }
    } catch {
      // ignore
    }
    set({ preferredLanguageIds: [], hydrated: true });
  },

  setPreferredLanguages: async (ids) => {
    const unique = [...new Set(ids.filter(Boolean))];
    set({ preferredLanguageIds: unique });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
  },
}));
