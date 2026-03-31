import React, { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import TrackPlayer, {
  AppKilledPlaybackBehavior,
  Capability,
  Event,
  State,
} from 'react-native-track-player';
import RootNavigator from './src/navigation/RootNavigator';
import { usePlayerStore } from './src/store/playerStore';
import { useQueueStore } from './src/store/queueStore';
import { useOfflineLibraryStore } from './src/store/offlineLibraryStore';
import { useFavoritesStore } from './src/store/favoritesStore';
import { usePlaylistsStore } from './src/store/playlistsStore';
import { Song } from './src/types';
import { enableFreeze, enableScreens } from 'react-native-screens';

const RECENTLY_PLAYED_SONGS_KEY = 'lokal_music_recently_played_songs_v1';

enableScreens(true);
enableFreeze(true);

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

async function setupPlayer() {
  try {
    await TrackPlayer.setupPlayer();
  } catch (e: any) {
    if (!e.message?.includes('already been initialized')) {
      console.log('TrackPlayer setup error:', e);
    }
  }

  try {
    await TrackPlayer.updateOptions({
      android: {
        appKilledPlaybackBehavior:
          AppKilledPlaybackBehavior.StopPlaybackAndRemoveNotification,
      },
      capabilities: [
        Capability.Play,
        Capability.Pause,
        Capability.SkipToNext,
        Capability.SkipToPrevious,
        Capability.Stop,
        Capability.SeekTo,
      ],
      compactCapabilities: [
        Capability.Play,
        Capability.Pause,
        Capability.SkipToNext,
      ],
    });
  } catch (e) {
    console.log('TrackPlayer options error:', e);
  }
}

export default function App() {
  const loadPersistedQueue = useQueueStore((state) => state.loadPersistedQueue);
  const hydrateOfflineLibrary = useOfflineLibraryStore((state) => state.hydrate);
  const hydrateFavorites = useFavoritesStore((state) => state.hydrate);
  const hydratePlaylists = usePlaylistsStore((state) => state.hydrate);

  useEffect(() => {
    const initializeApp = async () => {
      await setupPlayer();
      // Load offline library before queue so downloads stay visible even if queue restore fails offline.
      await hydrateOfflineLibrary();
      await hydrateFavorites();
      await hydratePlaylists();
      try {
        await loadPersistedQueue();
      } catch (e) {
        console.warn('Persisted queue restore failed', e);
      }
    };

    initializeApp();

    const playbackStateSubscription = TrackPlayer.addEventListener(
      Event.PlaybackState,
      ({ state }) => {
        usePlayerStore.getState().setIsPlaying(state === State.Playing);
      }
    );

    const activeTrackSubscription = TrackPlayer.addEventListener(
      Event.PlaybackActiveTrackChanged,
      ({ index }) => {
        if (typeof index !== 'number' || index < 0) {
          return;
        }

        const { queue, setCurrentIndex } = useQueueStore.getState();
        const nextSong = queue[index];

        setCurrentIndex(index);

        if (nextSong) {
          usePlayerStore.getState().setCurrentSong(nextSong);
          void recordRecentlyPlayedSong(nextSong);
        }
      }
    );

    return () => {
      playbackStateSubscription.remove();
      activeTrackSubscription.remove();
    };
  }, [loadPersistedQueue, hydrateOfflineLibrary, hydrateFavorites, hydratePlaylists]);

  return <RootNavigator />;
}
