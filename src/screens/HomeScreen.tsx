import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  SectionList,
  StyleSheet,
  ActivityIndicator,
  Image,
  TouchableOpacity,
  ScrollView,
  BackHandler,
  PanResponder,
  Animated,
  Dimensions,
  Easing,
  Pressable,
  Share,
  RefreshControl,
  InteractionManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getLatestAlbums,
  getCategoryAlbums,
  getSongByIdCached,
  getMostLikedAlbums,
  getTrendingAlbums,
  getOldAlbums,
  isNetworkFailure,
  searchAlbums,
  searchArtists,
  searchSongs,
} from '../api';
import StatusBanner from '../components/StatusBanner';
import SongCard from '../components/SongCard';
import {
  RootStackParamList,
  RootTabScreenNavigationProp,
} from '../navigation/RootNavigator';
import { usePlayerStore } from '../store/playerStore';
import { useQueueStore } from '../store/queueStore';
import { AlbumSearchItem, OfflineLibraryEntry, SearchSong, Song } from '../types';
import { MUSIC_LANGUAGES } from '../constants/languages';
import { useLanguagePreferencesStore } from '../store/languagePreferencesStore';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUserFacingErrorMessage } from '../utils/errors';
import { isDeviceOffline } from '../utils/networkStatus';
import { useOfflineLibraryStore } from '../store/offlineLibraryStore';
import { getBestImageUrl } from '../utils/media';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type NavigationProp = RootTabScreenNavigationProp<'Home'>;
const { width: SCREEN_WIDTH } = Dimensions.get('window');
type ArtistListItem = {
  id: string;
  name: string;
  imageUrl?: string;
  albumCount?: number;
  songCount?: number;
  subtitle?: string;
};
type SongsSortOption =
  | 'ascending'
  | 'descending'
  | 'artist'
  | 'album'
  | 'year'
  | 'dateAdded'
  | 'dateModified'
  | 'composer';

