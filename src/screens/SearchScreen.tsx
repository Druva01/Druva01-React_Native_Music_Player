import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import SongCard from '../components/SongCard';
import { MUSIC_LANGUAGES } from '../constants/languages';
import { RootTabScreenNavigationProp } from '../navigation/RootNavigator';
import { useLanguagePreferencesStore } from '../store/languagePreferencesStore';
import { useOfflineLibraryStore } from '../store/offlineLibraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useQueueStore } from '../store/queueStore';
import { AlbumSearchItem, SearchSong, Song } from '../types';
import { getSongByIdCached, isNetworkFailure, searchArtists, searchSongs } from '../api';

type NavigationProp = RootTabScreenNavigationProp<'Search'>;

const RECENT_SEARCHES_KEY = 'lokal_music_recent_searches_v1';

const SearchScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState<SearchSong[]>([]);
  const [searchSections, setSearchSections] = useState<
    Array<{ title: string; languageId: string; data: SearchSong[] }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchTab, setSearchTab] = useState<'Songs' | 'Artists' | 'Albums' | 'Folders'>('Songs');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [artistImageByName, setArtistImageByName] = useState<Record<string, string>>({});

  const preferredLanguageIds = useLanguagePreferencesStore(
    (state) => state.preferredLanguageIds
  );
  const offlineEntries = useOfflineLibraryStore((state) => state.entries);
  const setCurrentSong = usePlayerStore((state) => state.setCurrentSong);
  const queue = useQueueStore((state) => state.queue);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const playTrackAtIndex = useQueueStore((state) => state.playTrackAtIndex);
  const replaceQueueAndPlay = useQueueStore((state) => state.replaceQueueAndPlay);

  const toSongLike = useCallback((s: SearchSong): Song => ({
    id: s.id,
    name: s.name,
    duration: Number(s.duration) || 0,
    language: 'unknown',
    album: {
      id: s.album?.id || `album-${s.id}`,
      name: s.album?.name || 'Unknown Album',
      year: '',
      image: s.image,
      artists: { primary: [] },
    },
    artists: {
      primary: (s.primaryArtists || '')
        .split(',')
        .map((name, index) => ({ id: `${s.id}-artist-${index}`, name: name.trim() }))
        .filter((artist) => artist.name.length > 0),
    },
    image: s.image,
    downloadUrl: s.downloadUrl || [],
  }), []);

  const hasPlayableSource = (song: Song) =>
    !!song.offlineLocalUri ||
    (Array.isArray(song.downloadUrl) &&
      song.downloadUrl.some((item) => !!item?.url || !!item?.link));

  useEffect(() => {
    let mounted = true;

    const loadRecentSearches = async () => {
      try {
        const stored = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
        if (!mounted || !stored) {
          return;
        }
        const parsed = JSON.parse(stored) as string[];
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter(Boolean).slice(0, 12));
        }
      } catch (error) {
        console.warn('Recent search load error:', error);
      }
    };

    loadRecentSearches();

    return () => {
      mounted = false;
    };
  }, []);

  const clearSearchResults = useCallback(() => {
    setSongs([]);
    setSearchSections([]);
    setTotal(0);
    setPage(1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        setQuery('');
        setSearchTab('Songs');
        clearSearchResults();
      };
    }, [clearSearchResults])
  );

  const persistRecentSearch = useCallback(
    async (term: string) => {
      const trimmed = term.trim();
      if (trimmed.length < 2) {
        return;
      }

      const next = [
        trimmed,
        ...recentSearches.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, 12);

      setRecentSearches(next);

      try {
        await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch (error) {
        console.warn('Recent search save error:', error);
      }
    },
    [recentSearches]
  );

  const clearRecentSearches = useCallback(async () => {
    setRecentSearches([]);
    try {
      await AsyncStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch (error) {
      console.warn('Recent search clear error:', error);
    }
  }, []);

  const removeRecentSearch = useCallback(
    async (term: string) => {
      const next = recentSearches.filter(
        (item) => item.toLowerCase() !== term.toLowerCase()
      );
      setRecentSearches(next);
      try {
        await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch (error) {
        console.warn('Recent search remove error:', error);
      }
    },
    [recentSearches]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const timeout = setTimeout(() => {
      void persistRecentSearch(trimmed);
    }, 700);

    return () => clearTimeout(timeout);
  }, [query, persistRecentSearch]);

  const handleSearch = async (text: string) => {
    setQuery(text);

    if (text.length < 2) {
      clearSearchResults();
      return;
    }

    setLoading(true);
    setPage(1);

    try {
      if (preferredLanguageIds.length > 1) {
        const sections = await Promise.all(
          preferredLanguageIds.map(async (langId) => {
            const label =
              MUSIC_LANGUAGES.find((l) => l.id === langId)?.label ?? langId;
            const data = await searchSongs(text, 1, [langId]);
            return {
              title: label,
              languageId: langId,
              data: data.data.results,
            };
          })
        );
        setSearchSections(sections);
        setSongs([]);
        setTotal(0);
      } else {
        const langIds = preferredLanguageIds.length ? preferredLanguageIds : undefined;
        const data = await searchSongs(text, 1, langIds);
        setSongs(data.data.results);
        setSearchSections([]);
        setTotal(data.data.total);
      }
    } catch (error) {
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Search error:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (
      preferredLanguageIds.length > 1 ||
      loading ||
      songs.length >= total ||
      query.length < 2
    ) {
      return;
    }

    const nextPage = page + 1;
    setPage(nextPage);
    setLoading(true);

    try {
      const langIds = preferredLanguageIds.length ? preferredLanguageIds : undefined;
      const data = await searchSongs(query, nextPage, langIds);
      setSongs((prev) => [...prev, ...data.data.results]);
    } catch (error) {
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Load more error:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSongPress = async (
    song: SearchSong,
    contextSongs: SearchSong[] = songs
  ) => {
    try {
      if (query.trim().length >= 2) {
        void persistRecentSearch(query);
      }
      let selectedSong = toSongLike(song);
      if (!hasPlayableSource(selectedSong)) {
        const res = await getSongByIdCached(song.id);
        const fullSong = res.data?.[0];
        if (!fullSong) {
          return;
        }
        selectedSong = fullSong;
      }

      const rawContext = contextSongs.length ? contextSongs : [song];
      const selectedRawIndex = rawContext.findIndex((s) => s.id === song.id);
      const contextStart =
        selectedRawIndex >= 0 ? Math.max(0, selectedRawIndex - 20) : 0;
      const contextEnd =
        selectedRawIndex >= 0
          ? Math.min(rawContext.length, contextStart + 100)
          : Math.min(rawContext.length, 100);
      const context = rawContext.slice(contextStart, contextEnd);
      const idsInOrder: string[] = [];
      const seenIds = new Set<string>();
      for (const s of context) {
        if (!s?.id || seenIds.has(s.id)) continue;
        seenIds.add(s.id);
        idsInOrder.push(s.id);
      }

      const byId = new Map<string, Song>();
      byId.set(selectedSong.id, selectedSong);
      context.forEach((ctxSong) => {
        if (ctxSong.id !== selectedSong.id) {
          byId.set(ctxSong.id, toSongLike(ctxSong));
        }
      });

      const queueContext = idsInOrder
        .map((id) => byId.get(id))
        .filter(Boolean) as Song[];
      const startIndex = Math.max(
        0,
        queueContext.findIndex((s) => s.id === selectedSong.id)
      );

      if (queueContext.length > 1) {
        await replaceQueueAndPlay(queueContext, startIndex);
        setCurrentSong(selectedSong);
        navigation.navigate('Player');
        return;
      }

      const existingIndex = queue.findIndex((item) => item.id === selectedSong.id);
      const playIndex = existingIndex >= 0 ? existingIndex : queue.length;

      if (existingIndex === -1) {
        await addToQueue(selectedSong);
      }

      await playTrackAtIndex(playIndex);
      setCurrentSong(selectedSong);
      navigation.navigate('Player');
    } catch (error) {
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Play error:', error);
      }
    }
  };

  const runQuickSearch = async (
    term: string,
    tab: 'Songs' | 'Artists' | 'Albums' = 'Songs'
  ) => {
    setSearchTab(tab);
    await persistRecentSearch(term);
    await handleSearch(term);
  };

  const getImageUrl = (images?: { quality: string; link?: string; url?: string }[]) =>
    images?.find((img) => img.quality === '500x500')?.link ??
    images?.find((img) => img.quality === '500x500')?.url ??
    images?.find((img) => img.quality === '150x150')?.link ??
    images?.find((img) => img.quality === '150x150')?.url ??
    images?.[0]?.link ??
    images?.[0]?.url;

  const searchSongResults = useMemo(
    () =>
      preferredLanguageIds.length > 1
        ? searchSections.flatMap((section) => section.data)
        : songs,
    [preferredLanguageIds.length, searchSections, songs]
  );

  const searchArtistResults = useMemo(() => {
    const map = new Map<string, { id: string; name: string; imageUrl?: string; subtitle: string }>();

    searchSongResults.forEach((song) => {
      const names = (song.primaryArtists || '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);

      names.forEach((name) => {
        if (!map.has(name)) {
          map.set(name, {
            id: name.toLowerCase().replace(/\s+/g, '-'),
            name,
            imageUrl: artistImageByName[name.toLowerCase()] ?? getImageUrl(song.image),
            subtitle: 'Artist',
          });
        }
      });
    });

    return Array.from(map.values());
  }, [artistImageByName, searchSongResults]);

  useEffect(() => {
    let cancelled = false;

    const names = Array.from(
      new Set(searchArtistResults.map((artist) => artist.name.trim()).filter(Boolean))
    );
    const missing = names.filter((name) => !artistImageByName[name.toLowerCase()]);
    if (!missing.length) {
      return;
    }

    const loadArtistImages = async () => {
      const updates: Record<string, string> = {};

      await Promise.all(
        missing.map(async (name) => {
          try {
            const res = await searchArtists(name, 1);
            const exact =
              res.data.results.find((artist) => artist.name?.toLowerCase() === name.toLowerCase()) ??
              res.data.results[0];
            const imageUrl = getImageUrl(exact?.image as { quality: string; link?: string; url?: string }[] | undefined);
            if (imageUrl) {
              updates[name.toLowerCase()] = imageUrl;
            }
          } catch {
            // ignore lookup failure for this artist
          }
        })
      );

      if (!cancelled && Object.keys(updates).length) {
        setArtistImageByName((prev) => ({ ...prev, ...updates }));
      }
    };

    void loadArtistImages();

    return () => {
      cancelled = true;
    };
  }, [artistImageByName, searchArtistResults]);

  const searchAlbumResults = useMemo(() => {
    const map = new Map<string, AlbumSearchItem>();

    searchSongResults.forEach((song) => {
      const albumId = song.album?.id;
      if (!albumId || map.has(albumId)) {
        return;
      }

      map.set(albumId, {
        id: albumId,
        name: song.album.name,
        year: '',
        image: song.image,
        primaryArtists: song.primaryArtists,
      });
    });

    return Array.from(map.values());
  }, [searchSongResults]);

  const renderArtistRow = (artist: {
    id: string;
    name: string;
    imageUrl?: string;
    subtitle?: string;
  }) => (
    <TouchableOpacity
      key={artist.id}
      style={styles.artistRow}
      activeOpacity={0.85}
      onPress={() => void runQuickSearch(artist.name, 'Songs')}
    >
      {artist.imageUrl ? (
        <Image source={{ uri: artist.imageUrl }} style={styles.artistAvatar} />
      ) : (
        <View style={styles.artistAvatar} />
      )}
      <View style={styles.artistInfo}>
        <Text style={styles.artistRowTitle} numberOfLines={1}>
          {artist.name}
        </Text>
        <Text style={styles.artistRowMeta} numberOfLines={1}>
          {artist.subtitle || 'Artist'}
        </Text>
      </View>
      <Text style={styles.moreIcon}>›</Text>
    </TouchableOpacity>
  );

  const renderAlbumGridCard = (album: AlbumSearchItem) => {
    const cover = getImageUrl(album.image);
    return (
      <TouchableOpacity
        key={`${album.id}-grid`}
        style={styles.albumGridCard}
        activeOpacity={0.9}
        onPress={() => navigation.navigate('AlbumDetails', { album })}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={styles.albumGridImage} />
        ) : (
          <View style={styles.albumGridImage} />
        )}
        <Text style={styles.albumGridTitle} numberOfLines={1}>
          {album.name}
        </Text>
        <Text style={styles.albumGridMeta} numberOfLines={1}>
          {album.primaryArtists || 'Album'}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topSearchRow}>
        <View style={styles.searchContainer}>
          <TouchableOpacity
            style={styles.leftSearchControl}
            onPress={() => navigation.navigate('Home')}
          >
            <Text style={styles.leftSearchControlIcon}>←</Text>
          </TouchableOpacity>
          <TextInput
            autoFocus
            style={styles.searchInput}
            placeholder="Search songs, artists..."
            placeholderTextColor="#7E7E7E"
            value={query}
            onChangeText={(text) => {
              void handleSearch(text);
            }}
            onSubmitEditing={() => void persistRecentSearch(query)}
            returnKeyType="search"
            autoCorrect={false}
          />
          <TouchableOpacity
            style={styles.rightSearchControl}
            onPress={() => {
              if (query.trim().length >= 2) {
                void handleSearch(query.trim());
                void persistRecentSearch(query.trim());
              }
            }}
          >
            <Text style={styles.rightSearchControlIcon}>⌕</Text>
          </TouchableOpacity>
        </View>
      </View>

      {!query.length ? (
        <View style={styles.historyContainer}>
          <View style={styles.recentSearchHeader}>
            <Text style={styles.recentSearchTitle}>Recent Searches</Text>
            {recentSearches.length ? (
              <TouchableOpacity onPress={() => void clearRecentSearches()}>
                <Text style={styles.recentSearchClear}>Clear All</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.historyDivider} />
          {recentSearches.length ? (
            <ScrollView contentContainerStyle={styles.initialContent}>
              {recentSearches.map((term) => (
                <View key={term} style={styles.historyRow}>
                  <TouchableOpacity
                    style={styles.historyRowLabelWrap}
                    activeOpacity={0.85}
                    onPress={() => void runQuickSearch(term, 'Songs')}
                  >
                    <Text style={styles.historyRowText} numberOfLines={1}>
                      {term}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.historyDeleteButton}
                    onPress={() => void removeRecentSearch(term)}
                  >
                    <Text style={styles.historyDeleteText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.historyEmptyWrap}>
              <Text style={styles.recentSearchEmpty}>No recent searches yet.</Text>
              <Text style={styles.recentSearchHint}>Search any song or artist to see it here.</Text>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.resultContainer}>
          {preferredLanguageIds.length > 1 ? (
            <SectionList
              sections={searchSections}
              keyExtractor={(item, index) => `${item.id}-${index}`}
              renderSectionHeader={({ section }) => (
                <View style={styles.searchSectionHeader}>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                </View>
              )}
              renderItem={({ item, section }) => (
                <SongCard
                  song={item}
                  onPress={(pressedSong) => handleSongPress(pressedSong, section.data)}
                />
              )}
              contentContainerStyle={styles.searchListContent}
              ListEmptyComponent={
                !loading ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyTitle}>No songs found</Text>
                    <Text style={styles.emptyText}>Try another song name.</Text>
                  </View>
                ) : null
              }
            />
          ) : (
            <FlatList
              data={songs}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <SongCard
                  song={item}
                  onPress={(pressedSong) => handleSongPress(pressedSong, songs)}
                />
              )}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.5}
              ListFooterComponent={
                loading ? (
                  <ActivityIndicator size="small" color="#FF8A1F" style={{ padding: 16 }} />
                ) : null
              }
              contentContainerStyle={styles.searchListContent}
              ListEmptyComponent={
                !loading ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyTitle}>No songs found</Text>
                    <Text style={styles.emptyText}>Try another song name.</Text>
                  </View>
                ) : null
              }
            />
          )}
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F5F2',
  },
  topSearchRow: {
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: 62,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1.25,
    borderColor: '#FF8A1F',
    backgroundColor: '#F4ECE4',
  },
  leftSearchControl: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  leftSearchControlIcon: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '700',
  },
  searchInput: {
    flex: 1,
    color: '#232323',
    fontSize: 34 / 2,
    fontWeight: '500',
    paddingVertical: 0,
  },
  rightSearchControl: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  rightSearchControlIcon: {
    color: '#FF8A1F',
    fontSize: 22,
    fontWeight: '700',
  },
  historyContainer: {
    flex: 1,
  },
  initialContent: {
    paddingBottom: 48,
  },
  resultContainer: {
    flex: 1,
  },
  recentSearchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 24,
    paddingRight: 18,
    marginBottom: 10,
    marginTop: 2,
  },
  recentSearchTitle: {
    color: '#232323',
    fontSize: 22,
    fontWeight: '800',
  },
  recentSearchClear: {
    color: '#FF8A1F',
    fontSize: 15,
    fontWeight: '700',
  },
  historyDivider: {
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.08)',
    marginLeft: 24,
    marginRight: 18,
    marginBottom: 8,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    paddingLeft: 24,
    paddingRight: 18,
  },
  historyRowLabelWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 10,
  },
  historyRowText: {
    color: '#727272',
    fontSize: 18,
    fontWeight: '500',
  },
  historyDeleteButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyDeleteText: {
    color: '#7B7B7B',
    fontSize: 24,
    lineHeight: 24,
    fontWeight: '400',
  },
  historyEmptyWrap: {
    paddingLeft: 24,
    paddingRight: 18,
    paddingTop: 16,
  },
  recentSearchEmpty: {
    color: '#7C7C7C',
    fontSize: 18,
    fontWeight: '500',
  },
  recentSearchHint: {
    color: '#9A9A9A',
    fontSize: 14,
    marginTop: 6,
  },
  searchTabRow: {
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  searchChip: {
    minWidth: 96,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FF8A1F',
    marginRight: 12,
    backgroundColor: '#F7F5F2',
  },
  searchChipActive: {
    backgroundColor: '#FF8A1F',
  },
  searchChipText: {
    color: '#FF8A1F',
    fontSize: 16,
    fontWeight: '700',
  },
  searchChipTextActive: {
    color: '#FFFFFF',
  },
  searchSectionHeader: {
    paddingHorizontal: 18,
    marginTop: 14,
    marginBottom: 8,
  },
  sectionTitle: {
    color: '#232323',
    fontSize: 20,
    fontWeight: '800',
  },
  searchListContent: {
    paddingBottom: 120,
  },
  artistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  artistAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EDE7E1',
    marginRight: 14,
  },
  artistInfo: {
    flex: 1,
  },
  artistRowTitle: {
    color: '#232323',
    fontSize: 18,
    fontWeight: '800',
  },
  artistRowMeta: {
    color: '#7C7C7C',
    fontSize: 13,
    marginTop: 6,
  },
  moreIcon: {
    color: '#232323',
    fontSize: 24,
    fontWeight: '700',
    paddingHorizontal: 6,
  },
  albumGridScroll: {
    paddingHorizontal: 18,
    paddingBottom: 120,
  },
  albumGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  albumGridCard: {
    width: '48%',
    marginBottom: 20,
  },
  albumGridImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 22,
    backgroundColor: '#EDE7E1',
    marginBottom: 10,
  },
  albumGridTitle: {
    color: '#232323',
    fontSize: 15,
    fontWeight: '800',
  },
  albumGridMeta: {
    color: '#7C7C7C',
    fontSize: 12,
    marginTop: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 40,
    marginHorizontal: 18,
    backgroundColor: '#FFF8F1',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  emptyTitle: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 8,
  },
  emptyText: {
    color: '#7C7C7C',
    fontSize: 15,
    textAlign: 'center',
  },
});

export default SearchScreen;
