import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePlaylistsStore } from '../store/playlistsStore';
import { useQueueStore } from '../store/queueStore';
import { usePlayerStore } from '../store/playerStore';
import { Song } from '../types';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type Route = RouteProp<RootStackParamList, 'PlaylistDetails'>;
type Nav = StackNavigationProp<RootStackParamList, 'PlaylistDetails'>;

const getImageUrl = (song: Song) =>
  song.image?.find((img) => img.quality === '150x150')?.url ??
  song.image?.find((img) => img.quality === '150x150')?.link ??
  song.image?.[0]?.url ??
  song.image?.[0]?.link;

const getArtistsText = (song: Song) =>
  song.artists?.primary?.map((artist) => artist.name).filter(Boolean).join(', ') ||
  'Unknown Artist';

const PlaylistDetailsScreen: React.FC = () => {
  const route = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const [statusText, setStatusText] = useState('');

  const playlistId = route.params.playlistId;

  const playlists = usePlaylistsStore((s) => s.playlists);
  const removeSongFromPlaylist = usePlaylistsStore((s) => s.removeSongFromPlaylist);

  const replaceQueueAndPlay = useQueueStore((s) => s.replaceQueueAndPlay);
  const setCurrentSong = usePlayerStore((s) => s.setCurrentSong);

  const playlist = useMemo(
    () => playlists.find((p) => p.id === playlistId),
    [playlistId, playlists]
  );

  const handlePlay = async (song: Song, index: number) => {
    if (!playlist?.songs.length) {
      return;
    }
    await replaceQueueAndPlay(playlist.songs, index);
    setCurrentSong(song);
    navigation.navigate('Player');
  };

  if (!playlist) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}>
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Playlist</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Playlist not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{playlist.name}</Text>
        <TouchableOpacity
          style={styles.playAllButton}
          onPress={() => void handlePlay(playlist.songs[0], 0)}
          disabled={!playlist.songs.length}
        >
          <Text style={styles.playAllText}>Play</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.metaText}>{playlist.songs.length} songs</Text>
      {statusText ? <Text style={styles.statusText}>{statusText}</Text> : null}

      <FlatList
        data={playlist.songs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item, index }) => {
          const imageUrl = getImageUrl(item);
          return (
            <View style={styles.songRow}>
              <TouchableOpacity
                style={styles.songMain}
                onPress={() => void handlePlay(item, index)}
                activeOpacity={0.86}
              >
                {imageUrl ? (
                  <Image source={{ uri: imageUrl }} style={styles.songArt} />
                ) : (
                  <View style={styles.songArt} />
                )}
                <View style={styles.songInfo}>
                  <Text style={styles.songName} numberOfLines={1}>
                    {sanitizeSongTitle(item.name)}
                  </Text>
                  <Text style={styles.songMeta} numberOfLines={1}>
                    {getArtistsText(item)}
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.removeButton}
                onPress={async () => {
                  await removeSongFromPlaylist(playlist.id, item.id);
                  setStatusText('Song removed from playlist.');
                }}
              >
                <Text style={styles.removeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>No songs in this playlist</Text>
            <Text style={styles.emptySub}>Use Add to Playlist from player or songs list.</Text>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 10,
  },
  backIcon: {
    color: '#232323',
    fontSize: 30,
    fontWeight: '700',
  },
  headerTitle: {
    flex: 1,
    color: '#232323',
    fontSize: 22,
    fontWeight: '800',
    marginHorizontal: 10,
  },
  headerSpacer: {
    width: 30,
  },
  playAllButton: {
    backgroundColor: '#FF8A1F',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  playAllText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  metaText: {
    color: '#6F6F6F',
    fontSize: 14,
    paddingHorizontal: 18,
    marginBottom: 4,
  },
  statusText: {
    color: '#6F6F6F',
    fontSize: 13,
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 120,
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  songMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8F1',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  songArt: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#ECE2D7',
    marginRight: 10,
  },
  songInfo: {
    flex: 1,
    minWidth: 0,
  },
  songName: {
    color: '#232323',
    fontSize: 16,
    fontWeight: '800',
  },
  songMeta: {
    color: '#797979',
    fontSize: 12,
    marginTop: 4,
  },
  removeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F2E8DF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  removeButtonText: {
    color: '#AA4332',
    fontSize: 16,
    fontWeight: '800',
  },
  emptyWrap: {
    marginTop: 24,
    backgroundColor: '#FFF8F1',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#232323',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySub: {
    color: '#7B7B7B',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
});

export default PlaylistDetailsScreen;
