import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { create } from 'zustand';
import type { OfflineLibraryEntry } from '../types';

const STORAGE_KEY = 'lokal_music_offline_library_v1';

/** Serialize hydrate / add / remove so a slow hydrate cannot overwrite newer AsyncStorage writes. */
let offlineStoreChain: Promise<unknown> = Promise.resolve();
function runOfflineSerialized<T>(fn: () => Promise<T>): Promise<T> {
  const next = offlineStoreChain.then(fn, fn);
  offlineStoreChain = next.then(
    () => {},
    () => {}
  );
  return next;
}

const pathsLikelySame = (a: string, b: string) => {
  const norm = (p: string) =>
    decodeURIComponent(p.replace(/\/$/, '').replace(/^file:\/\//, ''));
  return a === b || norm(a) === norm(b);
};

const mergeMp4FilesFromDocuments = async (
  entries: OfflineLibraryEntry[]
): Promise<OfflineLibraryEntry[]> => {
  const baseDir = FileSystem.documentDirectory;
  if (!baseDir) {
    return entries;
  }

  let names: string[] = [];
  try {
    names = await FileSystem.readDirectoryAsync(baseDir);
  } catch {
    return entries;
  }

  const merged: OfflineLibraryEntry[] = [...entries];
  for (const name of names) {
    if (!name.toLowerCase().endsWith('.mp4')) continue;

    const localUri = baseDir.endsWith('/')
      ? `${baseDir}${name}`
      : `${baseDir}/${name}`;

    if (
      merged.some((e) =>
        pathsLikelySame(e.localUri || '', localUri)
      )
    ) {
      continue;
    }

    const base = name.replace(/\.mp4$/i, '').replace(/\.mp4$/i, '');
    merged.push({
      id: `offline_${base}`,
      localUri,
      name: base.replace(/_/g, ' ').trim() || 'Offline track',
      artist: 'Offline',
      downloadedAt: 0,
    });
  }

  return merged.sort((a, b) => b.downloadedAt - a.downloadedAt);
};

interface OfflineLibraryState {
  entries: OfflineLibraryEntry[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addEntry: (entry: OfflineLibraryEntry) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
}

export const useOfflineLibraryStore = create<OfflineLibraryState>((set, get) => ({
  entries: [],
  hydrated: false,

  hydrate: async () =>
    runOfflineSerialized(async () => {
      let fromDisk: OfflineLibraryEntry[] = [];
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            fromDisk = parsed.filter(
              (e): e is OfflineLibraryEntry =>
                typeof e === 'object' &&
                e !== null &&
                typeof (e as OfflineLibraryEntry).id === 'string' &&
                typeof (e as OfflineLibraryEntry).localUri === 'string'
            );
          }
        }
      } catch {
        fromDisk = [];
      }

      const merged = await mergeMp4FilesFromDocuments(fromDisk);
      set({ entries: merged, hydrated: true });

      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
    }),

  addEntry: async (entry) =>
    runOfflineSerialized(async () => {
      const prev = get().entries.filter((e) => e.id !== entry.id);
      const next = [...prev, entry].sort(
        (a, b) => b.downloadedAt - a.downloadedAt
      );
      set({ entries: next, hydrated: true });
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }),

  removeEntry: async (id) =>
    runOfflineSerialized(async () => {
      const entry = get().entries.find((e) => e.id === id);
      if (entry?.localUri) {
        try {
          const info = await FileSystem.getInfoAsync(entry.localUri);
          if (info.exists) {
            await FileSystem.deleteAsync(entry.localUri, { idempotent: true });
          }
        } catch {
          // ignore
        }
      }
      const next = get().entries.filter((e) => e.id !== id);
      set({ entries: next, hydrated: true });
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }),
}));
