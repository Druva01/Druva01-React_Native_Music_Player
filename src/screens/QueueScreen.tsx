import React, { useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { usePlayerStore } from '../store/playerStore';
import { useQueueStore } from '../store/queueStore';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';
import { RootStackParamList } from '../navigation/RootNavigator';

type NavProp = StackNavigationProp<RootStackParamList, 'Queue'>;

const getImageUrl = (
  images?: { quality: string; url?: string; link?: string }[]
) =>
  images?.find((img) => img.quality === '150x150')?.url ??
  images?.find((img) => img.quality === '150x150')?.link ??
  images?.[0]?.url ??
  images?.[0]?.link;

const QueueScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const setIsPlayerScreenOpen = usePlayerStore(
    (state) => state.setIsPlayerScreenOpen
  );
  const queue = useQueueStore((state) => state.queue);
  const removeFromQueue = useQueueStore((state) => state.removeFromQueue);
  const reorderQueue = useQueueStore((state) => state.reorderQueue);
  const currentIndex = useQueueStore((state) => state.currentIndex);
  const playTrackAtIndex = useQueueStore((state) => state.playTrackAtIndex);

  useEffect(() => {
    setIsPlayerScreenOpen(true);
    return () => setIsPlayerScreenOpen(false);
  }, [setIsPlayerScreenOpen]);

  const handlePlaySong = async (index: number) => {
    await playTrackAtIndex(index);
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}>
          <Text style={styles.backButton}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Queue</Text>
        <View style={{ width: 32 }} />
      </View>

      <FlatList
        data={queue}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        contentContainerStyle={styles.listContent}
        renderItem={({ item, index }) => {
          const imageUrl = getImageUrl(item.image);
          return (
            <View style={[styles.songRow, index === currentIndex && styles.activeSong]}>
              <TouchableOpacity
                style={styles.songInfoWrap}
                onPress={() => handlePlaySong(index)}
                activeOpacity={0.85}
              >
                {imageUrl ? (
                  <Image source={{ uri: imageUrl }} style={styles.songArtwork} />
                ) : (
                  <View style={styles.songArtwork} />
                )}
                <View style={styles.songInfo}>
                  <Text style={styles.songName} numberOfLines={1}>
                    {sanitizeSongTitle(item.name)}
                  </Text>
                  <Text style={styles.artistName} numberOfLines={1}>
                    {item.artists?.primary?.map((artist) => artist.name).join(', ')}
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={styles.actionGroup}>
                <TouchableOpacity
                  style={styles.actionButton}
                  disabled={index === 0}
                  onPress={() => reorderQueue(index, index - 1)}
                >
                  <Text style={[styles.actionText, index === 0 && styles.disabledText]}>
                    ↑
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionButton}
                  disabled={index === queue.length - 1}
                  onPress={() => reorderQueue(index, index + 1)}
                >
                  <Text
                    style={[
                      styles.actionText,
                      index === queue.length - 1 && styles.disabledText,
                    ]}
                  >
                    ↓
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionButton, styles.removeButton]}
                  onPress={() => removeFromQueue(index)}
                >
                  <Text style={styles.removeText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Your queue is empty</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 16,
  },
  backButton: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '700',
  },
  headerTitle: {
    color: '#232323',
    fontSize: 22,
    fontWeight: '800',
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 120,
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8F1',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 20,
    marginBottom: 10,
    gap: 10,
  },
  activeSong: {
    backgroundColor: '#FFE8D2',
    borderWidth: 1,
    borderColor: 'rgba(255,138,31,0.35)',
  },
  songInfoWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  songArtwork: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#F0E7DD',
    marginRight: 12,
  },
  songInfo: {
    flex: 1,
  },
  songName: {
    color: '#232323',
    fontSize: 15,
    fontWeight: '800',
  },
  artistName: {
    color: '#7B7B7B',
    fontSize: 13,
    marginTop: 4,
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F2E8DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeButton: {
    backgroundColor: '#FFE1E1',
  },
  actionText: {
    color: '#FF8A1F',
    fontSize: 15,
    fontWeight: '800',
  },
  disabledText: {
    color: '#C8C2BC',
  },
  removeText: {
    color: '#D25555',
    fontSize: 13,
    fontWeight: '800',
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: 80,
    backgroundColor: '#FFF8F1',
    marginHorizontal: 14,
    paddingVertical: 28,
    borderRadius: 20,
  },
  emptyText: {
    color: '#6F6F76',
    fontSize: 15,
    fontWeight: '600',
  },
});

export default QueueScreen;
