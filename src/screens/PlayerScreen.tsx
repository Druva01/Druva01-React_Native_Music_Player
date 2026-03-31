import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Pressable,
  Modal,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
  Share,
  PanResponder,
  GestureResponderEvent,
  LayoutChangeEvent,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { SafeAreaView } from 'react-native-safe-area-context';
import TrackPlayer, { usePlaybackState, useProgress, State } from 'react-native-track-player';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { getSongByIdCached } from '../api';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePlayerStore } from '../store/playerStore';
import { useQueueStore } from '../store/queueStore';
import { useOfflineLibraryStore } from '../store/offlineLibraryStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type PlayerNavProp = StackNavigationProp<RootStackParamList, 'Player'>;

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
};

const sanitizeDownloadUrl = (rawUrl?: string) => {
  if (!rawUrl) {
    return '';
  }

  let nextUrl = rawUrl.trim();
  Object.entries(HTML_ENTITY_MAP).forEach(([entity, value]) => {
    nextUrl = nextUrl.replaceAll(entity, value);
  });
  nextUrl = nextUrl.replace(/^"+|"+$/g, '');

  if (nextUrl.startsWith('http://')) {
    nextUrl = `https://${nextUrl.slice('http://'.length)}`;
  }

  return nextUrl;
};

const sanitizeFileName = (rawName: string) =>
  rawName.replace(/[^a-zA-Z0-9_-]/g, '_');
const PREFERRED_AUDIO_QUALITIES = ['320kbps', '160kbps', '96kbps', '48kbps', '12kbps'];

