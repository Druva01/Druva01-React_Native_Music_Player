import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Modal,
  StyleSheet,
  ActivityIndicator,
  Share,
  PanResponder,
  GestureResponderEvent,
  LayoutChangeEvent,
  useWindowDimensions,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import TrackPlayer, { usePlaybackState, useProgress, State } from 'react-native-track-player';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { getSongByIdCached } from '../api';
import AppImage from '../components/AppImage';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePlayerStore } from '../store/playerStore';
import { useQueueStore } from '../store/queueStore';
import { useOfflineLibraryStore } from '../store/offlineLibraryStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { getArtistsText, getBestImageUrl } from '../utils/media';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type PlayerNavProp = StackNavigationProp<RootStackParamList, 'Player'>;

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
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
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

  const imageUrl = getBestImageUrl(currentSong?.image) ?? 'https://via.placeholder.com/500';
  const artistNames = getArtistsText(currentSong?.artists?.primary);

  const totalDuration = useMemo(
    () => trackDuration || Number(currentSong?.duration) || 1,
    [currentSong?.duration, trackDuration]
  );
  const isTightHeight = screenHeight < 720;
  const artworkSize = useMemo(
    () =>
      Math.min(
        screenWidth - (isTightHeight ? 72 : 48),
        screenHeight * (isTightHeight ? 0.3 : 0.42)
      ),
    [isTightHeight, screenHeight, screenWidth]
  );
  const isCompactLayout = screenWidth < 380 || screenHeight < 760;
  const topIconFontSize = isCompactLayout ? 24 : 28;
  const topButtonSize = isCompactLayout ? 38 : 42;
  const titleFontSize = useMemo(() => {
    if (isTightHeight) return screenWidth < 360 ? 28 : 32;
    if (screenWidth < 360) return 34;
    if (screenWidth < 420) return 42;
    return 52;
  }, [isTightHeight, screenWidth]);
  const artistFontSize = isTightHeight ? 16 : isCompactLayout ? 18 : 20;
  const transportButtonSize = isTightHeight ? 42 : isCompactLayout ? 50 : 58;
  const transportIconFontSize = isTightHeight ? 18 : isCompactLayout ? 22 : 28;
  const playButtonSize = isTightHeight ? 64 : isCompactLayout ? 74 : 82;
  const playIconSize = isTightHeight ? 24 : isCompactLayout ? 28 : 32;
  const utilityButtonSize = isTightHeight ? 40 : isCompactLayout ? 46 : 54;
  const utilityIconSize = isTightHeight ? 20 : isCompactLayout ? 24 : 28;
  const seekThumbSize = isCompactLayout ? 28 : 34;
  const seekTrackHeight = isCompactLayout ? 12 : 14;
  const playerBottomInset = Math.max(insets.bottom, 18);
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

  const handleClosePlayer = () => {
    setIsPlayerScreenOpen(false);
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate('MainTabs', { screen: 'Home' });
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

      const staleEntry =
        offlineEntries.find((entry) => entry.id === currentSong.id) ??
        offlineEntries.find((entry) => entry.localUri.includes(`${safeSongId}.mp4`));

      if (staleEntry) {
        await removeOfflineEntry(staleEntry.id);
      } else {
        const existingTarget = await FileSystem.getInfoAsync(targetPath);
        if (existingTarget.exists) {
          await FileSystem.deleteAsync(targetPath, { idempotent: true });
        }
      }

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
      <View
        style={[
          styles.playerContent,
          { paddingBottom: playerBottomInset + (isTightHeight ? 10 : isCompactLayout ? 14 : 24) },
        ]}
      >
        <View
          style={[
            styles.topBar,
            {
              paddingHorizontal: isCompactLayout ? 16 : 20,
              paddingBottom: isTightHeight ? 10 : 18,
            },
          ]}
        >
          <TouchableOpacity
            style={[styles.topIconButton, { width: topButtonSize, height: topButtonSize, borderRadius: topButtonSize / 2 }]}
            onPress={handleClosePlayer}
          >
            <Text style={[styles.topIcon, { fontSize: topIconFontSize }]}>←</Text>
          </TouchableOpacity>
          <View style={styles.topActions}>
            <TouchableOpacity
              style={[styles.topIconButton, { width: topButtonSize, height: topButtonSize, borderRadius: topButtonSize / 2 }]}
              onPress={handleDownload}
              disabled={isDownloading}
            >
              {isDownloading ? (
                <ActivityIndicator size="small" color="#FF8A1F" />
              ) : (
                <Text
                  style={[
                    styles.topIcon,
                    { fontSize: topIconFontSize },
                    isDownloaded && styles.topIconSuccess,
                  ]}
                >
                  {isDownloaded ? '✓' : '⤓'}
                </Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.topIconButton, { width: topButtonSize, height: topButtonSize, borderRadius: topButtonSize / 2 }]}
              onPress={() => navigation.navigate('Queue' as never)}
            >
              <Text style={[styles.topIcon, { fontSize: topIconFontSize }]}>☰</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.topIconButton, { width: topButtonSize, height: topButtonSize, borderRadius: topButtonSize / 2 }]}
              onPress={() => setIsOptionsVisible(true)}
            >
              <Text style={[styles.topIcon, { fontSize: topIconFontSize }]}>⋯</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View
          style={[
            styles.artworkContainer,
            {
              marginTop: isTightHeight ? 2 : 8,
              marginBottom: isTightHeight ? 12 : isCompactLayout ? 16 : 20,
            },
          ]}
        >
          <AppImage
            uri={imageUrl}
            style={[styles.artwork, { width: artworkSize, height: artworkSize }]}
          />
        </View>

        <View style={styles.infoContainer}>
          <Text
            style={[
              styles.songName,
              {
                fontSize: titleFontSize,
                lineHeight: isTightHeight ? titleFontSize + 6 : titleFontSize + 10,
                marginBottom: isTightHeight ? 4 : 8,
              },
            ]}
            numberOfLines={isTightHeight ? 1 : 2}
          >
            {sanitizeSongTitle(currentSong.name)}
          </Text>
          <Text style={[styles.artistName, { fontSize: artistFontSize }]} numberOfLines={1}>
            {artistNames}
          </Text>
        </View>

        <View style={[styles.divider, { marginTop: isTightHeight ? 10 : isCompactLayout ? 14 : 20 }]} />

        <View style={[styles.seekContainer, { marginTop: isTightHeight ? 6 : isCompactLayout ? 10 : 14 }]}>
          <View
            style={styles.seekBarHitbox}
            onLayout={handleSeekBarLayout}
            onStartShouldSetResponder={() => true}
            onResponderRelease={handleSeekBarPress}
          >
            <View
              style={[styles.seekBarTrack, { height: seekTrackHeight }]}
              {...seekPanResponder.panHandlers}
            >
              <View
                style={[
                  styles.seekBarProgress,
                  { width: `${progressRatio * 100}%`, height: seekTrackHeight },
                ]}
              />
              <View
                style={[
                  styles.seekBarThumb,
                  {
                    left: `${progressRatio * 100}%`,
                    width: seekThumbSize,
                    height: seekThumbSize,
                    borderRadius: seekThumbSize / 2,
                    marginLeft: -seekThumbSize / 2,
                    top: -(seekThumbSize - seekTrackHeight) / 2,
                  },
                ]}
              />
            </View>
          </View>
          <View style={styles.timeContainer}>
            <Text style={[styles.timeText, isCompactLayout && styles.timeTextCompact]}>
              {formatTime(displayedPosition)}
            </Text>
            <Text style={[styles.timeText, isCompactLayout && styles.timeTextCompact]}>
              {formatTime(totalDuration)}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.transportRow,
            {
              marginTop: isTightHeight ? 6 : isCompactLayout ? 10 : 14,
              paddingHorizontal: isCompactLayout ? 2 : 10,
              marginHorizontal: isCompactLayout ? 10 : 18,
            },
          ]}
        >
          <TouchableOpacity
            onPress={handlePrev}
            style={[styles.smallControl, { width: transportButtonSize, height: transportButtonSize }]}
          >
            <Text style={[styles.smallControlIcon, { fontSize: transportIconFontSize }]}>|◀</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => void handleSeekBy(-10)}
            style={[styles.smallControl, { width: transportButtonSize, height: transportButtonSize }]}
          >
            <Text style={[styles.smallControlIcon, { fontSize: isCompactLayout ? 20 : 24 }]}>↺10</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.playButton,
              { width: playButtonSize, height: playButtonSize, borderRadius: playButtonSize / 2 },
            ]}
            onPress={handlePlayPause}
          >
            <Text style={[styles.playButtonText, { fontSize: playIconSize }]}>
              {isPlaying ? '❚❚' : '▶'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => void handleSeekBy(10)}
            style={[styles.smallControl, { width: transportButtonSize, height: transportButtonSize }]}
          >
            <Text style={[styles.smallControlIcon, { fontSize: isCompactLayout ? 20 : 24 }]}>10↻</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleNext}
            style={[styles.smallControl, { width: transportButtonSize, height: transportButtonSize }]}
          >
            <Text style={[styles.smallControlIcon, { fontSize: transportIconFontSize }]}>▶|</Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.utilityRow,
            {
              marginTop: isTightHeight ? 10 : isCompactLayout ? 16 : 24,
              paddingHorizontal: isCompactLayout ? 10 : 26,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => void handleToggleFavorite()}
            style={[styles.utilityButton, { width: utilityButtonSize, height: utilityButtonSize, borderRadius: utilityButtonSize / 2 }]}
          >
            <Text
              style={[
                styles.utilityIcon,
                { fontSize: utilityIconSize },
                isFavorite && styles.utilityIconActive,
              ]}
            >
              {isFavorite ? '♥' : '♡'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleShuffle}
            style={[styles.utilityButton, { width: utilityButtonSize, height: utilityButtonSize, borderRadius: utilityButtonSize / 2 }]}
          >
            <Text
              style={[
                styles.utilityIcon,
                { fontSize: utilityIconSize },
                shuffleMode && styles.utilityIconActive,
              ]}
            >
              ⇄
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleRepeat}
            style={[styles.utilityButton, { width: utilityButtonSize, height: utilityButtonSize, borderRadius: utilityButtonSize / 2 }]}
          >
            <Text
              style={[
                styles.utilityIcon,
                { fontSize: utilityIconSize },
                repeatMode !== 'off' && styles.utilityIconActive,
              ]}
            >
              {repeatMode === 'one' ? '1↻' : '↻'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleDownload}
            style={[styles.utilityButton, { width: utilityButtonSize, height: utilityButtonSize, borderRadius: utilityButtonSize / 2 }]}
            disabled={isDownloading}
          >
            {isDownloading ? (
              <ActivityIndicator size="small" color="#FF8A1F" />
            ) : (
              <Text
                style={[
                  styles.utilityIcon,
                  { fontSize: utilityIconSize },
                  isDownloaded && styles.utilityIconSuccess,
                ]}
              >
                {isDownloaded ? '✓' : '⤓'}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Queue' as never)}
            style={[styles.utilityButton, { width: utilityButtonSize, height: utilityButtonSize, borderRadius: utilityButtonSize / 2 }]}
          >
            <Text style={[styles.utilityIcon, { fontSize: utilityIconSize }]}>☰</Text>
          </TouchableOpacity>
        </View>
        {statusMessage ? <Text style={styles.statusMessage}>{statusMessage}</Text> : null}
      </View>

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
  playerContent: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 6,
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
    fontWeight: '800',
    textAlign: 'center',
  },
  artistName: {
    color: '#4D4D4D',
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
    borderRadius: 999,
    backgroundColor: '#DEDEDE',
    overflow: 'visible',
    justifyContent: 'center',
  },
  seekBarProgress: {
    borderRadius: 999,
    backgroundColor: '#FF8A1F',
  },
  seekBarThumb: {
    position: 'absolute',
    backgroundColor: '#FF8A1F',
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
  timeTextCompact: {
    fontSize: 14,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  smallControl: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallControlIcon: {
    color: '#232323',
    fontWeight: '800',
  },
  playButton: {
    backgroundColor: '#FF8A1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonText: {
    color: '#FFFFFF',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityIcon: {
    color: '#232323',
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
