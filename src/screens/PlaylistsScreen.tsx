import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import {
  RootTabParamList,
  RootTabScreenNavigationProp,
} from '../navigation/RootNavigator';
import { usePlaylistsStore } from '../store/playlistsStore';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';


type NavProp = RootTabScreenNavigationProp<'Playlists'>;
type Route = RouteProp<RootTabParamList, 'Playlists'>;
const PLAYLIST_ROW_HEIGHT = 74;

const PlaylistsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<Route>();
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [nameInput, setNameInput] = useState('');
  const [statusText, setStatusText] = useState('');

  const playlists = usePlaylistsStore((s) => s.playlists);
  const createPlaylist = usePlaylistsStore((s) => s.createPlaylist);
  const deletePlaylist = usePlaylistsStore((s) => s.deletePlaylist);
  const addSongToPlaylist = usePlaylistsStore((s) => s.addSongToPlaylist);

  const pendingSong = route.params?.pendingSong;

  const infoText = useMemo(() => {
    if (pendingSong) {
      return `Select a playlist to add "${sanitizeSongTitle(pendingSong.name)}"`;
    }
    return 'Create and manage your playlists';
  }, [pendingSong]);

  const handleCreate = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      return;
    }
    await createPlaylist(trimmed);
    setNameInput('');
  };

  const handleSelectPlaylist = async (playlistId: string) => {
    if (pendingSong) {
      await addSongToPlaylist(playlistId, pendingSong);
      setStatusText('Song added to playlist.');
      navigation.setParams({ pendingSong: undefined });
      return;
    }
    navigation.navigate('PlaylistDetails', { playlistId });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View
        style={[
          styles.headerRow,
          { paddingHorizontal: screenWidth < 380 ? 14 : 18, paddingTop: 8 },
        ]}
      >
        <TouchableOpacity
          style={styles.headerIconButton}
          onPress={() => navigation.navigate('Home')}
        >
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Playlists</Text>
        <View style={styles.headerSpacer} />
      </View>

      <Text
        style={[
          styles.infoText,
          { paddingHorizontal: screenWidth < 380 ? 14 : 18 },
        ]}
      >
        {infoText}
      </Text>

      <View
        style={[
          styles.createRow,
          { paddingHorizontal: screenWidth < 380 ? 14 : 18 },
        ]}
      >
        <TextInput
          value={nameInput}
          onChangeText={setNameInput}
          placeholder="New playlist"
          placeholderTextColor="#9A9A9A"
          style={styles.input}
          returnKeyType="done"
          onSubmitEditing={() => void handleCreate()}
        />
        <TouchableOpacity
          style={[
            styles.createButton,
            screenWidth < 380 && styles.createButtonCompact,
          ]}
          onPress={() => void handleCreate()}
        >
          <Text style={styles.createButtonText}>Add</Text>
        </TouchableOpacity>
      </View>

      {statusText ? <Text style={styles.statusText}>{statusText}</Text> : null}

      <FlatList
        data={playlists}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: screenWidth < 380 ? 14 : 18, paddingBottom: 112 + insets.bottom },
        ]}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={50}
        windowSize={7}
        removeClippedSubviews
        getItemLayout={(_, index) => ({
          length: PLAYLIST_ROW_HEIGHT,
          offset: PLAYLIST_ROW_HEIGHT * index,
          index,
        })}
        renderItem={({ item }) => (
          <View style={styles.rowWrap}>
            <TouchableOpacity
              style={styles.playlistRow}
              onPress={() => void handleSelectPlaylist(item.id)}
              activeOpacity={0.86}
            >
              <View style={styles.playlistBadge}>
                <Text style={styles.playlistBadgeText}>♫</Text>
              </View>
              <View style={styles.playlistInfo}>
                <Text style={styles.playlistName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.playlistMeta}>{item.songs.length} songs</Text>
              </View>
              <Text style={styles.rowArrow}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => void deletePlaylist(item.id)}
              activeOpacity={0.8}
            >
              <Text style={styles.deleteButtonText}>🗑</Text>
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>No playlists yet</Text>
            <Text style={styles.emptyText}>Create your first playlist above.</Text>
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
    paddingBottom: 12,
  },
  headerIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    color: '#232323',
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 24,
  },
  headerTitle: {
    color: '#232323',
    fontSize: 24,
    fontWeight: '800',
  },
  headerSpacer: {
    width: 34,
  },
  infoText: {
    color: '#707070',
    fontSize: 14,
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#FFF8F1',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#232323',
    borderWidth: 1,
    borderColor: '#EFE4D8',
  },
  createButton: {
    marginLeft: 10,
    backgroundColor: '#FF8A1F',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createButtonCompact: {
    minWidth: 62,
    paddingHorizontal: 12,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  statusText: {
    color: '#6D6D6D',
    fontSize: 13,
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  listContent: {
    paddingBottom: 120,
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  playlistRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8F1',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  playlistBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFE8D2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  playlistBadgeText: {
    color: '#FF8A1F',
    fontSize: 24,
    fontWeight: '800',
  },
  playlistInfo: {
    flex: 1,
    minWidth: 0,
  },
  playlistName: {
    color: '#232323',
    fontSize: 17,
    fontWeight: '800',
  },
  playlistMeta: {
    color: '#7B7B7B',
    fontSize: 13,
    marginTop: 4,
  },
  rowArrow: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '600',
    marginLeft: 6,
  },
  deleteButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F2E8DF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  deleteButtonText: {
    fontSize: 18,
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
    fontSize: 22,
    fontWeight: '800',
  },
  emptyText: {
    color: '#7B7B7B',
    fontSize: 14,
    marginTop: 8,
  },
});

export default PlaylistsScreen;
