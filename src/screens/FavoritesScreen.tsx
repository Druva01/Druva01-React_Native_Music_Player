import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, Image } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { RootTabScreenNavigationProp } from '../navigation/RootNavigator';
import { useFavoritesStore } from '../store/favoritesStore';
import { useQueueStore } from '../store/queueStore';
import { usePlayerStore } from '../store/playerStore';
import { Song } from '../types';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type NavigationProp = RootTabScreenNavigationProp<'Favorites'>;

const FavoritesScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const favoriteSongs = useFavoritesStore((state) => state.songs);
  const removeFavorite = useFavoritesStore((state) => state.removeFavorite);
  const replaceQueueAndPlay = useQueueStore((state) => state.replaceQueueAndPlay);
  const setCurrentSong = usePlayerStore((state) => state.setCurrentSong);

  const getImageUrl = (song: Song) =>
    song.image?.find((img) => img.quality === '500x500')?.url ??
    song.image?.find((img) => img.quality === '500x500')?.link ??
    song.image?.find((img) => img.quality === '150x150')?.url ??
    song.image?.find((img) => img.quality === '150x150')?.link ??
    song.image?.[0]?.url ??
    song.image?.[0]?.link;

  const getArtists = (song: Song) =>
    song.artists?.primary?.map((artist) => artist.name).filter(Boolean).join(', ') ||
    'Unknown Artist';

  const handlePlayFavorite = async (song: Song) => {
    const startIndex = favoriteSongs.findIndex((item) => item.id === song.id);
    if (startIndex < 0) {
      return;
    }
    await replaceQueueAndPlay(favoriteSongs, startIndex);
    setCurrentSong(song);
    navigation.navigate('Player');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>Favorites</Text>
      </View>

      <FlatList
        data={favoriteSongs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const imageUrl = getImageUrl(item);
          return (
            <TouchableOpacity
              style={styles.songRow}
              onPress={() => void handlePlayFavorite(item)}
              activeOpacity={0.88}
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
                  {getArtists(item)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.removeButton}
                onPress={() => void removeFavorite(item.id)}
                activeOpacity={0.85}
              >
                <Text style={styles.removeIcon}>♥</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No favorites yet</Text>
            <Text style={styles.emptyText}>Tap the heart icon in Player to add songs here.</Text>
            <TouchableOpacity
              style={styles.ctaButton}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.ctaText}>Browse Songs</Text>
            </TouchableOpacity>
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
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
  },
  header: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '800',
  },
  listContent: {
    paddingBottom: 120,
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  songArt: {
    width: 62,
    height: 62,
    borderRadius: 16,
    backgroundColor: '#EDE7E1',
    marginRight: 12,
  },
  songInfo: {
    flex: 1,
    minWidth: 0,
  },
  songName: {
    color: '#232323',
    fontSize: 17,
    fontWeight: '800',
  },
  songMeta: {
    color: '#7C7C7C',
    fontSize: 13,
    marginTop: 4,
  },
  removeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  removeIcon: {
    color: '#FF8A1F',
    fontSize: 22,
    fontWeight: '800',
  },
  emptyCard: {
    marginTop: 18,
    marginHorizontal: 18,
    borderRadius: 24,
    backgroundColor: '#FFF8F1',
    paddingHorizontal: 20,
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#232323',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyText: {
    color: '#7C7C7C',
    fontSize: 15,
    marginTop: 10,
    textAlign: 'center',
  },
  ctaButton: {
    marginTop: 18,
    backgroundColor: '#FF8A1F',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});

export default FavoritesScreen;
