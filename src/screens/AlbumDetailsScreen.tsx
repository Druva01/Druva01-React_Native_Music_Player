import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { getAlbumByIdCached, isNetworkFailure } from '../api';
import AppImage from '../components/AppImage';
import StatusBanner from '../components/StatusBanner';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useQueueStore } from '../store/queueStore';
import { AlbumSearchItem, Song } from '../types';
import { getUserFacingErrorMessage } from '../utils/errors';
import { getArtistsText, getBestImageUrl } from '../utils/media';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type AlbumDetailsRouteProp = RouteProp<RootStackParamList, 'AlbumDetails'>;
type AlbumDetailsNavigationProp = StackNavigationProp<
  RootStackParamList,
  'AlbumDetails'
>;

const artistTextForSong = (song: Song, fallback: string) => {
  return getArtistsText(song.artists?.primary, fallback);
};

const AlbumDetailsScreen: React.FC = () => {
  const navigation = useNavigation<AlbumDetailsNavigationProp>();
  const route = useRoute<AlbumDetailsRouteProp>();
  const { album } = route.params;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isCompact = width < 380;
  const heroSize = Math.min(width - (isCompact ? 44 : 72), 240);

  const [loading, setLoading] = useState(true);
  const [startingPlayback, setStartingPlayback] = useState(false);
  const [albumSongs, setAlbumSongs] = useState<Song[]>([]);
  const [albumName, setAlbumName] = useState(album.name);
  const [albumYear, setAlbumYear] = useState(album.year ?? '');
  const [albumArtists, setAlbumArtists] = useState(album.primaryArtists ?? '');
  const [albumImages, setAlbumImages] = useState(album.image);
  const [startingSongId, setStartingSongId] = useState<string | null>(null);
  const [screenMessage, setScreenMessage] = useState('');
  const albumLoadRequestIdRef = useRef(0);
  const albumLoadAbortRef = useRef<AbortController | null>(null);

  const queue = useQueueStore((state) => state.queue);
  const currentIndex = useQueueStore((state) => state.currentIndex);
  const addManyToQueue = useQueueStore((state) => state.addManyToQueue);
  const replaceQueueAndPlay = useQueueStore((state) => state.replaceQueueAndPlay);
  const playTrackAtIndex = useQueueStore((state) => state.playTrackAtIndex);

  useEffect(() => {
    let mounted = true;
    const requestId = ++albumLoadRequestIdRef.current;
    albumLoadAbortRef.current?.abort();
    const controller = new AbortController();
    albumLoadAbortRef.current = controller;

    const loadAlbum = async () => {
      try {
        setLoading(true);
        setScreenMessage('');
        const response = await getAlbumByIdCached(album.id, { signal: controller.signal });
        const albumData = response.data;

        if (!mounted || requestId !== albumLoadRequestIdRef.current) {
          return;
        }

        setAlbumName(albumData?.name || album.name);
        setAlbumYear(String(albumData?.year ?? album.year ?? ''));
        setAlbumImages(albumData?.image ?? album.image);

        const primaryArtists =
          albumData?.artists?.primary?.map((artist) => artist.name).join(', ') ||
          album.primaryArtists ||
          '';
        setAlbumArtists(primaryArtists);

        const songs = (albumData?.songs ?? []).filter(
          (song) => song?.id && song.downloadUrl?.length
        );
        setAlbumSongs(songs);
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          return;
        }
        if (isNetworkFailure(error)) {
          navigation.replace('Offline');
        } else {
          console.warn('Album load error:', error);
          setScreenMessage(
            getUserFacingErrorMessage(
              error,
              'Album details could not be loaded right now. Please try again.'
            )
          );
        }
      } finally {
        if (
          mounted &&
          requestId === albumLoadRequestIdRef.current &&
          albumLoadAbortRef.current === controller
        ) {
          setLoading(false);
          albumLoadAbortRef.current = null;
        }
      }
    };

    loadAlbum();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [album.id, album.image, album.name, album.primaryArtists, album.year, navigation]);

  const handlePlayAlbum = async (startIndex: number = 0) => {
    if (!albumSongs.length) {
      return;
    }

    const selectedSong = albumSongs[startIndex];
    if (!selectedSong) {
      return;
    }

    try {
      albumLoadRequestIdRef.current += 1;
      setScreenMessage('');
      setStartingSongId(selectedSong.id);
      setStartingPlayback(true);
      const queueMatchesAlbum =
        queue.length === albumSongs.length &&
        queue.every((song, index) => song.id === albumSongs[index]?.id);

      if (queueMatchesAlbum) {
        const nextIndex = Math.max(0, Math.min(startIndex, albumSongs.length - 1));
        if (nextIndex !== currentIndex) {
          await playTrackAtIndex(nextIndex);
        }
        navigation.navigate('Player');
        return;
      }

      const trailingQueue = [
        ...albumSongs.slice(startIndex + 1),
        ...albumSongs.slice(0, startIndex),
      ];

      await replaceQueueAndPlay([selectedSong], 0);
      navigation.navigate('Player');
      void addManyToQueue(trailingQueue);
    } catch (error) {
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Album playback error:', error);
        setScreenMessage(
          getUserFacingErrorMessage(
            error,
            'Playback could not start right now. Please try again.'
          )
        );
      }
    } finally {
      setStartingPlayback(false);
      setStartingSongId((current) => (current === selectedSong.id ? null : current));
    }
  };

  const coverImage = useMemo(() => getBestImageUrl(albumImages), [albumImages]);
  const albumMeta = [
    albumArtists || 'Album',
    albumSongs.length ? `${albumSongs.length} Songs` : '',
    albumYear ? String(albumYear) : '',
  ]
    .filter(Boolean)
    .join('  |  ');

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color="#FF8A1F" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={albumSongs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: 112 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
        ListHeaderComponent={
          <View>
            <View style={styles.headerRow}>
              <TouchableOpacity
                style={styles.headerIconButton}
                onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
              >
                <Text style={[styles.backButton, isCompact && styles.backButtonCompact]}>←</Text>
              </TouchableOpacity>
              <View style={styles.headerActions}>
                <Text style={[styles.headerActionIcon, isCompact && styles.headerActionIconCompact]}>⌕</Text>
                <Text style={[styles.headerActionIcon, isCompact && styles.headerActionIconCompact]}>⋯</Text>
              </View>
            </View>

            <View style={[styles.heroWrap, { width: heroSize, height: heroSize }]}>
              <AppImage uri={coverImage} style={[styles.albumImage, isCompact && styles.albumImageCompact]} />
            </View>

            <Text style={[styles.albumTitle, isCompact && styles.albumTitleCompact]}>
              {sanitizeSongTitle(albumName)}
            </Text>
            <Text style={styles.albumMeta}>{albumMeta}</Text>
            <StatusBanner message={screenMessage} onDismiss={() => setScreenMessage('')} />

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.shuffleButton, isCompact && styles.actionButtonCompact]}
                activeOpacity={0.9}
              >
                <Text style={styles.shuffleButtonText}>⇄  Shuffle</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.playButton, isCompact && styles.actionButtonCompact]}
                onPress={() => handlePlayAlbum(0)}
                activeOpacity={0.9}
              >
                {startingPlayback ? (
                  <ActivityIndicator size="small" color="#FF8A1F" />
                ) : (
                  <Text style={styles.playButtonText}>▶  Play</Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.divider} />

            <View style={styles.songHeaderRow}>
              <Text style={styles.songHeaderTitle}>Songs</Text>
              <Text style={styles.songHeaderAction}>See All</Text>
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <TouchableOpacity
            style={styles.songRow}
            activeOpacity={0.85}
            onPress={() => handlePlayAlbum(index)}
          >
            <AppImage images={item.image} style={[styles.songArtwork, isCompact && styles.songArtworkCompact]} />
            <View style={styles.songInfo}>
              <Text style={styles.songName} numberOfLines={1}>
                {sanitizeSongTitle(item.name)}
              </Text>
              <Text style={styles.songArtist} numberOfLines={1}>
                {startingSongId === item.id
                  ? 'Starting playback...'
                  : artistTextForSong(item, albumArtists)}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.songPlayButton, isCompact && styles.songPlayButtonCompact]}
              onPress={() => handlePlayAlbum(index)}
            >
              <Text style={styles.songPlayIcon}>
                {startingSongId === item.id ? '...' : '▶'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.songMoreIcon}>⋮</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>No songs available for this album.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F5F2',
  },
  contentContainer: {
    paddingBottom: 120,
  },
  loaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
  },
  backButton: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '700',
  },
  backButtonCompact: {
    fontSize: 24,
  },
  headerIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerActionIcon: {
    color: '#232323',
    fontSize: 22,
    marginLeft: 14,
    fontWeight: '700',
  },
  headerActionIconCompact: {
    fontSize: 20,
    marginLeft: 10,
  },
  heroWrap: {
    alignSelf: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  albumImage: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    backgroundColor: '#EDE7E1',
  },
  albumImageCompact: {
    borderRadius: 24,
  },
  albumTitle: {
    color: '#232323',
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  albumTitleCompact: {
    fontSize: 26,
    paddingHorizontal: 16,
  },
  albumMeta: {
    color: '#6F6F76',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginTop: 20,
    gap: 14,
  },
  shuffleButton: {
    flex: 1,
    backgroundColor: '#FF8A1F',
    paddingVertical: 16,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonCompact: {
    paddingVertical: 14,
    borderRadius: 20,
  },
  shuffleButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  playButton: {
    flex: 1,
    backgroundColor: '#F0E7DD',
    paddingVertical: 16,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonText: {
    color: '#FF8A1F',
    fontSize: 16,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.08)',
    marginHorizontal: 18,
    marginTop: 20,
  },
  songHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    marginTop: 18,
    marginBottom: 6,
  },
  songHeaderTitle: {
    color: '#232323',
    fontSize: 20,
    fontWeight: '800',
  },
  songHeaderAction: {
    color: '#FF8A1F',
    fontSize: 14,
    fontWeight: '700',
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  songArtwork: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: '#EDE7E1',
    marginRight: 14,
  },
  songArtworkCompact: {
    width: 56,
    height: 56,
    borderRadius: 16,
    marginRight: 10,
  },
  songInfo: {
    flex: 1,
  },
  songName: {
    color: '#232323',
    fontSize: 15,
    fontWeight: '800',
  },
  songArtist: {
    color: '#7C7C7C',
    fontSize: 13,
    marginTop: 6,
  },
  songPlayButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FF9A2F',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  songPlayButtonCompact: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginLeft: 8,
  },
  songPlayIcon: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginLeft: 2,
  },
  songMoreIcon: {
    color: '#232323',
    fontSize: 22,
    marginLeft: 10,
  },
  emptyWrap: {
    alignItems: 'center',
    marginTop: 40,
  },
  emptyText: {
    color: '#7C7C7C',
    fontSize: 14,
  },
});

export default AlbumDetailsScreen;
