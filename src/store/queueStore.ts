import AsyncStorage from '@react-native-async-storage/async-storage';
import TrackPlayer, { RepeatMode, State } from 'react-native-track-player';
import { create } from 'zustand';
import { Song } from '../types';
import { usePlayerStore } from './playerStore';

const QUEUE_STORAGE_KEY = 'lokal_music_queue_v1';
const RECENTLY_PLAYED_SONGS_KEY = 'lokal_music_recently_played_songs_v1';

const recordRecentlyPlayedSong = async (song: Song) => {
  try {
    const raw = await AsyncStorage.getItem(RECENTLY_PLAYED_SONGS_KEY);
    const prev = raw ? (JSON.parse(raw) as Song[]) : [];
    const next = [song, ...prev.filter((item) => item.id !== song.id)].slice(0, 30);
    await AsyncStorage.setItem(RECENTLY_PLAYED_SONGS_KEY, JSON.stringify(next));
  } catch {
    // ignore history persistence errors
  }
};

const trackPlayerRepeatMode = (mode: 'off' | 'all' | 'one') => {
  if (mode === 'all') {
    return RepeatMode.Queue;
  }
  if (mode === 'one') {
    return RepeatMode.Track;
  }
  return RepeatMode.Off;
};

const applyRepeatModeToTrackPlayer = (mode: 'off' | 'all' | 'one') =>
  TrackPlayer.setRepeatMode(trackPlayerRepeatMode(mode)).catch(() => undefined);

const PREFERRED_AUDIO_QUALITIES = ['320kbps', '160kbps', '96kbps', '48kbps', '12kbps'];

const getAudioUrl = (song: Song) => {
  if (song.offlineLocalUri) {
    return song.offlineLocalUri;
  }

  const byQuality = PREFERRED_AUDIO_QUALITIES.map((quality) =>
    song.downloadUrl?.find((item) => item.quality === quality)
  ).find(Boolean);

  return (
    byQuality?.url ??
    byQuality?.link ??
    song.downloadUrl?.find((item) => item.url || item.link)?.url ??
    song.downloadUrl?.find((item) => item.url || item.link)?.link ??
    ''
  );
};

const getArtworkUrl = (song: Song) =>
  song.image?.find((item) => item.quality === '500x500')?.url ??
  song.image?.find((item) => item.quality === '500x500')?.link ??
  song.image?.find((item) => item.quality === '150x150')?.url ??
  song.image?.find((item) => item.quality === '150x150')?.link ??
  song.image?.[song.image.length - 1]?.url ??
  song.image?.[song.image.length - 1]?.link ??
  '';

const buildTrack = (song: Song) => ({
  id: song.id,
  url: getAudioUrl(song),
  title: song.name,
  artist:
    song.artists?.primary?.map((artist) => artist.name).join(', ') ||
    'Unknown Artist',
  artwork: getArtworkUrl(song),
  duration: Number(song.duration) || 0,
});

type PersistedQueueState = {
  queue: Song[];
  currentIndex: number;
  shuffleMode: boolean;
  repeatMode: 'off' | 'all' | 'one';
};

const syncTrackPlayerQueue = async (
  queue: Song[],
  repeatMode: 'off' | 'all' | 'one'
) => {
  const tracks = queue
    .map(buildTrack)
    .filter((track) => typeof track.url === 'string' && track.url.length > 0);

  await TrackPlayer.reset();

  if (tracks.length) {
    await TrackPlayer.add(tracks);
  }
  await applyRepeatModeToTrackPlayer(repeatMode);
};

const persistQueueState = async (state: PersistedQueueState) => {
  await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(state));
};

interface QueueState {
  queue: Song[];
  currentIndex: number;
  shuffleMode: boolean;
  repeatMode: 'off' | 'all' | 'one';
  addToQueue: (song: Song) => Promise<void>;
  addManyToQueue: (songs: Song[]) => Promise<void>;
  /** Replace queue with songs and start playback at startIndex. */
  replaceQueueAndPlay: (songs: Song[], startIndex: number) => Promise<void>;
  /** Replace existing queue item with same id, or append; then play that index. */
  upsertQueueSongAndPlay: (song: Song) => Promise<void>;
  removeFromQueue: (index: number) => Promise<void>;
  reorderQueue: (from: number, to: number) => Promise<void>;
  playTrackAtIndex: (index: number) => Promise<void>;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  setCurrentIndex: (index: number) => void;
  setShuffleMode: (shuffle: boolean) => void;
  setRepeatMode: (repeat: 'off' | 'all' | 'one') => void;
  clearQueue: () => Promise<void>;
  loadPersistedQueue: () => Promise<void>;
}