const PlayerScreen: React.FC = () => {
  const navigation = useNavigation<PlayerNavProp>();
  const [isSeeking, setIsSeeking] = useState(false);
  const [sliderValue, setSliderValue] = useState(0);
  const [seekBarWidth, setSeekBarWidth] = useState(1);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [isOptionsVisible, setIsOptionsVisible] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const currentSong = usePlayerStore((state) => state.currentSong);
  const setIsPlayerScreenOpen = usePlayerStore(
    (state) => state.setIsPlayerScreenOpen
  );

  const queue = useQueueStore((state) => state.queue);
  const currentIndex = useQueueStore((state) => state.currentIndex);
  const shuffleMode = useQueueStore((state) => state.shuffleMode);
  const repeatMode = useQueueStore((state) => state.repeatMode);
  const playTrackAtIndex = useQueueStore((state) => state.playTrackAtIndex);
  const setShuffleMode = useQueueStore((state) => state.setShuffleMode);
  const setRepeatMode = useQueueStore((state) => state.setRepeatMode);

  const addOfflineEntry = useOfflineLibraryStore((s) => s.addEntry);
  const removeOfflineEntry = useOfflineLibraryStore((s) => s.removeEntry);
  const offlineEntries = useOfflineLibraryStore((s) => s.entries);
  const favoriteSongs = useFavoritesStore((s) => s.songs);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);

  const playbackState = usePlaybackState();
  const { position, duration: trackDuration } = useProgress(500);
  const isPlaying = playbackState.state === State.Playing;

  useEffect(() => {
    setIsPlayerScreenOpen(true);
    return () => setIsPlayerScreenOpen(false);
  }, [setIsPlayerScreenOpen]);

  useEffect(() => {
    if (!isSeeking) {
      setSliderValue(Number.isFinite(position) ? position : 0);
    }
  }, [position, isSeeking]);

  useEffect(() => {
    if (!statusMessage) {
      return;
    }
    const timer = setTimeout(() => setStatusMessage(''), 2200);
    return () => clearTimeout(timer);
  }, [statusMessage]);

  useEffect(() => {
    const checkDownloaded = async () => {
      if (!currentSong?.id) {
        setIsDownloaded(false);
        return;
      }

      try {
        const safeSongId = sanitizeFileName(currentSong.id);
        const expectedPath = `${FileSystem.documentDirectory}${safeSongId}.mp4`;
        const matchedEntry =
          offlineEntries.find((entry) => entry.id === currentSong.id) ??
          offlineEntries.find((entry) => entry.localUri.includes(`${safeSongId}.mp4`));

        const expectedInfo = await FileSystem.getInfoAsync(expectedPath);

        if (matchedEntry) {
          const entryInfo = await FileSystem.getInfoAsync(matchedEntry.localUri);
          const isPresent = !!entryInfo.exists || !!expectedInfo.exists;
          if (!isPresent) {
            await removeOfflineEntry(matchedEntry.id);
          }
          setIsDownloaded(isPresent);
          return;
        }

        // No library entry means this should not be treated as downloaded.
        // If a stale file exists, remove it so user can download again cleanly.
        if (expectedInfo.exists) {
          await FileSystem.deleteAsync(expectedPath, { idempotent: true });
        }
        setIsDownloaded(false);
      } catch {
        setIsDownloaded(false);
      }
    };

    void checkDownloaded();
  }, [currentSong, offlineEntries, removeOfflineEntry]);

  const imageUrl =
    (currentSong?.image?.find((img) => img.quality === '500x500') as { link?: string; url?: string } | undefined)?.link ||
    (currentSong?.image?.find((img) => img.quality === '500x500') as { link?: string; url?: string } | undefined)?.url ||
    'https://via.placeholder.com/500';

  const artistNames = (() => {
    const primary = currentSong?.artists?.primary as unknown;
    if (typeof primary === 'string' && primary.trim().length) {
      return primary;
    }
    if (Array.isArray(primary)) {
      const names = primary
        .map((artist) =>
          typeof artist === 'string'
            ? artist
            : (artist as { name?: string })?.name ?? ''
        )
        .filter(Boolean)
        .join(', ');
      if (names.length) {
        return names;
      }
    }
    return 'Unknown Artist';
  })();

  const totalDuration = useMemo(
    () => trackDuration || Number(currentSong?.duration) || 1,
    [currentSong?.duration, trackDuration]
  );
  const artworkSize = useMemo(
    () => Math.min(screenWidth - 48, screenHeight * 0.42),
    []
  );
  const displayedPosition = isSeeking ? sliderValue : Number.isFinite(position) ? position : 0;
  const progressRatio =
    totalDuration > 0 ? Math.max(0, Math.min(displayedPosition / totalDuration, 1)) : 0;
  const isFavorite = useMemo(
    () => !!currentSong?.id && favoriteSongs.some((song) => song.id === currentSong.id),
    [currentSong?.id, favoriteSongs]
  );

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return '0:00';
    }

    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handlePlayPause = async () => {
    if (isPlaying) {
      await TrackPlayer.pause();
    } else {
      await TrackPlayer.play();
    }
  };

  const handleSeekBy = async (deltaSeconds: number) => {
    const currentPos = Number.isFinite(position) ? position : 0;
    const nextPos = Math.max(
      0,
      Math.min(currentPos + deltaSeconds, Math.max(totalDuration, 1))
    );
    await TrackPlayer.seekTo(nextPos);
  };

  const handleNext = async () => {
    if (!queue.length) {
      return;
    }

    if (shuffleMode && queue.length > 1) {
      let nextIndex = Math.floor(Math.random() * queue.length);
      if (nextIndex === currentIndex) {
        nextIndex = (currentIndex + 1) % queue.length;
      }
      await playTrackAtIndex(nextIndex);
      return;
    }

    if (currentIndex < queue.length - 1) {
      await playTrackAtIndex(currentIndex + 1);
      return;
    }

    if (repeatMode === 'all') {
      await playTrackAtIndex(0);
    }
  };

  const handlePrev = async () => {
    if (position > 3) {
      await TrackPlayer.seekTo(0);
      return;
    }

    if (!queue.length) {
      await TrackPlayer.seekTo(0);
      return;
    }

    if (shuffleMode && queue.length > 1) {
      let prevIndex = Math.floor(Math.random() * queue.length);
      if (prevIndex === currentIndex) {
        prevIndex = currentIndex === 0 ? queue.length - 1 : currentIndex - 1;
      }
      await playTrackAtIndex(prevIndex);
      return;
    }

    if (currentIndex > 0) {
      await playTrackAtIndex(currentIndex - 1);
      return;
    }

    if (repeatMode === 'all') {
      await playTrackAtIndex(queue.length - 1);
      return;
    }

    await TrackPlayer.seekTo(0);
  };

  const handleRepeat = () => {
    if (repeatMode === 'off') {
      setRepeatMode('all');
    } else if (repeatMode === 'all') {
      setRepeatMode('one');
    } else {
      setRepeatMode('off');
    }
  };

  const handleShuffle = () => {
    setShuffleMode(!shuffleMode);
  };

  const updateSeekFromTouch = (pageX: number, locationX: number) => {
    const relativeX = pageX ? locationX : 0;
    const clampedX = Math.max(0, Math.min(relativeX, seekBarWidth));
    const nextValue = (clampedX / seekBarWidth) * Math.max(totalDuration, 1);
    setSliderValue(nextValue);
    return nextValue;
  };

  const handleSeekBarLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0) {
      setSeekBarWidth(width);
    }
  };

  const handleSeekBarPress = async (event: GestureResponderEvent) => {
    setIsSeeking(true);
    const val = updateSeekFromTouch(event.nativeEvent.pageX, event.nativeEvent.locationX);
    try {
      await TrackPlayer.seekTo(val);
    } finally {
      setIsSeeking(false);
    }
  };

  const seekPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          setIsSeeking(true);
          updateSeekFromTouch(event.nativeEvent.pageX, event.nativeEvent.locationX);
        },
        onPanResponderMove: (event) => {
          updateSeekFromTouch(event.nativeEvent.pageX, event.nativeEvent.locationX);
        },
        onPanResponderRelease: async (event) => {
          const val = updateSeekFromTouch(
            event.nativeEvent.pageX,
            event.nativeEvent.locationX
          );
          try {
            await TrackPlayer.seekTo(val);
          } finally {
            setIsSeeking(false);
          }
        },
        onPanResponderTerminate: () => {
          setIsSeeking(false);
        },
      }),
    [seekBarWidth, totalDuration]
  );

  const handleDownload = async () => {
    if (!currentSong?.id) {
      return;
    }
    if (isDownloaded) {
      setStatusMessage('Song already downloaded.');
      return;
    }

    const pickDownloadUrl = (items?: Array<{ quality?: string; link?: string; url?: string }>) => {
      const preferred = PREFERRED_AUDIO_QUALITIES.map((quality) =>
        items?.find((item) => item.quality === quality)
      ).find(Boolean);
      return (
        preferred?.link ??
        preferred?.url ??
        items?.find((item) => item?.url || item?.link)?.link ??
        items?.find((item) => item?.url || item?.link)?.url
      );
    };

    let downloadUrl = pickDownloadUrl(currentSong.downloadUrl);
    if (!downloadUrl) {
      try {
        const full = await getSongByIdCached(currentSong.id);
        downloadUrl = pickDownloadUrl(full.data?.[0]?.downloadUrl);
      } catch {
        // ignore fallback fetch errors
      }
    }

    const sanitizedDownloadUrl = sanitizeDownloadUrl(downloadUrl);

    if (!sanitizedDownloadUrl) {
      console.warn('Download skipped: no valid URL found for this song.');
      setStatusMessage('Download URL not available for this track.');
      return;
    }

    const safeSongId = sanitizeFileName(currentSong.id);
    const targetPath = `${FileSystem.documentDirectory}${safeSongId}.mp4`;
    try {
      setIsDownloading(true);
      setStatusMessage('Downloading...');
      const downloadResult = await FileSystem.downloadAsync(
        sanitizedDownloadUrl,
        targetPath
      );
      const localUri = downloadResult.uri || targetPath;
      setIsDownloaded(true);
      const artworkUrl =
        currentSong.image?.find((i) => i.quality === '500x500')?.url ??
        currentSong.image?.find((i) => i.quality === '500x500')?.link ??
        currentSong.image?.find((i) => i.quality === '150x150')?.url ??
        currentSong.image?.find((i) => i.quality === '150x150')?.link ??
        undefined;
      await addOfflineEntry({
        id: currentSong.id,
        localUri,
        name: currentSong.name,
        artist: artistNames,
        artworkUrl,
        downloadedAt: Date.now(),
      });
      setStatusMessage('Download complete.');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to download this song right now.';
      console.warn('Download failed:', message);
      setStatusMessage('Download failed.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleRemoveOfflineDownload = async () => {
    if (!currentSong?.id) {
      return;
    }

    const safeSongId = sanitizeFileName(currentSong.id);
    const expectedPath = `${FileSystem.documentDirectory}${safeSongId}.mp4`;
    const matchedEntry =
      offlineEntries.find((entry) => entry.id === currentSong.id) ??
      offlineEntries.find((entry) => entry.localUri.includes(`${safeSongId}.mp4`));

    try {
      if (matchedEntry) {
        await removeOfflineEntry(matchedEntry.id);
      } else {
        const info = await FileSystem.getInfoAsync(expectedPath);
        if (info.exists) {
          await FileSystem.deleteAsync(expectedPath, { idempotent: true });
        }
      }
      setIsDownloaded(false);
      setIsOptionsVisible(false);
    } catch {
      console.warn('Delete failed: unable to remove offline download right now.');
    }
  };

  const handleShareSong = async () => {
    if (!currentSong) {
      return;
    }
    try {
      await Share.share({
        message: `${sanitizeSongTitle(currentSong.name)} - ${artistNames}`,
      });
    } catch {
      // ignore
    } finally {
      setIsOptionsVisible(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (!currentSong) {
      return;
    }
    try {
      await toggleFavorite(currentSong);
    } catch {
      console.warn('Favorites update failed.');
    }
  };

  if (!currentSong) {
    return null;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.topIconButton}
          onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
        >
          <Text style={styles.topIcon}>←</Text>
        </TouchableOpacity>
        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.topIconButton}
            onPress={handleDownload}
            disabled={isDownloading}
          >
            {isDownloading ? (
              <ActivityIndicator size="small" color="#FF8A1F" />
            ) : (
              <Text style={[styles.topIcon, isDownloaded && styles.topIconSuccess]}>
                {isDownloaded ? '✓' : '⤓'}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.topIconButton}
            onPress={() => navigation.navigate('Queue' as never)}
          >
            <Text style={styles.topIcon}>☰</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.topIconButton}
            onPress={() => setIsOptionsVisible(true)}
          >
            <Text style={styles.topIcon}>⋯</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.artworkContainer}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={[styles.artwork, { width: artworkSize, height: artworkSize }]}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.artwork, { width: artworkSize, height: artworkSize }]} />
        )}
      </View>

      <View style={styles.infoContainer}>
        <Text style={styles.songName} numberOfLines={1}>
          {sanitizeSongTitle(currentSong.name)}
        </Text>
        <Text style={styles.artistName} numberOfLines={1}>
          {artistNames}
        </Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.seekContainer}>
        <View
          style={styles.seekBarHitbox}
          onLayout={handleSeekBarLayout}
          onStartShouldSetResponder={() => true}
          onResponderRelease={handleSeekBarPress}
        >
          <View style={styles.seekBarTrack} {...seekPanResponder.panHandlers}>
            <View style={[styles.seekBarProgress, { width: `${progressRatio * 100}%` }]} />
            <View style={[styles.seekBarThumb, { left: `${progressRatio * 100}%` }]} />
          </View>
        </View>
        <View style={styles.timeContainer}>
          <Text style={styles.timeText}>{formatTime(displayedPosition)}</Text>
          <Text style={styles.timeText}>{formatTime(totalDuration)}</Text>
        </View>
      </View>

      <View style={styles.transportRow}>
        <TouchableOpacity onPress={handlePrev} style={styles.smallControl}>
          <Text style={styles.smallControlIcon}>|◀</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void handleSeekBy(-10)} style={styles.smallControl}>
          <Text style={styles.smallControlIcon}>↺10</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.playButton} onPress={handlePlayPause}>
          <Text style={styles.playButtonText}>{isPlaying ? '❚❚' : '▶'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void handleSeekBy(10)} style={styles.smallControl}>
          <Text style={styles.smallControlIcon}>10↻</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleNext} style={styles.smallControl}>
          <Text style={styles.smallControlIcon}>▶|</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.utilityRow}>
        <TouchableOpacity onPress={() => void handleToggleFavorite()} style={styles.utilityButton}>
          <Text style={[styles.utilityIcon, isFavorite && styles.utilityIconActive]}>
            {isFavorite ? '♥' : '♡'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleShuffle} style={styles.utilityButton}>
          <Text style={[styles.utilityIcon, shuffleMode && styles.utilityIconActive]}>⇄</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleRepeat} style={styles.utilityButton}>
          <Text style={[styles.utilityIcon, repeatMode !== 'off' && styles.utilityIconActive]}>
            {repeatMode === 'one' ? '1↻' : '↻'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleDownload} style={styles.utilityButton} disabled={isDownloading}>
          {isDownloading ? (
            <ActivityIndicator size="small" color="#FF8A1F" />
          ) : (
            <Text style={[styles.utilityIcon, isDownloaded && styles.utilityIconSuccess]}>
              {isDownloaded ? '✓' : '⤓'}
            </Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('Queue' as never)}
          style={styles.utilityButton}
        >
          <Text style={styles.utilityIcon}>☰</Text>
        </TouchableOpacity>
      </View>
      {statusMessage ? <Text style={styles.statusMessage}>{statusMessage}</Text> : null}

      <Modal
        visible={isOptionsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsOptionsVisible(false)}
      >
        <Pressable
          style={styles.optionsBackdrop}
          onPress={() => setIsOptionsVisible(false)}
        />
        <View style={styles.optionsSheet}>
          <View style={styles.optionsHandle} />
          <View style={styles.optionsSongHeader}>
            <Text style={styles.optionsSongName} numberOfLines={1}>
              {sanitizeSongTitle(currentSong.name)}
            </Text>
            <Text style={styles.optionsSongArtist} numberOfLines={1}>
              {artistNames}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.optionItem}
            onPress={async () => {
              await useQueueStore.getState().addToQueue(currentSong);
              setIsOptionsVisible(false);
            }}
          >
            <Text style={styles.optionText}>Add to Playing Queue</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.optionItem}
            onPress={() => {
              setIsOptionsVisible(false);
              navigation.navigate('Queue');
            }}
          >
            <Text style={styles.optionText}>Go to Queue</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.optionItem}
            onPress={() => {
              setIsOptionsVisible(false);
              navigation.navigate('MainTabs', {
                screen: 'Playlists',
                params: { pendingSong: currentSong },
              });
            }}
          >
            <Text style={styles.optionText}>Add to Playlist</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.optionItem}
            onPress={() => {
              setIsOptionsVisible(false);
            }}
          >
            <Text style={styles.optionText}>Details</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.optionItem}
            onPress={async () => {
              setIsOptionsVisible(false);
              await handleToggleFavorite();
            }}
          >
            <Text style={styles.optionText}>
              {isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.optionItem} onPress={() => void handleShareSong()}>
            <Text style={styles.optionText}>Share</Text>
          </TouchableOpacity>
          {isDownloaded ? (
            <TouchableOpacity
              style={styles.optionItem}
              onPress={() => void handleRemoveOfflineDownload()}
            >
              <Text style={styles.optionTextDanger}>Delete Offline Download</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.optionItem}
              onPress={async () => {
                setIsOptionsVisible(false);
                await handleDownload();
              }}
            >
              <Text style={styles.optionText}>Download Offline</Text>
            </TouchableOpacity>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 18,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topIcon: {
    color: '#232323',
    fontSize: 30,
    fontWeight: '500',
  },
  topIconSuccess: {
    color: '#2E9E61',
  },
  artworkContainer: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  artwork: {
    borderRadius: 36,
    backgroundColor: '#E9E9E9',
  },
  infoContainer: {
    paddingHorizontal: 28,
  },
  songName: {
    color: '#1E1E1E',
    fontSize: 52,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  artistName: {
    color: '#4D4D4D',
    fontSize: 20,
    textAlign: 'center',
  },
  divider: {
    marginTop: 20,
    marginHorizontal: 20,
    height: 1,
    backgroundColor: '#E2E2E2',
  },
  seekContainer: {
    paddingHorizontal: 20,
    marginTop: 14,
    marginBottom: 6,
  },
  seekBarHitbox: {
    width: '100%',
    height: 36,
    justifyContent: 'center',
  },
  seekBarTrack: {
    height: 14,
    borderRadius: 999,
    backgroundColor: '#DEDEDE',
    overflow: 'visible',
    justifyContent: 'center',
  },
  seekBarProgress: {
    height: 14,
    borderRadius: 999,
    backgroundColor: '#FF8A1F',
  },
  seekBarThumb: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FF8A1F',
    marginLeft: -17,
    top: -10,
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeText: {
    color: '#2B2B2B',
    fontSize: 16,
    fontWeight: '500',
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 18,
    marginTop: 14,
    paddingHorizontal: 10,
  },
  smallControl: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallControlIcon: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '800',
  },
  playButton: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#FF8A1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonText: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '800',
    marginLeft: 2,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 24,
    paddingHorizontal: 26,
  },
  utilityButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityIcon: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '700',
  },
  utilityIconActive: {
    color: '#FF8A1F',
  },
  utilityIconSuccess: {
    color: '#2E9E61',
  },
  optionsBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  optionsSheet: {
    marginTop: 'auto',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  optionsHandle: {
    width: 54,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#DDDDDD',
    alignSelf: 'center',
    marginBottom: 14,
  },
  optionsSongHeader: {
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  optionsSongName: {
    color: '#1F1F1F',
    fontSize: 22,
    fontWeight: '700',
  },
  optionsSongArtist: {
    color: '#666666',
    fontSize: 16,
    marginTop: 2,
  },
  optionItem: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F4',
  },
  optionText: {
    color: '#232323',
    fontSize: 19,
    fontWeight: '600',
  },
  optionTextDanger: {
    color: '#D94B39',
    fontSize: 19,
    fontWeight: '700',
  },
  statusMessage: {
    color: '#6A6A6A',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
});

export default PlayerScreen;
