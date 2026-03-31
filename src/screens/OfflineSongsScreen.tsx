import React, { useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useOfflineLibraryStore } from '../store/offlineLibraryStore';
import { useQueueStore } from '../store/queueStore';
import NetInfo from '@react-native-community/netinfo';
import { songFromOfflineEntry } from '../utils/offlineSong';
import { isDeviceOffline } from '../utils/networkStatus';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';
import type { OfflineLibraryEntry } from '../types';

type NavProp = StackNavigationProp<RootStackParamList, 'Offline'>;

const OfflineSongsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const entries = useOfflineLibraryStore((s) => s.entries);
  const hydrated = useOfflineLibraryStore((s) => s.hydrated);
  const hydrate = useOfflineLibraryStore((s) => s.hydrate);
  const removeEntry = useOfflineLibraryStore((s) => s.removeEntry);

  const queue = useQueueStore((s) => s.queue);
  const upsertQueueSongAndPlay = useQueueStore((s) => s.upsertQueueSongAndPlay);
  const removeFromQueue = useQueueStore((s) => s.removeFromQueue);

  useFocusEffect(
    useCallback(() => {
      hydrate();
    }, [hydrate])
  );

  const prevOfflineRef = useRef<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      NetInfo.fetch().then((state) => {
        if (cancelled) {
          return;
        }
        prevOfflineRef.current = isDeviceOffline(state);
      });

      const unsub = NetInfo.addEventListener((state) => {
        if (cancelled) {
          return;
        }
        const offline = isDeviceOffline(state);
        const prev = prevOfflineRef.current;
        prevOfflineRef.current = offline;
        if (prev === true && offline === false) {
          navigation.navigate('MainTabs', { screen: 'Home' });
        }
      });

      return () => {
        cancelled = true;
        unsub();
      };
    }, [navigation])
  );

  const handlePlay = async (entry: OfflineLibraryEntry) => {
    const song = songFromOfflineEntry(entry);
    await upsertQueueSongAndPlay(song);
    navigation.navigate('Player');
  };

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#6C63FF" />
        </View>
      </SafeAreaView>
    );
  }

  const handleDelete = async (entry: OfflineLibraryEntry) => {
    const idx = queue.findIndex((q) => q.id === entry.id);
    if (idx >= 0) {
      await removeFromQueue(idx);
    }
    await removeEntry(entry.id);
  };

  const renderItem = ({ item }: { item: OfflineLibraryEntry }) => (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.rowMain}
        onPress={() => handlePlay(item)}
        activeOpacity={0.85}
      >
        {item.artworkUrl ? (
          <Image source={{ uri: item.artworkUrl }} style={styles.art} />
        ) : (
          <View style={styles.art} />
        )}
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1}>
            {sanitizeSongTitle(item.name)}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {item.artist || 'Offline'}
          </Text>
        </View>
        <View style={styles.playBtn}>
          <Text style={styles.playIcon}>▶</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.deleteBtn}
        onPress={() => void handleDelete(item)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={styles.deleteText}>✕</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
        >
          <Text style={styles.back}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Offline downloads</Text>
        <View style={styles.headerSpacer} />
      </View>

      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No offline songs yet</Text>
            <Text style={styles.emptySub}>
              Download tracks from the player screen. They will appear here.
            </Text>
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
    paddingVertical: 12,
  },
  back: {
    color: '#232323',
    fontSize: 26,
    fontWeight: '800',
  },
  headerTitle: {
    color: '#232323',
    fontSize: 20,
    fontWeight: '800',
  },
  headerSpacer: {
    width: 32,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 120,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8F1',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 20,
    marginBottom: 10,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  art: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#F0E7DD',
  },
  textCol: {
    flex: 1,
    marginLeft: 12,
    minWidth: 0,
  },
  title: {
    color: '#232323',
    fontSize: 15,
    fontWeight: '800',
  },
  sub: {
    color: '#7B7B7B',
    fontSize: 13,
    marginTop: 4,
  },
  playBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FF8A1F',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  playIcon: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 2,
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFE1E1',
  },
  deleteText: {
    color: '#D25555',
    fontSize: 16,
    fontWeight: '800',
  },
  empty: {
    paddingHorizontal: 24,
    paddingTop: 80,
    alignItems: 'center',
    backgroundColor: '#FFF8F1',
    borderRadius: 22,
    marginHorizontal: 14,
    paddingBottom: 28,
  },
  emptyTitle: {
    color: '#232323',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 8,
  },
  emptySub: {
    color: '#6F6F76',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default OfflineSongsScreen;