const RECENT_SEARCHES_KEY = 'lokal_music_recent_searches_v1';
const RECENTLY_PLAYED_SONGS_KEY = 'lokal_music_recently_played_songs_v1';
const HOME_TABS = ['Suggested', 'Songs', 'Artists', 'Albums', 'Downloads'] as const;
type HomeTab = (typeof HOME_TABS)[number];
const SONGS_PAGE_SIZE = 20;
const SONG_ROW_HEIGHT = 96;
const PLAYBACK_CONTEXT_LIMIT = 30;
const SONGS_CACHE_MAX_AGE_MS = 60 * 60 * 1000;
const ALBUMS_PER_SECTION = 10;
const LATEST_SONGS_CACHE_KEY = 'lokal_music_latest_songs_v3';
const LAST_DISCOVERY_SEED_KEY = 'lokal_music_last_discovery_seed_v1';
const DISCOVERY_SEEDS = [
  'latest songs',
  'fresh releases',
  'trending hits',
  'viral songs',
  'new music',
  'today top songs',
  'popular songs',
  'chart songs',
] as const;
const SONG_SORT_OPTIONS: Array<{ value: SongsSortOption; label: string }> = [
  { value: 'ascending', label: 'Ascending' },
  { value: 'descending', label: 'Descending' },
  { value: 'artist', label: 'Artist' },
  { value: 'album', label: 'Album' },
  { value: 'year', label: 'Year' },
  { value: 'dateAdded', label: 'Date Added' },
  { value: 'dateModified', label: 'Date Modified' },
  { value: 'composer', label: 'Composer' },
];
const SONG_ACTION_OPTIONS: Array<{ key: string; label: string; icon: string }> = [
  { key: 'play_next', label: 'Play Next', icon: '➜' },
  { key: 'add_queue', label: 'Add to Playing Queue', icon: '☰' },
  { key: 'add_playlist', label: 'Add to Playlist', icon: '+' },
  { key: 'go_album', label: 'Go to Album', icon: '▻' },
  { key: 'go_artist', label: 'Go to Artist', icon: '◌' },
  { key: 'details', label: 'Details', icon: 'i' },
  { key: 'ringtone', label: 'Set as Ringtone', icon: '◖' },
  { key: 'blacklist', label: 'Add to Blacklist', icon: '×' },
  { key: 'share', label: 'Share', icon: '↗' },
  { key: 'delete', label: 'Delete from Device', icon: '⌫' },
];
const FALLBACK_ARTISTS = [
  'Arijit Singh',
  'Shreya Ghoshal',
  'A. R. Rahman',
  'Anirudh Ravichander',
  'Sid Sriram',
  'Neha Kakkar',
  'Sonu Nigam',
  'K. S. Chithra',
  'S. P. Balasubrahmanyam',
  'Vijay Prakash',
  'Darshan Raval',
  'Jubin Nautiyal',
  'Sunidhi Chauhan',
  'Yuvan Shankar Raja',
  'Devi Sri Prasad',
  'Karthik',
  'Udit Narayan',
  'Kumar Sanu',
];

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const searchInputRef = useRef<TextInput>(null);
  const homeTabTranslateX = useRef(new Animated.Value(0)).current;
  const songsActionSheetAnim = useRef(new Animated.Value(0)).current;
  const previousHomeTabIndex = useRef(HOME_TABS.indexOf('Suggested'));
  const previousLanguageSignatureRef = useRef<string | null>(null);
  const lastHomeLoadSignatureRef = useRef<string | null>(null);
  const songsLoadRequestIdRef = useRef(0);
  const homeFeedRequestIdRef = useRef(0);
  const refreshRequestIdRef = useRef(0);
  const artistAlbumsRequestIdRef = useRef(0);
  const searchRequestIdRef = useRef(0);
  const songsLoadAbortRef = useRef<AbortController | null>(null);
  const homeFeedAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const songDetailsAbortRef = useRef<AbortController | null>(null);
  const artistLookupAbortRef = useRef<AbortController | null>(null);
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState<SearchSong[]>([]);
  const [searchSections, setSearchSections] = useState<
    Array<{ title: string; languageId: string; data: SearchSong[] }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [homeLoading, setHomeLoading] = useState(true);
  const [refreshingHome, setRefreshingHome] = useState(false);
  const [homeTab, setHomeTab] = useState<HomeTab>('Suggested');
  const [showExtendedSuggested, setShowExtendedSuggested] = useState(false);
  const [songsSortOpen, setSongsSortOpen] = useState(false);
  const [songsSortBy, setSongsSortBy] = useState<SongsSortOption>('ascending');
  const [activeArtistFilter, setActiveArtistFilter] = useState<string | null>(null);
  const [songsActionSong, setSongsActionSong] = useState<SearchSong | null>(null);
  const [artistAlbums, setArtistAlbums] = useState<AlbumSearchItem[]>([]);
  const [artistAlbumsLoading, setArtistAlbumsLoading] = useState(false);
  const [searchTab, setSearchTab] = useState<'Songs' | 'Artists' | 'Albums' | 'Folders'>('Songs');
  const [browseSongs, setBrowseSongs] = useState<SearchSong[]>([]);
  const [browseSongsLoading, setBrowseSongsLoading] = useState(false);
  const [browseSongsRefreshing, setBrowseSongsRefreshing] = useState(false);
  const [browseSongsPage, setBrowseSongsPage] = useState(0);
  const [browseSongsTotal, setBrowseSongsTotal] = useState(0);
  const [browseSongsSeed, setBrowseSongsSeed] = useState<string | null>(null);
  const [browseSongsFirstPage, setBrowseSongsFirstPage] = useState(1);
  const [artistImageByName, setArtistImageByName] = useState<Record<string, string>>({});
  const [searchArtistsData, setSearchArtistsData] = useState<ArtistListItem[]>([]);
  const [searchArtistsPage, setSearchArtistsPage] = useState(1);
  const [searchArtistsTotal, setSearchArtistsTotal] = useState(0);
  const [searchAlbumsData, setSearchAlbumsData] = useState<AlbumSearchItem[]>([]);
  const [searchAlbumsPage, setSearchAlbumsPage] = useState(1);
  const [searchAlbumsTotal, setSearchAlbumsTotal] = useState(0);
  const [homeArtistsVisibleCount, setHomeArtistsVisibleCount] = useState(20);
  const [homeAlbumsVisibleCount, setHomeAlbumsVisibleCount] = useState(24);
  const [latestAlbums, setLatestAlbums] = useState<AlbumSearchItem[]>([]);
  const [mostLikedAlbums, setMostLikedAlbums] = useState<AlbumSearchItem[]>(
    []
  );
  const [trendingAlbums, setTrendingAlbums] = useState<AlbumSearchItem[]>([]);
  const [oldAlbums, setOldAlbums] = useState<AlbumSearchItem[]>([]);
  const [pathoAlbums, setPathoAlbums] = useState<AlbumSearchItem[]>([]);
  const [happyAlbums, setHappyAlbums] = useState<AlbumSearchItem[]>([]);
  const [goodMorningAlbums, setGoodMorningAlbums] = useState<AlbumSearchItem[]>(
    []
  );
  const [bakthiAlbums, setBakthiAlbums] = useState<AlbumSearchItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentlyPlayedSongs, setRecentlyPlayedSongs] = useState<Song[]>([]);
  const [startingSongId, setStartingSongId] = useState<string | null>(null);
  const [screenMessage, setScreenMessage] = useState('');
  /** Avoid painting the home feed until NetInfo says we're online (prevents Home → Offline flash). */
  const [connectivityReady, setConnectivityReady] = useState(false);
  const setCurrentSong = usePlayerStore((state) => state.setCurrentSong);
  const queue = useQueueStore((state) => state.queue);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const addManyToQueue = useQueueStore((state) => state.addManyToQueue);
  const playTrackAtIndex = useQueueStore((state) => state.playTrackAtIndex);
  const replaceQueueAndPlay = useQueueStore((state) => state.replaceQueueAndPlay);
  const removeFromQueue = useQueueStore((state) => state.removeFromQueue);
  const offlineEntries = useOfflineLibraryStore((state) => state.entries);
  const removeOfflineEntry = useOfflineLibraryStore((state) => state.removeEntry);

  const preferredLanguageIds = useLanguagePreferencesStore(
    (state) => state.preferredLanguageIds
  );
  const languageSignature = preferredLanguageIds.length
    ? [...preferredLanguageIds].sort().join('_')
    : 'none';

  const languageSummary = useMemo(() => {
    if (!preferredLanguageIds.length) {
      return '';
    }
    return preferredLanguageIds
      .map(
        (id) => MUSIC_LANGUAGES.find((l) => l.id === id)?.label ?? id
      )
      .join(' · ');
  }, [preferredLanguageIds]);

  const hasLoadedHomeData = useMemo(
    () =>
      latestAlbums.length > 0 ||
      mostLikedAlbums.length > 0 ||
      trendingAlbums.length > 0 ||
      oldAlbums.length > 0 ||
      pathoAlbums.length > 0 ||
      happyAlbums.length > 0 ||
      goodMorningAlbums.length > 0 ||
      bakthiAlbums.length > 0 ||
      browseSongs.length > 0,
    [
      bakthiAlbums.length,
      browseSongs.length,
      goodMorningAlbums.length,
      happyAlbums.length,
      latestAlbums.length,
      mostLikedAlbums.length,
      oldAlbums.length,
      pathoAlbums.length,
      trendingAlbums.length,
    ]
  );

  const mergeAlbumsById = useCallback((arrays: AlbumSearchItem[][]) => {
    const map = new Map<string, AlbumSearchItem>();
    for (const arr of arrays) {
      for (const a of arr) {
        if (a?.id) {
          map.set(a.id, a);
        }
      }
    }
    return Array.from(map.values());
  }, []);

  const shuffleAlbums = useCallback((items: AlbumSearchItem[]) => {
    const next = [...items];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    return next;
  }, []);

  const mergeSongsById = useCallback((arrays: SearchSong[][]) => {
    const map = new Map<string, SearchSong>();
    for (const arr of arrays) {
      for (const song of arr) {
        if (song?.id && !map.has(song.id)) {
          map.set(song.id, song);
        }
      }
    }
    return Array.from(map.values());
  }, []);

  const loadSelectedLanguageSongs = useCallback(async (mode: 'reset' | 'append' = 'reset') => {
    if (!preferredLanguageIds.length) {
      return;
    }
    const shouldReset = mode === 'reset';
    if (!shouldReset) {
      if (
        browseSongsLoading ||
        !browseSongsSeed ||
        (browseSongsTotal > 0 && browseSongs.length >= browseSongsTotal)
      ) {
        return;
      }
    }
    const requestId = ++songsLoadRequestIdRef.current;
    songsLoadAbortRef.current?.abort();
    const controller = new AbortController();
    songsLoadAbortRef.current = controller;
    if (shouldReset) {
      setBrowseSongsLoading(true);
      setBrowseSongsRefreshing(false);
    } else {
      setBrowseSongsRefreshing(true);
    }
    const languageKey = [...preferredLanguageIds].sort().join('_') || 'default';
    let seed: string = browseSongsSeed ?? DISCOVERY_SEEDS[0];
    let firstPageNumber = browseSongsFirstPage || 1;
    try {
      if (shouldReset) {
        try {
          const lastSeed = await AsyncStorage.getItem(LAST_DISCOVERY_SEED_KEY);
          const available = DISCOVERY_SEEDS.filter((item) => item !== lastSeed);
          seed = available[Math.floor(Math.random() * available.length)] ?? DISCOVERY_SEEDS[0];
          await AsyncStorage.setItem(LAST_DISCOVERY_SEED_KEY, seed);
        } catch {
          seed = DISCOVERY_SEEDS[Math.floor(Math.random() * DISCOVERY_SEEDS.length)] ?? DISCOVERY_SEEDS[0];
        }
        firstPageNumber = 1 + Math.floor(Math.random() * 3);
      }

      const languageFilter = preferredLanguageIds.length ? preferredLanguageIds : undefined;
      const pageToFetch = shouldReset
        ? firstPageNumber
        : firstPageNumber + browseSongsPage;
      const pageResponse = await searchSongs(seed, pageToFetch, languageFilter, {
        signal: controller.signal,
      });
      const nextResults = pageResponse.data?.results ?? [];
      const totalAvailable = pageResponse.data?.total ?? 0;
      if (requestId !== songsLoadRequestIdRef.current) {
        return;
      }

      const merged = shouldReset
        ? mergeSongsById([nextResults])
        : mergeSongsById([browseSongs, nextResults]);
      setBrowseSongs(merged);
      setBrowseSongsTotal(totalAvailable);
      setBrowseSongsSeed(seed);
      setBrowseSongsFirstPage(firstPageNumber);
      setBrowseSongsPage(shouldReset ? 1 : browseSongsPage + 1);

      try {
        await AsyncStorage.setItem(
          `${LATEST_SONGS_CACHE_KEY}_${languageKey}`,
          JSON.stringify({
            ts: Date.now(),
            songs: merged.slice(0, SONGS_PAGE_SIZE),
            seed,
            firstPageNumber,
            total: totalAvailable,
          })
        );
      } catch {
        // ignore cache write errors
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) {
        console.warn('Songs metadata load error:', error);
        setScreenMessage(
          getUserFacingErrorMessage(error, 'Songs could not be refreshed right now.')
        );
      }
    } finally {
      if (
        requestId === songsLoadRequestIdRef.current &&
        songsLoadAbortRef.current === controller
      ) {
        setBrowseSongsLoading(false);
        setBrowseSongsRefreshing(false);
        songsLoadAbortRef.current = null;
      }
    }
  }, [
    browseSongs,
    browseSongsFirstPage,
    browseSongsLoading,
    browseSongsPage,
    browseSongsSeed,
    browseSongsTotal,
    mergeSongsById,
    preferredLanguageIds,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (!connectivityReady || !preferredLanguageIds.length) {
      return;
    }

    const languageKey = [...preferredLanguageIds].sort().join('_') || 'default';
    const hydrateSongsFromCache = async () => {
      try {
        const raw = await AsyncStorage.getItem(`${LATEST_SONGS_CACHE_KEY}_${languageKey}`);
        if (!raw || cancelled) {
          return;
        }
        const parsed = JSON.parse(raw) as {
          ts?: number;
          songs?: SearchSong[];
          seed?: string;
          firstPageNumber?: number;
          total?: number;
        };
        const ts = Number(parsed?.ts ?? 0);
        const songs = Array.isArray(parsed?.songs) ? parsed.songs : [];
        if (songs.length && Date.now() - ts <= SONGS_CACHE_MAX_AGE_MS) {
          setBrowseSongs(songs);
          setBrowseSongsSeed(parsed?.seed ?? null);
          setBrowseSongsFirstPage(Number(parsed?.firstPageNumber ?? 1));
          setBrowseSongsTotal(Number(parsed?.total ?? songs.length));
          setBrowseSongsPage(1);
        }
      } catch {
        // ignore cache parse errors
      }
    };

    void hydrateSongsFromCache();

    return () => {
      cancelled = true;
    };
  }, [connectivityReady, preferredLanguageIds]);

  useEffect(() => {
    const previousSignature = previousLanguageSignatureRef.current;
    previousLanguageSignatureRef.current = languageSignature;

    if (
      previousSignature === null ||
      previousSignature === languageSignature
    ) {
      return;
    }

    setBrowseSongs([]);
    setBrowseSongsPage(0);
    setBrowseSongsTotal(0);
    setBrowseSongsSeed(null);
    setBrowseSongsFirstPage(1);
    setArtistImageByName({});
    setActiveArtistFilter(null);
    setLatestAlbums([]);
    setMostLikedAlbums([]);
    setTrendingAlbums([]);
    setOldAlbums([]);
    setPathoAlbums([]);
    setHappyAlbums([]);
    setGoodMorningAlbums([]);
    setBakthiAlbums([]);
    setHomeLoading(true);
    setBrowseSongsLoading(true);
    setHomeArtistsVisibleCount(20);
    setHomeAlbumsVisibleCount(24);
    lastHomeLoadSignatureRef.current = null;

    if (connectivityReady && preferredLanguageIds.length) {
      void loadSelectedLanguageSongs();
    }
  }, [connectivityReady, languageSignature, loadSelectedLanguageSongs, preferredLanguageIds.length]);

  useEffect(() => {
    if (!connectivityReady || !preferredLanguageIds.length) {
      return;
    }
    // Lazy-load Songs data only when Songs tab is opened.
    if (homeTab !== 'Songs' || query.length >= 2) {
      return;
    }
    if (browseSongs.length || browseSongsLoading) {
      return;
    }
    void loadSelectedLanguageSongs();
  }, [
    browseSongs.length,
    browseSongsLoading,
    connectivityReady,
    homeTab,
    loadSelectedLanguageSongs,
    preferredLanguageIds,
    query.length,
  ]);

  const loadHomeData = useCallback(async () => {
    if (!preferredLanguageIds.length) {
      setHomeLoading(false);
      return;
    }
    const requestId = ++homeFeedRequestIdRef.current;
    homeFeedAbortRef.current?.abort();
    const controller = new AbortController();
    homeFeedAbortRef.current = controller;
    try {
      // Keep existing feed visible to avoid visible "stuck/loading" jank on tab switches.
      if (!hasLoadedHomeData) {
        setHomeLoading(true);
      }

      if (preferredLanguageIds.length > 1) {
        const primaryPerLang = await Promise.all(
          preferredLanguageIds.map(async (langId) => {
            const [latestAlbumsRes, trendingAlbumsRes] = await Promise.all([
              getLatestAlbums([langId], 1, { signal: controller.signal }),
              getTrendingAlbums([langId], 1, { signal: controller.signal }),
            ]);

            return {
              latestAlbumsRes,
              trendingAlbumsRes,
            };
          })
        );

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setLatestAlbums(mergeAlbumsById(primaryPerLang.map((x) => x.latestAlbumsRes)));
        setTrendingAlbums(mergeAlbumsById(primaryPerLang.map((x) => x.trendingAlbumsRes)));
        setHomeLoading(false);

        const secondaryPerLang = await Promise.all(
          preferredLanguageIds.map(async (langId) => {
            const [
              mostLikedAlbumsRes,
              oldAlbumsRes,
              pathoAlbumsRes,
              happyAlbumsRes,
              goodMorningAlbumsRes,
              bakthiAlbumsRes,
            ] = await Promise.all([
              getMostLikedAlbums([langId], 1, { signal: controller.signal }),
              getOldAlbums([langId], 1, { signal: controller.signal }),
              getCategoryAlbums([langId], 'romantic songs', 1, { signal: controller.signal }),
              getCategoryAlbums([langId], 'happy songs', 1, { signal: controller.signal }),
              getCategoryAlbums([langId], 'good morning songs', 1, { signal: controller.signal }),
              getCategoryAlbums([langId], 'bakthi songs', 1, { signal: controller.signal }),
            ]);

            return {
              mostLikedAlbumsRes,
              oldAlbumsRes,
              pathoAlbumsRes,
              happyAlbumsRes,
              goodMorningAlbumsRes,
              bakthiAlbumsRes,
            };
          })
        );

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setMostLikedAlbums(
          mergeAlbumsById(secondaryPerLang.map((x) => x.mostLikedAlbumsRes))
        );
        setOldAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.oldAlbumsRes)));
        setPathoAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.pathoAlbumsRes)));
        setHappyAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.happyAlbumsRes)));
        setGoodMorningAlbums(
          mergeAlbumsById(secondaryPerLang.map((x) => x.goodMorningAlbumsRes))
        );
        setBakthiAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.bakthiAlbumsRes)));
      } else {
        const langId = preferredLanguageIds[0];
        const [latestAlbumsRes, trendingAlbumsRes] = await Promise.all([
          getLatestAlbums([langId], 1, { signal: controller.signal }),
          getTrendingAlbums([langId], 1, { signal: controller.signal }),
        ]);

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setLatestAlbums(mergeAlbumsById([latestAlbumsRes]));
        setTrendingAlbums(mergeAlbumsById([trendingAlbumsRes]));
        setHomeLoading(false);

        const [
          mostLikedAlbumsRes,
          oldAlbumsRes,
          pathoAlbumsRes,
          happyAlbumsRes,
          goodMorningAlbumsRes,
          bakthiAlbumsRes,
        ] = await Promise.all([
          getMostLikedAlbums([langId], 1, { signal: controller.signal }),
          getOldAlbums([langId], 1, { signal: controller.signal }),
          getCategoryAlbums([langId], 'romantic songs', 1, { signal: controller.signal }),
          getCategoryAlbums([langId], 'happy songs', 1, { signal: controller.signal }),
          getCategoryAlbums([langId], 'good morning songs', 1, { signal: controller.signal }),
          getCategoryAlbums([langId], 'bakthi songs', 1, { signal: controller.signal }),
        ]);

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setMostLikedAlbums(mergeAlbumsById([mostLikedAlbumsRes]));
        setOldAlbums(mergeAlbumsById([oldAlbumsRes]));
        setPathoAlbums(mergeAlbumsById([pathoAlbumsRes]));
        setHappyAlbums(mergeAlbumsById([happyAlbumsRes]));
        setGoodMorningAlbums(mergeAlbumsById([goodMorningAlbumsRes]));
        setBakthiAlbums(mergeAlbumsById([bakthiAlbumsRes]));
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      if (isNetworkFailure(error)) {
        setScreenMessage(
          'Recommendations could not be loaded right now. Check your connection and pull to refresh.'
        );
      } else {
        console.warn('Home feed error:', error);
        setScreenMessage(
          getUserFacingErrorMessage(error, 'Recommendations could not be loaded right now.')
        );
      }
    } finally {
      if (
        requestId === homeFeedRequestIdRef.current &&
        homeFeedAbortRef.current === controller
      ) {
        setHomeLoading(false);
        homeFeedAbortRef.current = null;
      }
    }
  }, [
    hasLoadedHomeData,
    mergeAlbumsById,
    preferredLanguageIds,
  ]);

  const refreshHomeData = useCallback(async () => {
    if (!preferredLanguageIds.length) {
      return;
    }
    const refreshId = ++refreshRequestIdRef.current;
    const requestId = ++homeFeedRequestIdRef.current;
    homeFeedAbortRef.current?.abort();
    const controller = new AbortController();
    homeFeedAbortRef.current = controller;
    try {
      setRefreshingHome(true);
      setHomeArtistsVisibleCount(20);
      setHomeAlbumsVisibleCount(24);
      const randomPage = () => 1 + Math.floor(Math.random() * 3);
      const songsRefreshPromise = loadSelectedLanguageSongs('reset');

      if (preferredLanguageIds.length > 1) {
        const primaryPerLang = await Promise.all(
          preferredLanguageIds.map(async (langId) => {
            const [latestAlbumsRes, trendingAlbumsRes] = await Promise.all([
              getLatestAlbums([langId], randomPage(), { signal: controller.signal }),
              getTrendingAlbums([langId], randomPage(), { signal: controller.signal }),
            ]);

            return {
              latestAlbumsRes,
              trendingAlbumsRes,
            };
          })
        );

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setLatestAlbums(
          shuffleAlbums(mergeAlbumsById(primaryPerLang.map((x) => x.latestAlbumsRes)))
        );
        setTrendingAlbums(
          shuffleAlbums(mergeAlbumsById(primaryPerLang.map((x) => x.trendingAlbumsRes)))
        );

        const secondaryPerLang = await Promise.all(
          preferredLanguageIds.map(async (langId) => {
            const [
              mostLikedAlbumsRes,
              oldAlbumsRes,
              pathoAlbumsRes,
              happyAlbumsRes,
              goodMorningAlbumsRes,
              bakthiAlbumsRes,
            ] = await Promise.all([
              getMostLikedAlbums([langId], randomPage(), { signal: controller.signal }),
              getOldAlbums([langId], randomPage(), { signal: controller.signal }),
              getCategoryAlbums([langId], 'romantic songs', randomPage(), { signal: controller.signal }),
              getCategoryAlbums([langId], 'happy songs', randomPage(), { signal: controller.signal }),
              getCategoryAlbums([langId], 'good morning songs', randomPage(), { signal: controller.signal }),
              getCategoryAlbums([langId], 'bakthi songs', randomPage(), { signal: controller.signal }),
            ]);

            return {
              mostLikedAlbumsRes,
              oldAlbumsRes,
              pathoAlbumsRes,
              happyAlbumsRes,
              goodMorningAlbumsRes,
              bakthiAlbumsRes,
            };
          })
        );

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setMostLikedAlbums(
          shuffleAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.mostLikedAlbumsRes)))
        );
        setOldAlbums(
          shuffleAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.oldAlbumsRes)))
        );
        setPathoAlbums(
          shuffleAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.pathoAlbumsRes)))
        );
        setHappyAlbums(
          shuffleAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.happyAlbumsRes)))
        );
        setGoodMorningAlbums(
          shuffleAlbums(
            mergeAlbumsById(secondaryPerLang.map((x) => x.goodMorningAlbumsRes))
          )
        );
        setBakthiAlbums(
          shuffleAlbums(mergeAlbumsById(secondaryPerLang.map((x) => x.bakthiAlbumsRes)))
        );
      } else {
        const langId = preferredLanguageIds[0];
        const [latestAlbumsRes, trendingAlbumsRes] = await Promise.all([
          getLatestAlbums([langId], randomPage(), { signal: controller.signal }),
          getTrendingAlbums([langId], randomPage(), { signal: controller.signal }),
        ]);

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setLatestAlbums(shuffleAlbums(mergeAlbumsById([latestAlbumsRes])));
        setTrendingAlbums(shuffleAlbums(mergeAlbumsById([trendingAlbumsRes])));

        const [
          mostLikedAlbumsRes,
          oldAlbumsRes,
          pathoAlbumsRes,
          happyAlbumsRes,
          goodMorningAlbumsRes,
          bakthiAlbumsRes,
        ] = await Promise.all([
          getMostLikedAlbums([langId], randomPage(), { signal: controller.signal }),
          getOldAlbums([langId], randomPage(), { signal: controller.signal }),
          getCategoryAlbums([langId], 'romantic songs', randomPage(), { signal: controller.signal }),
          getCategoryAlbums([langId], 'happy songs', randomPage(), { signal: controller.signal }),
          getCategoryAlbums([langId], 'good morning songs', randomPage(), { signal: controller.signal }),
          getCategoryAlbums([langId], 'bakthi songs', randomPage(), { signal: controller.signal }),
        ]);

        if (requestId !== homeFeedRequestIdRef.current) {
          return;
        }

        setMostLikedAlbums(shuffleAlbums(mergeAlbumsById([mostLikedAlbumsRes])));
        setOldAlbums(shuffleAlbums(mergeAlbumsById([oldAlbumsRes])));
        setPathoAlbums(shuffleAlbums(mergeAlbumsById([pathoAlbumsRes])));
        setHappyAlbums(shuffleAlbums(mergeAlbumsById([happyAlbumsRes])));
        setGoodMorningAlbums(shuffleAlbums(mergeAlbumsById([goodMorningAlbumsRes])));
        setBakthiAlbums(shuffleAlbums(mergeAlbumsById([bakthiAlbumsRes])));
      }

      await songsRefreshPromise;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      if (isNetworkFailure(error)) {
        setScreenMessage(
          'Refresh could not be completed right now. Check your connection and try again.'
        );
      } else {
        console.warn('Home refresh error:', error);
        setScreenMessage(
          getUserFacingErrorMessage(error, 'Refresh could not be completed right now.')
        );
      }
    } finally {
      if (refreshRequestIdRef.current === refreshId) {
        setRefreshingHome(false);
      }
      if (homeFeedAbortRef.current === controller) {
        homeFeedAbortRef.current = null;
      }
    }
  }, [loadSelectedLanguageSongs, mergeAlbumsById, preferredLanguageIds, shuffleAlbums]);

  useEffect(() => {
    if (!connectivityReady) {
      return;
    }
    if (lastHomeLoadSignatureRef.current === languageSignature) {
      return;
    }
    lastHomeLoadSignatureRef.current = languageSignature;
    loadHomeData();
  }, [connectivityReady, languageSignature, loadHomeData]);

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
          setRecentSearches(parsed.filter(Boolean).slice(0, 6));
        }
      } catch (error) {
        console.warn('Recent search load error:', error);
        setScreenMessage('Recent searches could not be loaded right now.');
      }
    };

    loadRecentSearches();

    return () => {
      mounted = false;
    };
  }, []);

  const loadRecentlyPlayedSongs = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(RECENTLY_PLAYED_SONGS_KEY);
      if (!stored) {
        setRecentlyPlayedSongs([]);
        return;
      }
      const parsed = JSON.parse(stored) as Song[];
      if (Array.isArray(parsed)) {
        setRecentlyPlayedSongs(
          parsed.filter((item) => !!item?.id && !!item?.name).slice(0, 20)
        );
      } else {
        setRecentlyPlayedSongs([]);
      }
    } catch (error) {
      console.warn('Recently played load error:', error);
      setScreenMessage('Recently played songs could not be loaded right now.');
    }
  }, []);

  useEffect(() => {
    void loadRecentlyPlayedSongs();
  }, [loadRecentlyPlayedSongs]);

  const clearSearchResults = useCallback(() => {
    searchRequestIdRef.current += 1;
    searchAbortRef.current?.abort();
    setSongs([]);
    setSearchSections([]);
    setSearchArtistsData([]);
    setSearchArtistsPage(1);
    setSearchArtistsTotal(0);
    setSearchAlbumsData([]);
    setSearchAlbumsPage(1);
    setSearchAlbumsTotal(0);
    setTotal(0);
    setPage(1);
  }, []);

  const clearSearchState = useCallback(() => {
    setQuery('');
    setSearchTab('Songs');
    clearSearchResults();
  }, [clearSearchResults]);

  const persistRecentSearch = useCallback(
    async (term: string) => {
      const trimmed = term.trim();
      if (trimmed.length < 2) {
        return;
      }

      const next = [
        trimmed,
        ...recentSearches.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, 6);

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

  const goToRelativeHomeTab = useCallback((direction: 'prev' | 'next') => {
    setHomeTab((current) => {
      const currentIndex = HOME_TABS.indexOf(current);
      if (currentIndex < 0) {
        return current;
      }
      const nextIndex =
        direction === 'next'
          ? Math.min(HOME_TABS.length - 1, currentIndex + 1)
          : Math.max(0, currentIndex - 1);
      return HOME_TABS[nextIndex];
    });
  }, []);

  const tabSwipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          query.length < 2 &&
          Math.abs(gestureState.dx) > 10 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          query.length < 2 &&
          Math.abs(gestureState.dx) > 10 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderRelease: (_, gestureState) => {
          if (query.length >= 2) {
            return;
          }
          if (gestureState.dx <= -30 || gestureState.vx <= -0.25) {
            goToRelativeHomeTab('next');
          } else if (gestureState.dx >= 30 || gestureState.vx >= 0.25) {
            goToRelativeHomeTab('prev');
          }
        },
      }),
    [goToRelativeHomeTab, query.length]
  );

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

  const openSongsActionSheet = useCallback((song: SearchSong) => {
    setSongsSortOpen(false);
    setSongsActionSong(song);
    songsActionSheetAnim.setValue(0);
    Animated.timing(songsActionSheetAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [songsActionSheetAnim]);

  const closeSongsActionSheet = useCallback(() => {
    Animated.timing(songsActionSheetAnim, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setSongsActionSong(null);
      }
    });
  }, [songsActionSheetAnim]);

  const handleSongsAction = useCallback(async (action: string) => {
    const song = songsActionSong;
    if (!song) {
      return;
    }

    try {
      if (action === 'play_next' || action === 'add_queue') {
        await addToQueue(toSongLike(song));
      } else if (action === 'add_playlist') {
        navigation.navigate('Playlists', { pendingSong: toSongLike(song) });
      } else if (action === 'go_album') {
        navigation.navigate('AlbumDetails', {
          album: {
            id: song.album.id,
            name: song.album.name,
            image: song.image,
            year: '',
            primaryArtists: getSongArtistsText(song),
          },
        });
      } else if (action === 'go_artist') {
        const firstArtist = getSongArtistNames(song)[0];
        if (firstArtist) {
          setQuery('');
          clearSearchResults();
          setActiveArtistFilter(firstArtist);
          setHomeTab('Songs');
        }
      } else if (action === 'share') {
        await Share.share({
          message: `${sanitizeSongTitle(song.name)} - ${getSongArtistsText(song)}`,
        });
      } else {
        // intentionally no-op: unsupported action for now
      }
    } catch (error) {
      console.warn('Song action error:', error);
      setScreenMessage(
        getUserFacingErrorMessage(error, 'That action could not be completed right now.')
      );
    } finally {
      closeSongsActionSheet();
    }
  }, [addToQueue, clearSearchResults, closeSongsActionSheet, navigation, songsActionSong, toSongLike]);


  function runQuickSearch(term: string, tab: 'Songs' | 'Artists' | 'Albums' = 'Songs') {
    setSearchTab(tab);
    void persistRecentSearch(term);
    void handleSearch(term);
  }

  const handleArtistPressInHome = useCallback(
    (artistName: string) => {
      setQuery('');
      clearSearchResults();
      setActiveArtistFilter(artistName);
      setHomeTab('Albums');
    },
    [clearSearchResults]
  );

  const handleArtistMoreInHome = useCallback(
    (artistName: string) => {
      setQuery('');
      clearSearchResults();
      setActiveArtistFilter(artistName);
      setHomeTab('Albums');
    },
    [clearSearchResults]
  );

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        // If user is in search results, back should return to home feed first.
        if (query.length >= 2) {
          clearSearchState();
          return true;
        }
        // On Home tabs, back should move to the previous in-app page
        // instead of exiting the app immediately.
        if (homeTab !== 'Suggested') {
          const currentIndex = HOME_TABS.indexOf(homeTab);
          const previousIndex = Math.max(0, currentIndex - 1);
          setHomeTab(HOME_TABS[previousIndex]);
          return true;
        }
        return false;
      };

      const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => sub.remove();
    }, [clearSearchState, homeTab, query.length])
  );

  useEffect(() => {
    if (homeTab !== 'Songs' || query.length >= 2) {
      setSongsSortOpen(false);
      if (songsActionSong) {
        setSongsActionSong(null);
        songsActionSheetAnim.setValue(0);
      }
    }
  }, [homeTab, query.length, songsActionSheetAnim, songsActionSong]);

  useEffect(() => {
    if (homeTab !== 'Songs' && homeTab !== 'Albums') {
      setActiveArtistFilter(null);
    }
  }, [homeTab]);

  useEffect(() => {
    if (query.length >= 2 || homeTab !== 'Suggested') {
      setShowExtendedSuggested(false);
      return;
    }
    const task = InteractionManager.runAfterInteractions(() => {
      setShowExtendedSuggested(true);
    });
    return () => {
      task.cancel();
    };
  }, [homeTab, query.length]);

  useEffect(() => {
    let cancelled = false;
    const shouldFetchArtistImages =
      (query.length < 2 && homeTab === 'Artists') ||
      (query.length >= 2 && searchTab === 'Artists');

    if (!shouldFetchArtistImages) {
      return;
    }

    const loadArtistAlbums = async () => {
      const requestId = ++artistAlbumsRequestIdRef.current;
      if (!activeArtistFilter || homeTab !== 'Albums' || query.length >= 2) {
        setArtistAlbums([]);
        setArtistAlbumsLoading(false);
        return;
      }

      try {
        setArtistAlbumsLoading(true);
        const pages = await Promise.all(
          Array.from({ length: 4 }, (_, index) =>
            searchAlbums(activeArtistFilter, index + 1)
          )
        );

        const merged = mergeAlbumsById(
          pages.map((page) => page.data?.results ?? [])
        ).filter((album) =>
          (album.primaryArtists || '').toLowerCase().includes(activeArtistFilter.toLowerCase())
        );

        if (!cancelled && requestId === artistAlbumsRequestIdRef.current) {
          setArtistAlbums(merged);
        }
      } catch (error) {
        if (!cancelled && requestId === artistAlbumsRequestIdRef.current) {
          setArtistAlbums([]);
        }
        if (isNetworkFailure(error)) {
          navigation.replace('Offline');
        } else {
          console.warn('Artist albums load error:', error);
        }
      } finally {
        if (!cancelled && requestId === artistAlbumsRequestIdRef.current) {
          setArtistAlbumsLoading(false);
        }
      }
    };

    void loadArtistAlbums();

    return () => {
      cancelled = true;
    };
  }, [activeArtistFilter, homeTab, mergeAlbumsById, navigation, query.length]);

  useEffect(() => {
    if (query.length >= 2) {
      return;
    }

    const nextIndex = HOME_TABS.indexOf(homeTab);
    const prevIndex = previousHomeTabIndex.current;
    if (nextIndex < 0 || nextIndex === prevIndex) {
      return;
    }

    const direction = nextIndex > prevIndex ? 1 : -1;
    homeTabTranslateX.setValue(direction * Math.min(SCREEN_WIDTH * 0.18, 82));

    Animated.timing(homeTabTranslateX, {
      toValue: 0,
      duration: 130,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    previousHomeTabIndex.current = nextIndex;
  }, [homeTab, homeTabTranslateX, query.length]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      const applyNetState = (state: NetInfoState) => {
        if (cancelled) {
          return;
        }
        if (isDeviceOffline(state)) {
          if (!connectivityReady && !hasLoadedHomeData) {
            navigation.replace('Offline');
          }
          return;
        }
        setConnectivityReady(true);
      };

      NetInfo.fetch().then(applyNetState);

      const unsub = NetInfo.addEventListener((state) => {
        if (cancelled) {
          return;
        }
        applyNetState(state);
      });

      return () => {
        cancelled = true;
        unsub();
      };
    }, [connectivityReady, hasLoadedHomeData, navigation])
  );

  useFocusEffect(
    useCallback(() => {
      void loadRecentlyPlayedSongs();
      return () => undefined;
    }, [loadRecentlyPlayedSongs])
  );

  const handleSearch = async (text: string) => {
    setQuery(text);

    if (text.length < 2) {
      clearSearchResults();
      return;
    }

    const requestId = ++searchRequestIdRef.current;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setLoading(true);
    setPage(1);
    setSearchArtistsPage(1);
    setSearchAlbumsPage(1);

    try {
      const langIds = preferredLanguageIds.length ? preferredLanguageIds : undefined;
      const [artistsRes, albumsRes] = await Promise.all([
        searchArtists(text, 1, { signal: controller.signal }),
        searchAlbums(text, 1, langIds, { signal: controller.signal }),
      ]);

      if (requestId !== searchRequestIdRef.current) {
        return;
      }

      setSearchArtistsData(
        artistsRes.data.results.map((artist) => ({
          id: artist.id,
          name: artist.name,
          imageUrl: getImageUrl(artist.image),
          subtitle: 'Artist',
        }))
      );
      setSearchArtistsTotal(artistsRes.data.total);
      setSearchAlbumsData(albumsRes.data.results);
      setSearchAlbumsTotal(albumsRes.data.total);

      if (preferredLanguageIds.length > 1) {
        const sections = await Promise.all(
          preferredLanguageIds.map(async (langId) => {
            const label =
              MUSIC_LANGUAGES.find((l) => l.id === langId)?.label ?? langId;
            const data = await searchSongs(text, 1, [langId], {
              signal: controller.signal,
            });
            return {
              title: label,
              languageId: langId,
              data: data.data.results,
            };
          })
        );
        if (requestId !== searchRequestIdRef.current) {
          return;
        }
        setSearchSections(sections);
        setSongs([]);
        setTotal(0);
      } else {
        const data = await searchSongs(text, 1, langIds, {
          signal: controller.signal,
        });
        if (requestId !== searchRequestIdRef.current) {
          return;
        }
        setSongs(data.data.results);
        setSearchSections([]);
        setTotal(data.data.total);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Search error:', error);
      }
    } finally {
      if (searchAbortRef.current === controller) {
        setLoading(false);
        searchAbortRef.current = null;
      }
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
    const requestId = ++searchRequestIdRef.current;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setPage(nextPage);
    setLoading(true);

    try {
      const langIds = preferredLanguageIds.length ? preferredLanguageIds : undefined;
      const data = await searchSongs(query, nextPage, langIds, {
        signal: controller.signal,
      });
      if (requestId !== searchRequestIdRef.current) {
        return;
      }
      setSongs((prev) => mergeSongsById([prev, data.data.results]));
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Load more error:', error);
      }
    } finally {
      if (searchAbortRef.current === controller) {
        setLoading(false);
        searchAbortRef.current = null;
      }
    }
  };

  const handleLoadMoreSearchArtists = useCallback(async () => {
    if (
      loading ||
      query.trim().length < 2 ||
      searchArtistsData.length >= searchArtistsTotal
    ) {
      return;
    }

    const nextPage = searchArtistsPage + 1;
    const requestId = ++searchRequestIdRef.current;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setLoading(true);

    try {
      const res = await searchArtists(query, nextPage, { signal: controller.signal });
      if (requestId !== searchRequestIdRef.current) {
        return;
      }
      setSearchArtistsPage(nextPage);
      setSearchArtistsData((prev) => {
        const byId = new Map(prev.map((item) => [item.id, item]));
        res.data.results.forEach((artist) => {
          byId.set(artist.id, {
            id: artist.id,
            name: artist.name,
            imageUrl: getImageUrl(artist.image),
            subtitle: 'Artist',
          });
        });
        return Array.from(byId.values());
      });
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) {
        console.warn('Artist search pagination error:', error);
      }
    } finally {
      if (searchAbortRef.current === controller) {
        setLoading(false);
        searchAbortRef.current = null;
      }
    }
  }, [loading, query, searchArtistsData.length, searchArtistsPage, searchArtistsTotal]);

  const handleLoadMoreSearchAlbums = useCallback(async () => {
    if (
      loading ||
      query.trim().length < 2 ||
      searchAlbumsData.length >= searchAlbumsTotal
    ) {
      return;
    }

    const nextPage = searchAlbumsPage + 1;
    const requestId = ++searchRequestIdRef.current;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setLoading(true);

    try {
      const langIds = preferredLanguageIds.length ? preferredLanguageIds : undefined;
      const res = await searchAlbums(query, nextPage, langIds, {
        signal: controller.signal,
      });
      if (requestId !== searchRequestIdRef.current) {
        return;
      }
      setSearchAlbumsPage(nextPage);
      setSearchAlbumsData((prev) => mergeAlbumsById([prev, res.data.results]));
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) {
        console.warn('Album search pagination error:', error);
      }
    } finally {
      if (searchAbortRef.current === controller) {
        setLoading(false);
        searchAbortRef.current = null;
      }
    }
  }, [
    loading,
    mergeAlbumsById,
    preferredLanguageIds,
    query,
    searchAlbumsData.length,
    searchAlbumsPage,
    searchAlbumsTotal,
  ]);

  const handleLoadMoreBrowseSongs = useCallback(() => {
    if (query.length >= 2 || homeTab !== 'Songs') {
      return;
    }
    if (browseSongsRefreshing || browseSongsLoading) {
      return;
    }
    if (browseSongsTotal > 0 && browseSongs.length >= browseSongsTotal) {
      return;
    }
    void loadSelectedLanguageSongs('append');
  }, [
    browseSongs.length,
    browseSongsLoading,
    browseSongsRefreshing,
    browseSongsTotal,
    homeTab,
    loadSelectedLanguageSongs,
    query.length,
  ]);

  const handleSongPress = async (
    song: SearchSong,
    contextSongs: SearchSong[] = songs
  ) => {
    try {
      songsLoadRequestIdRef.current += 1;
      homeFeedRequestIdRef.current += 1;
      artistAlbumsRequestIdRef.current += 1;
      searchRequestIdRef.current += 1;
      songsLoadAbortRef.current?.abort();
      homeFeedAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      artistLookupAbortRef.current?.abort();
      songDetailsAbortRef.current?.abort();
      setStartingSongId(song.id);
      if (query.trim().length >= 2) {
        void persistRecentSearch(query);
      }
      let selectedSong = toSongLike(song);
      if (!hasPlayableSource(selectedSong)) {
        const controller = new AbortController();
        songDetailsAbortRef.current = controller;
        const res = await getSongByIdCached(song.id, { signal: controller.signal });
        const fullSong = res.data?.[0];
        if (!fullSong) {
          return;
        }
        selectedSong = fullSong;
        if (songDetailsAbortRef.current === controller) {
          songDetailsAbortRef.current = null;
        }
      }

      const rawContext = contextSongs.length ? contextSongs : [song];
      const selectedRawIndex = rawContext.findIndex((s) => s.id === song.id);
      const contextStart =
        selectedRawIndex >= 0
          ? Math.max(0, selectedRawIndex - Math.floor(PLAYBACK_CONTEXT_LIMIT / 3))
          : 0;
      const contextEnd =
        selectedRawIndex >= 0
          ? Math.min(rawContext.length, contextStart + PLAYBACK_CONTEXT_LIMIT)
          : Math.min(rawContext.length, PLAYBACK_CONTEXT_LIMIT);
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
        const trailingQueue = [
          ...queueContext.slice(startIndex + 1),
          ...queueContext.slice(0, startIndex),
        ];
        await replaceQueueAndPlay([selectedSong], 0);
        setCurrentSong(selectedSong);
        navigation.navigate('Player');
        void addManyToQueue(trailingQueue);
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
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Play error:', error);
      }
    } finally {
      songDetailsAbortRef.current = null;
      setStartingSongId((current) => (current === song.id ? null : current));
    }
  };

  const handleRecentSongPress = async (song: Song) => {
    try {
      songsLoadRequestIdRef.current += 1;
      homeFeedRequestIdRef.current += 1;
      artistAlbumsRequestIdRef.current += 1;
      setStartingSongId(song.id);
      const recentQueue = recentlyPlayedSongs.filter((item) => !!item?.id);
      const startIndex = recentQueue.findIndex((item) => item.id === song.id);

      if (recentQueue.length > 1 && startIndex >= 0) {
        const trailingQueue = [
          ...recentQueue.slice(startIndex + 1),
          ...recentQueue.slice(0, startIndex),
        ];
        await replaceQueueAndPlay([song], 0);
        void addManyToQueue(trailingQueue);
      } else {
        const existingIndex = queue.findIndex((item) => item.id === song.id);
        const playIndex = existingIndex >= 0 ? existingIndex : queue.length;

        if (existingIndex === -1) {
          await addToQueue(song);
        }

        await playTrackAtIndex(playIndex);
      }

      setCurrentSong(song);
      navigation.navigate('Player');
    } catch (error) {
      if (isNetworkFailure(error)) {
        navigation.replace('Offline');
      } else {
        console.warn('Recent song play error:', error);
      }
    } finally {
      setStartingSongId((current) => (current === song.id ? null : current));
    }
  };

  const buildOfflineSong = (entry: OfflineLibraryEntry): Song => ({
    id: entry.id,
    name: entry.name,
    duration: 0,
    language: 'offline',
    album: {
      id: `offline-album-${entry.id}`,
      name: 'Offline Downloads',
      year: '',
      image: entry.artworkUrl
        ? [{ quality: '500x500', url: entry.artworkUrl }]
        : [],
      artists: {
        primary: [],
      },
    },
    artists: {
      primary: (entry.artist || 'Unknown Artist')
        .split(',')
        .map((name, index) => ({
          id: `offline-artist-${entry.id}-${index}`,
          name: name.trim() || 'Unknown Artist',
        })),
    },
    image: entry.artworkUrl
      ? [{ quality: '500x500', url: entry.artworkUrl }]
      : [],
    downloadUrl: [],
    offlineLocalUri: entry.localUri,
  });

  const handleOfflineEntryPress = async (entry: OfflineLibraryEntry) => {
    try {
      const offlineSongs = offlineEntries.map(buildOfflineSong);
      const startIndex = offlineSongs.findIndex((song) => song.id === entry.id);
      if (offlineSongs.length && startIndex >= 0) {
        await replaceQueueAndPlay(offlineSongs, startIndex);
        setCurrentSong(offlineSongs[startIndex]);
        navigation.navigate('Player');
      }
    } catch (error) {
      console.warn('Offline playback error:', error);
    }
  };

  const handleOfflineEntryDelete = async (entry: OfflineLibraryEntry) => {
    const idx = queue.findIndex((song) => song.id === entry.id);
    if (idx >= 0) {
      await removeFromQueue(idx);
    }
    await removeOfflineEntry(entry.id);
  };

  const getImageUrl = (images?: { quality?: string; link?: string; url?: string }[]) =>
    getBestImageUrl(images);

  const getSongArtistNames = (
    song: SearchSong | Song | { primaryArtists?: string; artists?: { primary?: Array<{ name?: string } | string> } }
  ) => {
    const primaryText = (song as { primaryArtists?: string }).primaryArtists;
    const fromPrimary = (primaryText || '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    if (fromPrimary.length) {
      return fromPrimary;
    }

    const nested = (song as { artists?: { primary?: Array<{ name?: string } | string> } }).artists?.primary;
    if (Array.isArray(nested)) {
      return nested
        .map((artist) =>
          typeof artist === 'string' ? artist : (artist?.name ?? '')
        )
        .map((name) => name.trim())
        .filter(Boolean);
    }

    return [];
  };

  const getSongArtistsText = (song: SearchSong | Song) => {
    const names = getSongArtistNames(song);
    return names.length ? names.join(', ') : 'Unknown Artist';
  };
  const combinedAlbums = useMemo(
    () =>
      mergeAlbumsById([
        latestAlbums,
        mostLikedAlbums,
        trendingAlbums,
        oldAlbums,
        pathoAlbums,
        happyAlbums,
        goodMorningAlbums,
        bakthiAlbums,
      ]),
    [
      bakthiAlbums,
      goodMorningAlbums,
      happyAlbums,
      latestAlbums,
      mergeAlbumsById,
      mostLikedAlbums,
      oldAlbums,
      pathoAlbums,
      trendingAlbums,
    ]
  );

  const searchSongResults = useMemo(
    () => (preferredLanguageIds.length > 1 ? searchSections.flatMap((section) => section.data) : songs),
    [preferredLanguageIds.length, searchSections, songs]
  );

  const sortedBrowseSongs = useMemo(() => {
    const items = [...browseSongs];
    const byText = (a: string, b: string) =>
      (a || '').toLowerCase().localeCompare((b || '').toLowerCase());

    switch (songsSortBy) {
      case 'descending':
        items.sort((a, b) => byText(b.name, a.name));
        break;
      case 'artist':
        items.sort((a, b) => byText(getSongArtistsText(a), getSongArtistsText(b)));
        break;
      case 'album':
        items.sort((a, b) => byText(a.album?.name || '', b.album?.name || ''));
        break;
      case 'year':
      case 'dateAdded':
      case 'dateModified':
      case 'composer':
        items.sort((a, b) => byText(a.name, b.name));
        break;
      case 'ascending':
      default:
        items.sort((a, b) => byText(a.name, b.name));
        break;
    }

    return items;
  }, [browseSongs, songsSortBy]);

  const visibleBrowseSongs = useMemo(() => {
    if (!activeArtistFilter) {
      return sortedBrowseSongs;
    }
    const key = activeArtistFilter.trim().toLowerCase();
    return sortedBrowseSongs.filter((song) =>
      getSongArtistNames(song).map((n) => n.toLowerCase()).includes(key)
    );
  }, [activeArtistFilter, sortedBrowseSongs]);

  const shouldComputeArtistsCollections =
    (query.length < 2 && (homeTab === 'Suggested' || homeTab === 'Artists')) ||
    (query.length >= 2 && searchTab === 'Artists');

  const browseArtists = useMemo(() => {
    if (!shouldComputeArtistsCollections) {
      return [];
    }
    const map = new Map<string, { id: string; name: string; imageUrl?: string; albumCount: number }>();

    const addArtist = (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.albumCount += 1;
      } else {
        map.set(key, {
          id: `artist-${key.replace(/\s+/g, '-')}`,
          name: trimmed,
          albumCount: 1,
        });
      }
    };

    combinedAlbums.forEach((album) => {
      const names = (album.primaryArtists || '').split(',').map((n) => n.trim()).filter(Boolean);
      names.forEach((name) => addArtist(name));
    });

    browseSongs.forEach((song) => {
      const names = getSongArtistNames(song);
      names.forEach((name) => addArtist(name));
    });

    return Array.from(map.values())
      .sort((a, b) => b.albumCount - a.albumCount)
      .slice(0, 24);
  }, [browseSongs, combinedAlbums, shouldComputeArtistsCollections]);

  const artistStatsMap = useMemo(() => {
    if (!shouldComputeArtistsCollections) {
      return new Map<string, { albumCount: number; songCount: number }>();
    }
    const albumIdsByArtist = new Map<string, Set<string>>();
    const songIdsByArtist = new Map<string, Set<string>>();

    const ensure = (map: Map<string, Set<string>>, key: string) => {
      if (!map.has(key)) {
        map.set(key, new Set<string>());
      }
      return map.get(key)!;
    };

    combinedAlbums.forEach((album) => {
      const albumId = album.id;
      (album.primaryArtists || '')
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean)
        .forEach((name) => {
          const key = name.toLowerCase();
          if (albumId) {
            ensure(albumIdsByArtist, key).add(albumId);
          }
        });
    });

    browseSongs.forEach((song) => {
      const songId = song.id;
      getSongArtistNames(song)
        .forEach((name) => {
          const key = name.toLowerCase();
          if (songId) {
            ensure(songIdsByArtist, key).add(songId);
          }
        });
    });

    const keys = new Set<string>([
      ...Array.from(albumIdsByArtist.keys()),
      ...Array.from(songIdsByArtist.keys()),
    ]);
    const stats = new Map<string, { albumCount: number; songCount: number }>();

    keys.forEach((key) => {
      stats.set(key, {
        albumCount: albumIdsByArtist.get(key)?.size ?? 0,
        songCount: songIdsByArtist.get(key)?.size ?? 0,
      });
    });

    return stats;
  }, [browseSongs, combinedAlbums, shouldComputeArtistsCollections]);

  const displayedArtists = useMemo(() => {
    const map = new Map<string, { id: string; name: string; imageUrl?: string; albumCount: number; songCount: number }>();

    browseArtists.forEach((artist) => {
      const key = artist.name.toLowerCase();
      const stats = artistStatsMap.get(key);
      map.set(key, {
        ...artist,
        imageUrl: artistImageByName[key] ?? artist.imageUrl,
        albumCount: Math.max(artist.albumCount, stats?.albumCount ?? 0),
        songCount: stats?.songCount ?? 0,
      });
    });

    FALLBACK_ARTISTS.forEach((name, index) => {
      const key = name.toLowerCase();
      if (!map.has(key)) {
        const stats = artistStatsMap.get(key);
        map.set(key, {
          id: `fallback-${index}-${key.replace(/\s+/g, '-')}`,
          name,
          imageUrl: artistImageByName[key],
          albumCount: stats?.albumCount ?? 0,
          songCount: stats?.songCount ?? 0,
        });
      }
    });

    return Array.from(map.values()).slice(0, 24);
  }, [artistImageByName, artistStatsMap, browseArtists, shouldComputeArtistsCollections]);

  const visibleAlbums = useMemo(() => {
    if (!activeArtistFilter) {
      return combinedAlbums;
    }
    if (artistAlbums.length) {
      return artistAlbums;
    }
    const key = activeArtistFilter.trim().toLowerCase();
    return combinedAlbums.filter((album) =>
      (album.primaryArtists || '').toLowerCase().includes(key)
    );
  }, [activeArtistFilter, artistAlbums, combinedAlbums]);

  const searchArtistResults = useMemo(() => {
    return searchArtistsData;
  }, [searchArtistsData]);

  useEffect(() => {
    let cancelled = false;

    const names = Array.from(
      new Set(
        [...displayedArtists, ...searchArtistResults]
          .map((artist) => artist.name?.trim())
          .filter(Boolean) as string[]
      )
    ).slice(0, 18);

    const missingNames = names.filter((name) => !artistImageByName[name.toLowerCase()]);
    if (!missingNames.length) {
      return;
    }

    const loadArtistImages = async () => {
      artistLookupAbortRef.current?.abort();
      const controller = new AbortController();
      artistLookupAbortRef.current = controller;
      const updates: Record<string, string> = {};
      for (const name of missingNames) {
        if (cancelled) {
          return;
        }
        try {
          const res = await searchArtists(name, 1, { signal: controller.signal });
          const exact =
            res.data.results.find((artist) => artist.name?.toLowerCase() === name.toLowerCase()) ??
            res.data.results[0];
          const imageUrl = getImageUrl(
            exact?.image as { quality?: string; link?: string; url?: string }[] | undefined
          );
          if (imageUrl) {
            updates[name.toLowerCase()] = imageUrl;
          }
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') {
            return;
          }
          // ignore per-artist lookup failures
        }
      }

      if (!cancelled && Object.keys(updates).length) {
        setArtistImageByName((prev) => ({ ...prev, ...updates }));
      }

      if (artistLookupAbortRef.current === controller) {
        artistLookupAbortRef.current = null;
      }
    };

    void loadArtistImages();

    return () => {
      cancelled = true;
    };
  }, [artistImageByName, displayedArtists, homeTab, query.length, searchArtistResults, searchTab]);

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
        image: [],
        primaryArtists: song.primaryArtists,
      });
    });

    return Array.from(map.values());
  }, [searchSongResults]);

  const getArtistInitials = (name: string) => {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return '?';
    }
    if (words.length === 1) {
      return words[0].slice(0, 1).toUpperCase();
    }
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  };

  const renderArtistAvatar = (
    artist: { name: string; imageUrl?: string },
    size: 'row' | 'bubble'
  ) => {
    const baseStyle = size === 'row' ? styles.artistAvatar : styles.artistBubbleImage;
    if (artist.imageUrl) {
      return <Image source={{ uri: artist.imageUrl }} style={baseStyle} />;
    }
    return (
      <View style={[baseStyle, styles.artistAvatarFallback]}>
        <Text style={styles.artistAvatarInitial}>{getArtistInitials(artist.name)}</Text>
      </View>
    );
  };

  const renderArtistRow = (artist: {
    id: string;
    name: string;
    imageUrl?: string;
    albumCount?: number;
    songCount?: number;
    subtitle?: string;
  }) => (
    <TouchableOpacity
      key={artist.id}
      style={styles.artistRow}
      activeOpacity={0.85}
      onPress={() =>
        artist.subtitle
          ? runQuickSearch(artist.name, 'Songs')
          : handleArtistPressInHome(artist.name)
      }
    >
      {renderArtistAvatar(artist, 'row')}
      <View style={styles.artistInfo}>
        <Text style={styles.artistRowTitle} numberOfLines={1}>
          {artist.name}
        </Text>
        <Text style={styles.artistRowMeta} numberOfLines={1}>
          {artist.subtitle ||
            (artist.albumCount || artist.songCount
              ? `${artist.albumCount ?? 0} albums  |  ${artist.songCount ?? 0} songs`
              : 'Artist')}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.moreButton}
        onPress={() =>
          artist.subtitle
            ? runQuickSearch(artist.name, 'Albums')
            : handleArtistMoreInHome(artist.name)
        }
      >
        <Text style={styles.moreIcon}>⋮</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );

  const renderAlbumCard = (album: AlbumSearchItem) => {
    const cover = getImageUrl(album.image);
    return (
      <TouchableOpacity
        key={album.id}
        style={styles.albumCard}
        activeOpacity={0.9}
        delayPressIn={80}
        onPress={() => navigation.navigate('AlbumDetails', { album })}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={styles.albumImage} />
        ) : (
          <View style={styles.albumImage} />
        )}
        <Text style={styles.albumTitle} numberOfLines={1}>
          {album.name}
        </Text>
        <Text style={styles.albumSubTitle} numberOfLines={1}>
          {album.primaryArtists || album.year || 'Album'}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderRecentSongCard = (song: Song) => {
    const cover = getImageUrl(song.image);
    const artistNames =
      song.artists?.primary?.map((artist) => artist.name).filter(Boolean).join(', ') ||
      'Unknown Artist';

    return (
      <TouchableOpacity
        key={`recent-song-${song.id}`}
        style={styles.albumCard}
        activeOpacity={0.9}
        delayPressIn={80}
        onPress={() => void handleRecentSongPress(song)}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={styles.albumImage} />
        ) : (
          <View style={styles.albumImage} />
        )}
        <Text style={styles.albumTitle} numberOfLines={1}>
          {song.name}
        </Text>
        <Text style={styles.albumSubTitle} numberOfLines={1}>
          {startingSongId === song.id ? 'Starting playback...' : artistNames}
        </Text>
      </TouchableOpacity>
    );
  };

  const formatSongDuration = (rawDuration: string) => {
    const totalSeconds = Number(rawDuration);
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
      return '--:-- mins';
    }
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = Math.floor(totalSeconds % 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} mins`;
  };

  const renderSongsListRow = (item: SearchSong) => {
    const cover = getImageUrl(item.image);
    return (
      <TouchableOpacity
        key={`songs-row-${item.id}`}
        style={styles.songsRow}
        activeOpacity={0.88}
        onPress={() => handleSongPress(item, visibleBrowseSongs)}
      >
        {cover ? (
          <Image source={{ uri: cover }} style={styles.songsRowArtwork} />
        ) : (
          <View style={styles.songsRowArtwork} />
        )}
        <View style={styles.songsRowInfo}>
          <Text style={styles.songsRowTitle} numberOfLines={1}>
            {sanitizeSongTitle(item.name)}
          </Text>
          <Text style={styles.songsRowMeta} numberOfLines={1}>
            {startingSongId === item.id
              ? 'Starting playback...'
              : getSongArtistsText(item) + `  |  ${formatSongDuration(item.duration)}`}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.songsRowPlayButton}
          activeOpacity={0.9}
          onPress={() => handleSongPress(item, visibleBrowseSongs)}
        >
          <Text style={styles.songsRowPlayIcon}>
            {startingSongId === item.id ? '...' : '▶'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.songsRowMoreButton}
          activeOpacity={0.7}
          onPress={() => openSongsActionSheet(item)}
        >
          <Text style={styles.songsRowMoreIcon}>⋮</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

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
        <Text style={styles.albumGridCount}>{album.year || ''}</Text>
      </TouchableOpacity>
    );
  };

  const renderFolderCard = (
    title: string,
    subtitle: string,
    icon: string,
    onPress: () => void
  ) => (
    <TouchableOpacity
      key={title}
      style={styles.folderCard}
      activeOpacity={0.88}
      onPress={onPress}
    >
      <Text style={styles.folderIcon}>{icon}</Text>
      <Text style={styles.folderTitle}>{title}</Text>
      <Text style={styles.folderMeta}>{subtitle}</Text>
    </TouchableOpacity>
  );

  const renderAlbumSection = (title: string, albums: AlbumSearchItem[]) => {
    if (!albums.length) {
      return null;
    }

    return (
      <>
        <View style={[styles.sectionHeader, { marginTop: 20 }]}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <TouchableOpacity onPress={() => setHomeTab('Albums')}>
            <Text style={styles.sectionAction}>See All</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          horizontal
          data={albums.slice(0, ALBUMS_PER_SECTION)}
          keyExtractor={(item) => `section-${title}-${item.id}`}
          renderItem={({ item }) => renderAlbumCard(item)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.albumRow}
        />
      </>
    );
  };

  const renderFooter = () => {
    if (!loading || songs.length === 0) {
      return null;
    }

    return (
      <ActivityIndicator size="small" color="#7c7cff" style={{ padding: 16 }} />
    );
  };

  const renderAlbumSkeletons = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.albumRow}>
        {Array.from({ length: 6 }).map((_, index) => (
          <View key={`album-skeleton-${index}`} style={styles.albumCard}>
            <View style={[styles.albumImage, styles.skeletonBlock]} />
            <View style={[styles.skeletonLine, { width: '88%' }]} />
            <View style={[styles.skeletonLine, { width: '54%', marginTop: 6 }]} />
          </View>
        ))}
      </View>
    </ScrollView>
  );

  if (!connectivityReady) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.connectivityGate}>
          <ActivityIndicator size="large" color="#6C63FF" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.brandWrap}>
            <View style={styles.logoBadge}>
              <Text style={styles.logoBadgeText}>♫</Text>
            </View>
            <View style={styles.titleBlock}>
              <Text style={styles.header}>Lokal Music</Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.roundIconButton}
              onPress={() => navigation.navigate('Search')}
              activeOpacity={0.85}
            >
              <View style={styles.searchLensIcon}>
                <View style={styles.searchLensCircle} />
                <View style={styles.searchLensHandle} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.topTabRow}
        >
          {HOME_TABS.map((tab) => (
            <TouchableOpacity
              key={tab}
              style={styles.topTabItem}
              onPress={() => {
                if (homeTab !== tab) {
                  setHomeTab(tab);
                }
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.topTabText, homeTab === tab && styles.topTabTextActive]}>
                {tab}
              </Text>
              {homeTab === tab ? <View style={styles.topTabUnderline} /> : null}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <StatusBanner message={screenMessage} onDismiss={() => setScreenMessage('')} />

      <Animated.View
        style={[
          styles.tabSwipeArea,
          query.length < 2 ? { transform: [{ translateX: homeTabTranslateX }] } : null,
        ]}
        {...tabSwipeResponder.panHandlers}
      >
      {query.length >= 2 ? (
        <View style={styles.searchModeContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.searchTabRow}
          >
            {(['Songs', 'Artists', 'Albums', 'Folders'] as const).map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[styles.searchChip, searchTab === tab && styles.searchChipActive]}
                onPress={() => setSearchTab(tab)}
                activeOpacity={0.85}
              >
                <Text style={[styles.searchChipText, searchTab === tab && styles.searchChipTextActive]}>
                  {tab}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {searchTab === 'Songs' ? (
            preferredLanguageIds.length > 1 ? (
              <SectionList
                sections={searchSections}
                keyExtractor={(item) => item.id}
                renderSectionHeader={({ section }) => (
                  <View style={styles.searchSectionHeader}>
                    <Text style={styles.sectionTitle}>{section.title}</Text>
                  </View>
                )}
                renderItem={({ item, section }) => (
                  <SongCard
                    song={item}
                    isStarting={startingSongId === item.id}
                    onPress={(pressedSong) => handleSongPress(pressedSong, section.data)}
                  />
                )}
                contentContainerStyle={styles.searchListContent}
                ListEmptyComponent={
                  !loading ? (
                    <View style={styles.emptyContainer}>
                      <Text style={styles.emptyTitle}>Not Found</Text>
                      <Text style={styles.emptyText}>Try another keyword.</Text>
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
                    isStarting={startingSongId === item.id}
                    onPress={(pressedSong) => handleSongPress(pressedSong, songs)}
                  />
                )}
                onEndReached={handleLoadMore}
                onEndReachedThreshold={0.5}
                ListFooterComponent={renderFooter}
                contentContainerStyle={styles.searchListContent}
                ListEmptyComponent={
                  !loading ? (
                    <View style={styles.emptyContainer}>
                      <Text style={styles.emptyTitle}>Not Found</Text>
                      <Text style={styles.emptyText}>Try another keyword.</Text>
                    </View>
                  ) : null
                }
              />
            )
          ) : searchTab === 'Artists' ? (
            <FlatList
              key="search-artists-list"
              data={searchArtistResults}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => renderArtistRow(item)}
              contentContainerStyle={styles.searchListContent}
              onEndReached={() => void handleLoadMoreSearchArtists()}
              onEndReachedThreshold={0.6}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={7}
              removeClippedSubviews
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyTitle}>No artists found</Text>
                  <Text style={styles.emptyText}>Try another keyword.</Text>
                </View>
              }
            />
          ) : searchTab === 'Albums' ? (
            <FlatList
              key="search-albums-grid"
              data={searchAlbumsData.length ? searchAlbumsData : searchAlbumResults}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => renderAlbumGridCard(item)}
              numColumns={2}
              contentContainerStyle={styles.albumGridScroll}
              columnWrapperStyle={styles.albumGridWrap}
              onEndReached={() => void handleLoadMoreSearchAlbums()}
              onEndReachedThreshold={0.6}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={7}
              removeClippedSubviews
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyTitle}>No albums found</Text>
                  <Text style={styles.emptyText}>Try another keyword.</Text>
                </View>
              }
            />
          ) : (
            <ScrollView contentContainerStyle={styles.folderGrid}>
              {renderFolderCard(
                'Offline Downloads',
                `${offlineEntries.length} saved songs`,
                '⤓',
                () => navigation.navigate('Offline')
              )}
              {renderFolderCard(
                'Play Queue',
                `${queue.length} tracks ready`,
                '☰',
                () => navigation.navigate('Queue')
              )}
              {renderFolderCard(
                'Language Setup',
                'Choose your preferred music languages',
                '⚙',
                () => navigation.navigate('LanguageOnboarding', { fromHome: true })
              )}
              {renderFolderCard(
                'Refresh Picks',
                'Load a fresh suggestion set',
                '↻',
                () => {
                  clearSearchState();
                  void refreshHomeData();
                }
              )}
            </ScrollView>
          )}
        </View>
      ) : homeTab === 'Songs' ? (
        <View style={styles.songsScreenWrap}>
          <View style={styles.songsHeaderBar}>
            <Text style={styles.songsCountText}>{visibleBrowseSongs.length} songs</Text>
            <TouchableOpacity
              style={styles.songsSortTrigger}
              activeOpacity={0.85}
              onPress={() => setSongsSortOpen((prev) => !prev)}
            >
              <Text style={styles.songsSortText}>
                {SONG_SORT_OPTIONS.find((opt) => opt.value === songsSortBy)?.label || 'Ascending'}  ↑↓
              </Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={visibleBrowseSongs}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => renderSongsListRow(item)}
            refreshing={refreshingHome}
            onRefresh={() => void refreshHomeData()}
            onEndReached={handleLoadMoreBrowseSongs}
            onEndReachedThreshold={0.6}
            getItemLayout={(_, index) => ({
              length: SONG_ROW_HEIGHT,
              offset: SONG_ROW_HEIGHT * index,
              index,
            })}
            contentContainerStyle={styles.songsListContent}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            updateCellsBatchingPeriod={50}
            windowSize={7}
            removeClippedSubviews
            ListFooterComponent={
              browseSongsRefreshing ? (
                <ActivityIndicator size="small" color="#FF8A1F" style={{ paddingVertical: 16 }} />
              ) : null
            }
            ListEmptyComponent={
              browseSongsLoading ? (
                <View style={styles.emptyContainer}>
                  <ActivityIndicator size="small" color="#FF8A1F" />
                  <Text style={styles.emptyText}>Loading songs...</Text>
                </View>
              ) : !homeLoading ? (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyTitle}>No songs available</Text>
                </View>
              ) : null
            }
          />

          {songsSortOpen ? (
            <>
              <Pressable style={styles.songsSortBackdrop} onPress={() => setSongsSortOpen(false)} />
              <View style={styles.songsSortPanel}>
                {SONG_SORT_OPTIONS.map((option, index) => (
                  <TouchableOpacity
                    key={option.value}
                    style={styles.songsSortOptionRow}
                    activeOpacity={0.8}
                    onPress={() => {
                      setSongsSortBy(option.value);
                      setSongsSortOpen(false);
                    }}
                  >
                    <Text style={styles.songsSortOptionText}>{option.label}</Text>
                    <View
                      style={[
                        styles.songsSortRadioOuter,
                        songsSortBy === option.value && styles.songsSortRadioOuterActive,
                      ]}
                    >
                      {songsSortBy === option.value ? <View style={styles.songsSortRadioInner} /> : null}
                    </View>
                    {index < SONG_SORT_OPTIONS.length - 1 ? <View style={styles.songsSortDivider} /> : null}
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}

          {songsActionSong ? (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.songActionsBackdrop,
                  { opacity: songsActionSheetAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.5] }) },
                ]}
              />
              <Pressable style={styles.songActionsBackdropTouch} onPress={closeSongsActionSheet} />
              <Animated.View
                style={[
                  styles.songActionsSheet,
                  {
                    transform: [
                      {
                        translateY: songsActionSheetAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [620, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View style={styles.songActionsHandle} />
                <View style={styles.songActionsPreviewRow}>
                  {getImageUrl(songsActionSong.image) ? (
                    <Image source={{ uri: getImageUrl(songsActionSong.image) }} style={styles.songActionsPreviewArt} />
                  ) : (
                    <View style={styles.songActionsPreviewArt} />
                  )}
                  <View style={styles.songActionsPreviewInfo}>
                    <Text style={styles.songActionsPreviewTitle} numberOfLines={1}>
                      {sanitizeSongTitle(songsActionSong.name)}
                    </Text>
                    <Text style={styles.songActionsPreviewMeta} numberOfLines={1}>
                      {getSongArtistsText(songsActionSong) +
                        `  |  ${formatSongDuration(songsActionSong.duration)}`}
                    </Text>
                  </View>
                  <Text style={styles.songActionsFavorite}>♡</Text>
                </View>
                <View style={styles.songActionsDivider} />
                <ScrollView
                  style={styles.songActionsList}
                  contentContainerStyle={styles.songActionsListContent}
                  showsVerticalScrollIndicator={false}
                >
                  {SONG_ACTION_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.key}
                      style={styles.songActionRow}
                      activeOpacity={0.8}
                      onPress={() => void handleSongsAction(option.key)}
                    >
                      <View style={styles.songActionIconWrap}>
                        <Text style={styles.songActionIcon}>{option.icon}</Text>
                      </View>
                      <Text style={styles.songActionLabel}>{option.label}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </Animated.View>
            </>
          ) : null}
        </View>
      ) : homeTab === 'Artists' ? (
        <FlatList
          key="home-artists-list"
          data={displayedArtists.slice(0, homeArtistsVisibleCount)}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => renderArtistRow(item)}
          contentContainerStyle={styles.searchListContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshingHome}
              onRefresh={() => void refreshHomeData()}
              tintColor="#FF8A1F"
            />
          }
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          onEndReached={() =>
            setHomeArtistsVisibleCount((current) =>
              Math.min(current + 20, displayedArtists.length)
            )
          }
          onEndReachedThreshold={0.6}
          windowSize={7}
          removeClippedSubviews
        />
      ) : homeTab === 'Albums' ? (
        <FlatList
          key="home-albums-grid"
          data={visibleAlbums.slice(0, homeAlbumsVisibleCount)}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => renderAlbumGridCard(item)}
          numColumns={2}
          contentContainerStyle={styles.albumGridScroll}
          columnWrapperStyle={styles.albumGridWrap}
          refreshControl={
            <RefreshControl
              refreshing={refreshingHome}
              onRefresh={() => void refreshHomeData()}
              tintColor="#FF8A1F"
            />
          }
          ListHeaderComponent={
            activeArtistFilter ? (
              <View style={styles.filteredAlbumsHeader}>
                <Text style={styles.filteredAlbumsTitle} numberOfLines={1}>
                  Albums · {activeArtistFilter}
                </Text>
                <Text style={styles.filteredAlbumsMeta}>
                  {artistAlbumsLoading
                    ? 'Loading albums...'
                    : `${visibleAlbums.length} albums`}
                </Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            activeArtistFilter && !artistAlbumsLoading ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyTitle}>No albums found</Text>
                <Text style={styles.emptyText}>Try another artist.</Text>
              </View>
            ) : null
          }
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          onEndReached={() =>
            setHomeAlbumsVisibleCount((current) =>
              Math.min(current + 24, visibleAlbums.length)
            )
          }
          onEndReachedThreshold={0.6}
          windowSize={7}
          removeClippedSubviews
        />
      ) : homeTab === 'Downloads' ? (
        <FlatList
          key="home-downloads-list"
          data={offlineEntries}
          keyExtractor={(item) => item.id}
          refreshing={refreshingHome}
          onRefresh={() => void refreshHomeData()}
          contentContainerStyle={styles.searchListContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.downloadSongRow}
              activeOpacity={0.88}
              onPress={() => void handleOfflineEntryPress(item)}
            >
              {item.artworkUrl ? (
                <Image source={{ uri: item.artworkUrl }} style={styles.downloadSongArtwork} />
              ) : (
                <View style={styles.downloadSongArtwork} />
              )}
              <View style={styles.downloadSongInfo}>
                <Text style={styles.downloadSongTitle} numberOfLines={1}>
                  {sanitizeSongTitle(item.name)}
                </Text>
                <Text style={styles.downloadSongMeta} numberOfLines={1}>
                  {item.artist || 'Unknown Artist'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.downloadSongDeleteButton}
                activeOpacity={0.85}
                onPress={() => void handleOfflineEntryDelete(item)}
              >
                <Text style={styles.downloadSongDeleteIcon}>🗑</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.downloadSongPlayButton}
                activeOpacity={0.9}
                onPress={() => void handleOfflineEntryPress(item)}
              >
                <Text style={styles.downloadSongPlayIcon}>▶</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No downloaded songs</Text>
              <Text style={styles.emptyText}>Download songs from Player to see them here.</Text>
            </View>
          }
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.homeContent}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          directionalLockEnabled
          refreshControl={
            <RefreshControl
              refreshing={refreshingHome}
              onRefresh={() => void refreshHomeData()}
              tintColor="#FF8A1F"
            />
          }
        >
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recently Played</Text>
            <TouchableOpacity
              onPress={() => setHomeTab('Albums')}
              disabled={refreshingHome}
            >
              <Text style={styles.sectionAction}>
                {refreshingHome ? 'Refreshing...' : 'See All'}
              </Text>
            </TouchableOpacity>
          </View>

          {homeLoading ? (
            renderAlbumSkeletons()
          ) : recentlyPlayedSongs.length ? (
            <FlatList
              horizontal
              data={recentlyPlayedSongs.slice(0, ALBUMS_PER_SECTION)}
              keyExtractor={(item) => `recent-song-${item.id}`}
              renderItem={({ item }) => renderRecentSongCard(item)}
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled
              contentContainerStyle={styles.albumRow}
            />
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Play songs to build your recently played list.</Text>
            </View>
          )}

          {!homeLoading ? (
            <>
              <View style={[styles.sectionHeader, { marginTop: 20 }]}> 
                <Text style={styles.sectionTitle}>Artists</Text>
                <TouchableOpacity onPress={() => setHomeTab('Artists')}>
                  <Text style={styles.sectionAction}>See All</Text>
                </TouchableOpacity>
              </View>
              <FlatList
                horizontal
                data={displayedArtists.slice(0, 18)}
                keyExtractor={(item) => item.id}
                renderItem={({ item: artist }) => (
                  <TouchableOpacity
                    style={styles.artistBubbleCard}
                    activeOpacity={0.86}
                    onPress={() => handleArtistPressInHome(artist.name)}
                  >
                    {renderArtistAvatar(artist, 'bubble')}
                    <Text style={styles.artistBubbleName} numberOfLines={1}>
                      {artist.name}
                    </Text>
                  </TouchableOpacity>
                )}
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled
                contentContainerStyle={styles.artistCarouselRow}
              />

              <View style={[styles.sectionHeader, { marginTop: 20 }]}> 
                <Text style={styles.sectionTitle}>Most Played</Text>
                <TouchableOpacity onPress={() => setHomeTab('Songs')}>
                  <Text style={styles.sectionAction}>See All</Text>
                </TouchableOpacity>
              </View>
              <FlatList
                horizontal
                data={trendingAlbums.slice(0, ALBUMS_PER_SECTION)}
                keyExtractor={(item) => `trending-${item.id}`}
                renderItem={({ item }) => renderAlbumCard(item)}
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled
                contentContainerStyle={styles.albumRow}
              />

              {showExtendedSuggested ? (
                <>
                  {renderAlbumSection('Most Liked Albums', mostLikedAlbums)}
                  {renderAlbumSection('Romantic Picks', pathoAlbums)}
                  {renderAlbumSection('Happy Vibes', happyAlbums)}
                  {renderAlbumSection('Good Morning Tunes', goodMorningAlbums)}
                  {renderAlbumSection('Devotional Collection', bakthiAlbums)}
                  {renderAlbumSection('Classic Favourites', oldAlbums)}
                </>
              ) : (
                <View style={styles.suggestedMoreLoader}>
                  <ActivityIndicator size="small" color="#FF8A1F" />
                </View>
              )}
            </>
          ) : null}
        </ScrollView>
      )}
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F5F2',
  },
  connectivityGate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: '#F7F5F2',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  logoBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  logoBadgeText: {
    color: '#FF8A1F',
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 30,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    color: '#232323',
    fontSize: 22,
    fontWeight: '800',
  },
  langSummary: {
    color: '#8E8E93',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
  },
  roundIconButtonFirst: {
    marginRight: 8,
  },
  roundIconButton: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundIconText: {
    color: '#232323',
    fontSize: 34,
    fontWeight: '700',
  },
  searchLensIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchLensCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2.4,
    borderColor: '#232323',
  },
  searchLensHandle: {
    position: 'absolute',
    width: 11,
    height: 2.4,
    borderRadius: 2,
    backgroundColor: '#232323',
    right: 4,
    bottom: 6,
    transform: [{ rotate: '42deg' }],
  },
  topTabRow: {
    paddingTop: 16,
    paddingBottom: 6,
    paddingRight: 12,
  },
  topTabItem: {
    marginRight: 26,
    alignItems: 'center',
  },
  topTabText: {
    color: '#A3A3A3',
    fontSize: 17,
    fontWeight: '600',
  },
  topTabTextActive: {
    color: '#FF8A1F',
  },
  topTabUnderline: {
    marginTop: 10,
    width: 64,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#FF8A1F',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 18,
    marginTop: 8,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 2,
    borderRadius: 18,
    backgroundColor: '#F0EBE5',
    borderWidth: 1.5,
    borderColor: '#F0EBE5',
  },
  clearSearchButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E3D8CC',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  clearSearchText: {
    color: '#6F6F76',
    fontSize: 12,
    fontWeight: '800',
  },
  recentSearchWrap: {
    marginBottom: 12,
  },
  recentSearchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  recentSearchTitle: {
    color: '#232323',
    fontSize: 16,
    fontWeight: '800',
  },
  recentSearchClear: {
    color: '#FF8A1F',
    fontSize: 13,
    fontWeight: '700',
  },
  recentSearchRow: {
    paddingHorizontal: 18,
  },
  recentSearchChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#FFF8F1',
    marginRight: 10,
  },
  recentSearchChipText: {
    color: '#232323',
    fontSize: 13,
    fontWeight: '700',
  },
  searchIcon: {
    color: '#B2B2B2',
    fontSize: 18,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: '#232323',
    fontSize: 16,
    paddingVertical: 11,
  },
  searchModeContainer: {
    flex: 1,
  },
  tabSwipeArea: {
    flex: 1,
  },
  songsScreenWrap: {
    flex: 1,
  },
  songsHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  songsCountText: {
    color: '#1F1F1F',
    fontSize: 22,
    fontWeight: '800',
  },
  songsSortTrigger: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  songsSortText: {
    color: '#FF8A1F',
    fontSize: 16,
    fontWeight: '800',
  },
  songsListContent: {
    paddingTop: 6,
    paddingBottom: 120,
  },
  songsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  songsRowArtwork: {
    width: 74,
    height: 74,
    borderRadius: 20,
    backgroundColor: '#EDE7E1',
    marginRight: 14,
  },
  songsRowInfo: {
    flex: 1,
    minWidth: 0,
  },
  songsRowTitle: {
    color: '#1F1F1F',
    fontSize: 18,
    fontWeight: '800',
  },
  songsRowMeta: {
    color: '#727272',
    fontSize: 13,
    marginTop: 6,
  },
  songsRowPlayButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FF8A1F',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  songsRowPlayIcon: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginLeft: 2,
  },
  songsRowMoreButton: {
    width: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  songsRowMoreIcon: {
    color: '#222222',
    fontSize: 24,
    fontWeight: '700',
  },
  songsSortBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  songsSortPanel: {
    position: 'absolute',
    right: 16,
    top: 70,
    width: Math.min(SCREEN_WIDTH - 64, 300),
    borderRadius: 16,
    backgroundColor: '#F4F4F4',
    paddingVertical: 4,
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  songsSortOptionRow: {
    paddingVertical: 7,
    paddingRight: 2,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  songsSortOptionText: {
    color: '#222222',
    fontSize: 16,
    fontWeight: '700',
  },
  songsSortRadioOuter: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: '#FF8A1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  songsSortRadioOuterActive: {
    borderColor: '#FF8A1F',
  },
  songsSortRadioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FF8A1F',
  },
  songsSortDivider: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: '#DFDFDF',
  },
  songActionsBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
  songActionsBackdropTouch: {
    ...StyleSheet.absoluteFillObject,
  },
  songActionsSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '82%',
    backgroundColor: '#F7F7F7',
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
  },
  songActionsHandle: {
    alignSelf: 'center',
    width: 64,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#D9D9D9',
    marginBottom: 16,
  },
  songActionsPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 16,
  },
  songActionsPreviewArt: {
    width: 78,
    height: 78,
    borderRadius: 20,
    backgroundColor: '#EDE7E1',
    marginRight: 14,
  },
  songActionsPreviewInfo: {
    flex: 1,
    minWidth: 0,
  },
  songActionsPreviewTitle: {
    color: '#222222',
    fontSize: 18,
    fontWeight: '800',
  },
  songActionsPreviewMeta: {
    color: '#707070',
    fontSize: 12,
    marginTop: 6,
  },
  songActionsFavorite: {
    color: '#1E1E1E',
    fontSize: 40,
    lineHeight: 40,
    marginLeft: 8,
  },
  songActionsDivider: {
    height: 1,
    backgroundColor: '#E3E3E3',
    marginBottom: 6,
  },
  songActionsList: {
    flexGrow: 0,
  },
  songActionsListContent: {
    paddingBottom: 14,
  },
  songActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
  },
  songActionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    borderWidth: 1.4,
    borderColor: '#2A2A2A',
  },
  songActionIcon: {
    color: '#222222',
    fontSize: 20,
    fontWeight: '700',
  },
  songActionLabel: {
    color: '#1E1E1E',
    fontSize: 17,
    fontWeight: '700',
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
  homeContent: {
    paddingBottom: 120,
  },
  suggestedMoreLoader: {
    paddingTop: 18,
    paddingBottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchListContent: {
    paddingBottom: 120,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    color: '#232323',
    fontSize: 20,
    fontWeight: '800',
  },
  sectionAction: {
    color: '#FF8A1F',
    fontSize: 14,
    fontWeight: '700',
  },
  albumRow: {
    flexDirection: 'row',
    paddingLeft: 18,
    paddingRight: 6,
  },
  albumCard: {
    width: 154,
    backgroundColor: '#F7F5F2',
    borderRadius: 16,
    padding: 0,
    marginRight: 14,
  },
  albumImage: {
    width: 154,
    height: 154,
    borderRadius: 18,
    backgroundColor: '#EDE7E1',
    marginBottom: 10,
  },
  albumTitle: {
    color: '#232323',
    fontSize: 14,
    fontWeight: '800',
    paddingHorizontal: 2,
  },
  albumSubTitle: {
    color: '#7C7C7C',
    fontSize: 12,
    marginTop: 4,
    paddingHorizontal: 2,
  },
  artistCarouselRow: {
    flexDirection: 'row',
    paddingLeft: 18,
    paddingRight: 6,
  },
  artistBubbleCard: {
    width: 108,
    marginRight: 16,
    alignItems: 'center',
  },
  artistBubbleImage: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#EDE7E1',
    marginBottom: 10,
  },
  artistBubbleName: {
    color: '#232323',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  artistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  moreButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F2E8DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  artistAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EDE7E1',
    marginRight: 14,
  },
  artistAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFD4AE',
  },
  artistAvatarInitial: {
    color: '#7A3A00',
    fontSize: 24,
    fontWeight: '800',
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
  filteredAlbumsHeader: {
    paddingTop: 10,
    paddingBottom: 12,
  },
  filteredAlbumsTitle: {
    color: '#232323',
    fontSize: 18,
    fontWeight: '800',
  },
  filteredAlbumsMeta: {
    color: '#7C7C7C',
    fontSize: 13,
    marginTop: 4,
  },
  folderGrid: {
    paddingHorizontal: 18,
    paddingBottom: 120,
  },
  downloadSongRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  downloadSongArtwork: {
    width: 66,
    height: 66,
    borderRadius: 16,
    backgroundColor: '#EDE7E1',
    marginRight: 12,
  },
  downloadSongInfo: {
    flex: 1,
    minWidth: 0,
  },
  downloadSongTitle: {
    color: '#1F1F1F',
    fontSize: 16,
    fontWeight: '800',
  },
  downloadSongMeta: {
    color: '#727272',
    fontSize: 13,
    marginTop: 5,
  },
  downloadSongDeleteButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2E8DF',
  },
  downloadSongDeleteIcon: {
    color: '#A43B2A',
    fontSize: 17,
    fontWeight: '800',
  },
  downloadSongPlayButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginLeft: 10,
    backgroundColor: '#FF8A1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadSongPlayIcon: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 1,
  },
  folderCard: {
    backgroundColor: '#FFF8F1',
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 18,
    marginBottom: 12,
  },
  folderIcon: {
    color: '#FF8A1F',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 10,
  },
  folderTitle: {
    color: '#232323',
    fontSize: 17,
    fontWeight: '800',
  },
  folderMeta: {
    color: '#7C7C7C',
    fontSize: 13,
    marginTop: 4,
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
  albumGridCount: {
    color: '#7C7C7C',
    fontSize: 12,
    marginTop: 2,
  },
  songSkeletonWrap: {
    paddingHorizontal: 18,
  },
  songSkeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F7F5F2',
    borderRadius: 12,
    marginBottom: 10,
  },
  songSkeletonArt: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: '#EDE7E1',
  },
  songSkeletonTextWrap: {
    flex: 1,
    marginLeft: 12,
  },
  skeletonBlock: {
    backgroundColor: '#EDE7E1',
  },
  skeletonLine: {
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 70,
    paddingHorizontal: 24,
    marginHorizontal: 18,
    backgroundColor: '#FFF8F1',
    borderRadius: 24,
    paddingVertical: 28,
  },
  emptyTitle: {
    color: '#232323',
    fontSize: 30,
    fontWeight: '800',
    marginBottom: 8,
  },
  emptyText: {
    color: '#7C7C7C',
    fontSize: 15,
    textAlign: 'center',
  },
});

export default HomeScreen;