export const useQueueStore = create<QueueState>((set, get) => ({
  queue: [],
  currentIndex: 0,
  shuffleMode: false,
  repeatMode: 'off',

  // Persist as one blob to keep queue + modes consistent.
  // Also lets QueueScreen restore highlight/current track after restart.
  // (No auto-play on app start; we only restore selection.)
  // eslint-disable-next-line @typescript-eslint/require-await
  loadPersistedQueue: async () => {
    const saved = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
    if (!saved) {
      return;
    }

    let parsed: PersistedQueueState | null = null;
    try {
      parsed = JSON.parse(saved) as PersistedQueueState;
    } catch {
      parsed = null;
    }

    if (!parsed || !Array.isArray(parsed.queue)) {
      return;
    }

    const nextQueue = parsed.queue;
    const nextIndex =
      typeof parsed.currentIndex === 'number' && parsed.currentIndex >= 0
        ? Math.min(parsed.currentIndex, Math.max(0, nextQueue.length - 1))
        : 0;

    set({
      queue: nextQueue,
      currentIndex: nextIndex,
      shuffleMode: !!parsed.shuffleMode,
      repeatMode: parsed.repeatMode ?? 'off',
    });

    const restoredRepeat = parsed.repeatMode ?? 'off';
    await syncTrackPlayerQueue(nextQueue, restoredRepeat);
    if (nextQueue.length && nextQueue[nextIndex]) {
      try {
        await TrackPlayer.skip(nextIndex);
      } catch {
        try {
          await TrackPlayer.skip(0);
        } catch {
          // ignore
        }
      }
      usePlayerStore.getState().setCurrentSong(nextQueue[nextIndex] ?? null);
    }
  },

  addToQueue: async (song) => {
    const newQueue = [...get().queue, song];
    set({ queue: newQueue });
    await persistQueueState({
        queue: newQueue,
        currentIndex: get().currentIndex,
        shuffleMode: get().shuffleMode,
        repeatMode: get().repeatMode,
      } satisfies PersistedQueueState);

    const track = buildTrack(song);
    if (track.url) {
      try {
        await TrackPlayer.add(track);
      } catch (error) {
        console.log('Add to queue error:', error);
      }
    }
  },

  addManyToQueue: async (songs) => {
    const existingQueue = get().queue;
    const existingIds = new Set(existingQueue.map((song) => song.id));
    const songsToAppend = songs.filter((song) => song?.id && !existingIds.has(song.id));

    if (!songsToAppend.length) {
      return;
    }

    const newQueue = [...existingQueue, ...songsToAppend];
    set({ queue: newQueue });

    await persistQueueState({
      queue: newQueue,
      currentIndex: get().currentIndex,
      shuffleMode: get().shuffleMode,
      repeatMode: get().repeatMode,
    } satisfies PersistedQueueState);

    const tracks = songsToAppend
      .map(buildTrack)
      .filter((track) => typeof track.url === 'string' && track.url.length > 0);

    if (!tracks.length) {
      return;
    }

    try {
      await TrackPlayer.add(tracks);
    } catch (error) {
      console.log('Add many to queue error:', error);
    }
  },

  replaceQueueAndPlay: async (songs, startIndex) => {
    const nextQueue = songs.filter((s) => !!s?.id);
    if (!nextQueue.length) {
      return;
    }

    const clampedIndex = Math.max(
      0,
      Math.min(startIndex, nextQueue.length - 1)
    );

    set({ queue: nextQueue, currentIndex: clampedIndex });
    await syncTrackPlayerQueue(nextQueue, get().repeatMode);
    await TrackPlayer.skip(clampedIndex);
    await TrackPlayer.play();
    usePlayerStore.getState().setCurrentSong(nextQueue[clampedIndex] ?? null);
    await recordRecentlyPlayedSong(nextQueue[clampedIndex]);

    await persistQueueState({
        queue: nextQueue,
        currentIndex: clampedIndex,
        shuffleMode: get().shuffleMode,
        repeatMode: get().repeatMode,
      } satisfies PersistedQueueState);
  },

  upsertQueueSongAndPlay: async (song) => {
    const q = get().queue;
    const idx = q.findIndex((s) => s.id === song.id);
    const newQueue =
      idx >= 0
        ? q.map((s, i) => (i === idx ? song : s))
        : [...q, song];
    const playIndex = idx >= 0 ? idx : newQueue.length - 1;
    set({ queue: newQueue });
    await persistQueueState({
        queue: newQueue,
        currentIndex: get().currentIndex,
        shuffleMode: get().shuffleMode,
        repeatMode: get().repeatMode,
      } satisfies PersistedQueueState);

    if (idx >= 0) {
      await syncTrackPlayerQueue(newQueue, get().repeatMode);
      await TrackPlayer.skip(playIndex);
      await TrackPlayer.play();
      set({ currentIndex: playIndex });
      usePlayerStore.getState().setCurrentSong(newQueue[playIndex] ?? null);
      await recordRecentlyPlayedSong(newQueue[playIndex]);
      await persistQueueState({
        queue: newQueue,
        currentIndex: playIndex,
        shuffleMode: get().shuffleMode,
        repeatMode: get().repeatMode,
      } satisfies PersistedQueueState);
      return;
    }

    await get().playTrackAtIndex(playIndex);
  },

  removeFromQueue: async (index) => {
    const q = get().queue;
    if (index < 0 || index >= q.length) {
      return;
    }

    const oldCurrent = get().currentIndex;
    const newQueue = q.filter((_, i) => i !== index);

    const persistIndex = async (currentIndex: number) => {
      await persistQueueState({
          queue: newQueue,
          currentIndex,
          shuffleMode: get().shuffleMode,
          repeatMode: get().repeatMode,
        } satisfies PersistedQueueState);
    };

    if (!newQueue.length) {
      set({ queue: [], currentIndex: 0 });
      await AsyncStorage.removeItem(QUEUE_STORAGE_KEY);
      usePlayerStore.getState().setCurrentSong(null);
      await syncTrackPlayerQueue([], get().repeatMode);
      return;
    }

    const playbackBefore = await TrackPlayer.getPlaybackState();
    const wasPlaying = playbackBefore.state === State.Playing;

    if (index !== oldCurrent) {
      const newCurrentIndex =
        index < oldCurrent ? oldCurrent - 1 : oldCurrent;

      set({ queue: newQueue, currentIndex: newCurrentIndex });

      try {
        await TrackPlayer.remove(index);
      } catch {
        await syncTrackPlayerQueue(newQueue, get().repeatMode);
        await TrackPlayer.skip(newCurrentIndex);
        if (wasPlaying) {
          await TrackPlayer.play();
        }
        usePlayerStore.getState().setCurrentSong(newQueue[newCurrentIndex] ?? null);
        await persistIndex(newCurrentIndex);
        return;
      }

      let resolvedIndex = newCurrentIndex;
      const activeTrack = await TrackPlayer.getActiveTrack();
      if (activeTrack) {
        const byId = newQueue.findIndex((s) => s.id === activeTrack.id);
        if (byId >= 0) {
          resolvedIndex = byId;
        }
      }

      set({ currentIndex: resolvedIndex });
      usePlayerStore.getState().setCurrentSong(newQueue[resolvedIndex] ?? null);
      await persistIndex(resolvedIndex);

      if (wasPlaying) {
        const after = await TrackPlayer.getPlaybackState();
        if (after.state !== State.Playing) {
          await TrackPlayer.play();
        }
      }
      return;
    }

    // Removing the currently playing track — native player advances queue; do not reset.
    set({ queue: newQueue });

    try {
      await TrackPlayer.remove(index);
    } catch {
      const fallbackIdx = Math.min(oldCurrent, newQueue.length - 1);
      await syncTrackPlayerQueue(newQueue, get().repeatMode);
      await TrackPlayer.skip(fallbackIdx);
      await TrackPlayer.play();
      set({ currentIndex: fallbackIdx });
      usePlayerStore.getState().setCurrentSong(newQueue[fallbackIdx] ?? null);
      await persistIndex(fallbackIdx);
      return;
    }

    let resolvedIndex = Math.min(oldCurrent, newQueue.length - 1);
    const activeTrack = await TrackPlayer.getActiveTrack();
    if (activeTrack) {
      const byId = newQueue.findIndex((s) => s.id === activeTrack.id);
      if (byId >= 0) {
        resolvedIndex = byId;
      } else {
        const activeIdx = await TrackPlayer.getActiveTrackIndex();
        if (
          typeof activeIdx === 'number' &&
          activeIdx >= 0 &&
          activeIdx < newQueue.length
        ) {
          resolvedIndex = activeIdx;
        }
      }
    }

    set({ currentIndex: resolvedIndex });
    usePlayerStore.getState().setCurrentSong(newQueue[resolvedIndex] ?? null);
    await persistIndex(resolvedIndex);

    const after = await TrackPlayer.getPlaybackState();
    if (after.state !== State.Playing) {
      await TrackPlayer.play();
    }
  },

  reorderQueue: async (from, to) => {
    const newQueue = [...get().queue];
    const [movedSong] = newQueue.splice(from, 1);

    if (!movedSong) {
      return;
    }

    newQueue.splice(to, 0, movedSong);

    const currentSong = get().queue[get().currentIndex];
    const nextCurrentIndex = currentSong
      ? newQueue.findIndex((song) => song.id === currentSong.id)
      : 0;

    set({ queue: newQueue, currentIndex: Math.max(0, nextCurrentIndex) });
    await persistQueueState({
        queue: newQueue,
        currentIndex: Math.max(0, nextCurrentIndex),
        shuffleMode: get().shuffleMode,
        repeatMode: get().repeatMode,
      } satisfies PersistedQueueState);

    await syncTrackPlayerQueue(newQueue, get().repeatMode);
    try {
      await TrackPlayer.skip(Math.max(0, nextCurrentIndex));
    } catch {
      // ignore
    }
  },

  playTrackAtIndex: async (index) => {
    const queue = get().queue;
    if (!queue.length || !queue[index]) {
      return;
    }

    const repeatMode = get().repeatMode;

    try {
      await applyRepeatModeToTrackPlayer(repeatMode);
      await TrackPlayer.skip(index);
    } catch {
      await syncTrackPlayerQueue(queue, repeatMode);
      await TrackPlayer.skip(index);
    }

    await TrackPlayer.play();

    set({ currentIndex: index });
    usePlayerStore.getState().setCurrentSong(queue[index]);
    await recordRecentlyPlayedSong(queue[index]);

    await persistQueueState({
        queue,
        currentIndex: index,
        shuffleMode: get().shuffleMode,
        repeatMode,
      } satisfies PersistedQueueState);
  },

  playNext: async () => {
    const { queue, currentIndex, shuffleMode, repeatMode } = get();
    if (!queue.length) {
      return;
    }

    if (shuffleMode && queue.length > 1) {
      let nextIndex = Math.floor(Math.random() * queue.length);
      if (nextIndex === currentIndex) {
        nextIndex = (currentIndex + 1) % queue.length;
      }
      await get().playTrackAtIndex(nextIndex);
      return;
    }

    if (currentIndex < queue.length - 1) {
      await get().playTrackAtIndex(currentIndex + 1);
      return;
    }

    if (repeatMode === 'all') {
      await get().playTrackAtIndex(0);
    }
  },

  playPrevious: async () => {
    const { queue, currentIndex, shuffleMode, repeatMode } = get();
    if (!queue.length) {
      return;
    }

    if (shuffleMode && queue.length > 1) {
      let prevIndex = Math.floor(Math.random() * queue.length);
      if (prevIndex === currentIndex) {
        prevIndex = currentIndex === 0 ? queue.length - 1 : currentIndex - 1;
      }
      await get().playTrackAtIndex(prevIndex);
      return;
    }

    if (currentIndex > 0) {
      await get().playTrackAtIndex(currentIndex - 1);
      return;
    }

    if (repeatMode === 'all') {
      await get().playTrackAtIndex(queue.length - 1);
    }
  },

  setCurrentIndex: (index) => set({ currentIndex: index }),
  setShuffleMode: (shuffle) => {
    set({ shuffleMode: shuffle });
    const { queue, currentIndex, repeatMode } = get();
    AsyncStorage.setItem(
      QUEUE_STORAGE_KEY,
      JSON.stringify({ queue, currentIndex, shuffleMode: shuffle, repeatMode } satisfies PersistedQueueState)
    ).catch(() => undefined);
  },
  setRepeatMode: (repeat) => {
    set({ repeatMode: repeat });
    void applyRepeatModeToTrackPlayer(repeat);
    const { queue, currentIndex, shuffleMode } = get();
    AsyncStorage.setItem(
      QUEUE_STORAGE_KEY,
      JSON.stringify({ queue, currentIndex, shuffleMode, repeatMode: repeat } satisfies PersistedQueueState)
    ).catch(() => undefined);
  },

  clearQueue: async () => {
    set({ queue: [], currentIndex: 0 });
    usePlayerStore.getState().setCurrentSong(null);
    await AsyncStorage.removeItem(QUEUE_STORAGE_KEY);
    await TrackPlayer.reset();
  },
}));
