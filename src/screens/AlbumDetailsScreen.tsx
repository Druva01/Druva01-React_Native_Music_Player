import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { getAlbumById, isNetworkFailure } from '../api';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useQueueStore } from '../store/queueStore';
import { AlbumSearchItem, Song } from '../types';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type AlbumDetailsRouteProp = RouteProp<RootStackParamList, 'AlbumDetails'>;
type AlbumDetailsNavigationProp = StackNavigationProp<
  RootStackParamList,
  'AlbumDetails'
>;

const getImageUrl = (
  images?: { quality: string; link?: string; url?: string }[]
) =>
  images?.find((img) => img.quality === '500x500')?.url ??
  images?.find((img) => img.quality === '500x500')?.link ??
  images?.find((img) => img.quality === '150x150')?.url ??
  images?.find((img) => img.quality === '150x150')?.link ??
  images?.[0]?.url ??
  images?.[0]?.link;

const artistTextForSong = (song: Song, fallback: string) => {
  const artists = song.artists?.primary?.map((artist) => artist.name).join(', ');
  return artists || fallback || 'Unknown Artist';
};

const AlbumDetailsScreen: React.FC = () => {
  const navigation = useNavigation<AlbumDetailsNavigationProp>();
  const route = useRoute<AlbumDetailsRouteProp>();
  const { album } = route.params;

  const [loading, setLoading] = useState(true);
  const [startingPlayback, setStartingPlayback] = useState(false);
  const [albumSongs, setAlbumSongs] = useState<Song[]>([]);
  const [albumName, setAlbumName] = useState(album.name);
  const [albumYear, setAlbumYear] = useState(album.year ?? '');
  const [albumArtists, setAlbumArtists] = useState(album.primaryArtists ?? '');
  const [albumImages, setAlbumImages] = useState(album.image);

  const replaceQueueAndPlay = useQueueStore((state) => state.replaceQueueAndPlay);

  useEffect(() => {
    let mounted = true;

    const loadAlbum = async () => {
      try {
        setLoading(true);
        const response = await getAlbumById(album.id);
        const albumData = response.data;

        if (!mounted) {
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
        if (isNetworkFailure(error)) {
          navigation.replace('Offline');
        } else {
          console.warn('Album load error:', error);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadAlbum();

    return () => {
      mounted = false;
    };
  }, [album.id, album.image, album.name, album.primaryArtists, album.year, navigation]);

  const handlePlayAlbum = async (startIndex: number = 0) => {
    if (!albumSongs.length) {
      return;
    }

    try {
      setStartingPlayback(true);
      await replaceQueueAndPlay(albumSongs, startIndex);
      navigation.navigate('Player');
    } catch (error) {
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Album playback error:', error);
      }
    } finally {
      setStartingPlayback(false);
    }
  };

  const coverImage = useMemo(() => getImageUrl(albumImages), [albumImages]);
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
        keyExtractor={(item, index) => `${item.id}-${index}`}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <View style={styles.headerRow}>
              <TouchableOpacity onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}>
                <Text style={styles.backButton}>←</Text>
              </TouchableOpacity>
              <View style={styles.headerActions}>
                <Text style={styles.headerActionIcon}>⌕</Text>
                <Text style={styles.headerActionIcon}>⋯</Text>
              </View>
            </View>

            <View style={styles.heroWrap}>
              {coverImage ? (
                <Image source={{ uri: coverImage }} style={styles.albumImage} />
              ) : (
                <View style={styles.albumImage} />
              )}
            </View>

            <Text style={styles.albumTitle}>{sanitizeSongTitle(albumName)}</Text>
            <Text style={styles.albumMeta}>{albumMeta}</Text>

            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.shuffleButton} activeOpacity={0.9}>
                <Text style={styles.shuffleButtonText}>⇄  Shuffle</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.playButton}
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
            {getImageUrl(item.image) ? (
              <Image source={{ uri: getImageUrl(item.image) }} style={styles.songArtwork} />
            ) : (
              <View style={styles.songArtwork} />
            )}
            <View style={styles.songInfo}>
              <Text style={styles.songName} numberOfLines={1}>
                {sanitizeSongTitle(item.name)}
              </Text>
              <Text style={styles.songArtist} numberOfLines={1}>
                {artistTextForSong(item, albumArtists)}
              </Text>
            </View>
            <TouchableOpacity style={styles.songPlayButton} onPress={() => handlePlayAlbum(index)}>
              <Text style={styles.songPlayIcon}>▶</Text>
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
  heroWrap: {
    alignSelf: 'center',
    width: 240,
    height: 240,
    marginTop: 4,
    marginBottom: 18,
  },
  albumImage: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    backgroundColor: '#EDE7E1',
  },
  albumTitle: {
    color: '#232323',
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 20,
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
