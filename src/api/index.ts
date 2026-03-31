import { Album, AlbumSearchItem, SearchSong, Song } from '../types';

type RequestOptions = {
  signal?: AbortSignal;
};
const REQUEST_TIMEOUT_MS = 12000;

const BASE_URL = 'https://saavn.sumit.co';

/** True when `fetch` failed before a response (offline, DNS, etc.). */
export const isNetworkFailure = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('network error')
  );
};

const fetchJson = async <T>(url: string, options?: RequestOptions): Promise<T> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const externalSignal = options?.signal;

  const handleExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
    }
  }

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (controller.signal.aborted && !(externalSignal?.aborted)) {
      throw new Error('Request timeout');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', handleExternalAbort);
    }
  }
};

type RawAlbumSearchResult = {
  id: string;
  name: string;
  year?: string | number | null;
  image?: Array<{ quality?: string; url?: string; link?: string }>;
  primaryArtists?: string;
  artists?: {
    primary?: Array<{ name?: string }>;
  };
};

const normalizeAlbumSearchResult = (album: RawAlbumSearchResult): AlbumSearchItem => ({
  id: album.id,
  name: album.name,
  year:
    album.year === undefined || album.year === null
      ? ''
      : String(album.year),
  image:
    (album.image ?? []).map((img) => ({
      quality: img.quality ?? '500x500',
      url: img.url,
      link: img.link,
    })) ?? [],
  primaryArtists:
    album.primaryArtists ||
    album.artists?.primary?.map((artist) => artist.name).filter(Boolean).join(', ') ||
    '',
});

export const searchSongs = async (
  query: string,
  page: number = 1,
  languageIds?: string[],
  options?: RequestOptions
) => {
  const langSegment = languageIds?.length
    ? ` ${languageQuerySegment(languageIds)}`
    : '';
  return fetchJson<{
    success: boolean;
    data: {
      total: number;
      start: number;
      results: SearchSong[];
    };
  }>(
    `${BASE_URL}/api/search/songs?query=${encodeURIComponent(
      `${query}${langSegment}`
    )}&page=${page}&limit=20`
  , options);
};

export const getSongById = async (id: string, options?: RequestOptions) => {
  return fetchJson<{ success: boolean; data: Song[] }>(`${BASE_URL}/api/songs/${id}`, options);
};

export const getSongByIdCached = async (id: string, options?: RequestOptions) => {
  // Keep detail fetches uncached so we only retain lightweight metadata elsewhere.
  return getSongById(id, options);
};

export const getAlbumById = async (id: string, options?: RequestOptions) => {
  return fetchJson<{ success: boolean; data: Album & { songs?: Song[] } }>(
    `${BASE_URL}/api/albums?id=${id}`,
    options
  );
};

export const getAlbumByIdCached = async (id: string, options?: RequestOptions) => {
  // Album detail responses can be large; avoid caching full payloads in memory.
  return getAlbumById(id, options);
};

export const getSongSuggestions = async (id: string) => {
  return fetchJson(`${BASE_URL}/api/songs/${id}/suggestions`);
};

export const getArtistSongs = async (id: string) => {
  return fetchJson(`${BASE_URL}/api/artists/${id}/songs`);
};

/** Build search query segment from preferred language ids (e.g. hindi tamil). */
const languageQuerySegment = (languageIds: string[]) => {
  const cleaned = languageIds.map((id) => id.trim().toLowerCase()).filter(Boolean);
  if (!cleaned.length) {
    return 'hindi english';
  }
  return cleaned.join(' ');
};

export const getLatestSongs = async (languageIds: string[]) => {
  const year = new Date().getFullYear();
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: {
      total: number;
      results: SearchSong[];
    };
  }>(
    `${BASE_URL}/api/search/songs?query=${encodeURIComponent(
      `${year} latest ${lang} songs`
    )}&page=1&limit=20`
  );
  return response.data.results;
};

export const getLatestAlbums = async (
  languageIds: string[],
  page: number = 1,
  options?: RequestOptions
) => {
  const year = new Date().getFullYear();
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: {
      total: number;
      results: AlbumSearchItem[];
    };
  }>(
    `${BASE_URL}/api/search/albums?query=${encodeURIComponent(
      `${year} new ${lang} albums`
    )}&page=${page}&limit=12`
  , options);
  return response.data.results.map(normalizeAlbumSearchResult);
};

const SONG_LIMIT = 20;
const ALBUM_LIMIT = 12;

export const getMostLikedAlbums = async (
  languageIds: string[],
  page: number = 1,
  options?: RequestOptions
) => {
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: { total: number; results: AlbumSearchItem[] };
  }>(
    `${BASE_URL}/api/search/albums?query=${encodeURIComponent(
      `most liked ${lang} albums`
    )}&page=${page}&limit=${ALBUM_LIMIT}`
  , options);
  return response.data.results.map(normalizeAlbumSearchResult);
};

export const getTrendingAlbums = async (
  languageIds: string[],
  page: number = 1,
  options?: RequestOptions
) => {
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: { total: number; results: AlbumSearchItem[] };
  }>(
    `${BASE_URL}/api/search/albums?query=${encodeURIComponent(
      `trending ${lang} albums`
    )}&page=${page}&limit=${ALBUM_LIMIT}`
  , options);
  return response.data.results.map(normalizeAlbumSearchResult);
};

export const getOldAlbums = async (
  languageIds: string[],
  page: number = 1,
  options?: RequestOptions
) => {
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: { total: number; results: AlbumSearchItem[] };
  }>(
    `${BASE_URL}/api/search/albums?query=${encodeURIComponent(
      `old ${lang} albums`
    )}&page=${page}&limit=${ALBUM_LIMIT}`
  , options);
  return response.data.results.map(normalizeAlbumSearchResult);
};

export const getMostLikedSongs = async (
  languageIds: string[],
  page: number = 1
) => {
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: { total: number; results: SearchSong[] };
  }>(
    `${BASE_URL}/api/search/songs?query=${encodeURIComponent(
      `most liked ${lang} songs`
    )}&page=${page}&limit=${SONG_LIMIT}`
  );
  return response.data.results;
};

export const getTrendingSongs = async (
  languageIds: string[],
  page: number = 1
) => {
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: { total: number; results: SearchSong[] };
  }>(
    `${BASE_URL}/api/search/songs?query=${encodeURIComponent(
      `trending ${lang} songs`
    )}&page=${page}&limit=${SONG_LIMIT}`
  );
  return response.data.results;
};

export const getOldSongs = async (
  languageIds: string[],
  page: number = 1
) => {
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: { total: number; results: SearchSong[] };
  }>(
    `${BASE_URL}/api/search/songs?query=${encodeURIComponent(
      `old ${lang} songs`
    )}&page=${page}&limit=${SONG_LIMIT}`
  );
  return response.data.results;
};

export const getCategoryAlbums = async (
  languageIds: string[],
  categoryPhrase: string,
  page: number = 1,
  options?: RequestOptions
) => {
  const lang = languageQuerySegment(languageIds);
  const response = await fetchJson<{
    success: boolean;
    data: { total: number; results: AlbumSearchItem[] };
  }>(
    `${BASE_URL}/api/search/albums?query=${encodeURIComponent(
      `${categoryPhrase} ${lang} albums`
    )}&page=${page}&limit=${ALBUM_LIMIT}`
  , options);
  return response.data.results.map(normalizeAlbumSearchResult);
};

export const searchAlbums = async (
  query: string,
  page: number = 1,
  languageIds?: string[],
  options?: RequestOptions
) => {
  const langSegment = languageIds?.length
    ? ` ${languageQuerySegment(languageIds)}`
    : '';
  const response = await fetchJson<{
    success: boolean;
    data: {
      total: number;
      start: number;
      results: RawAlbumSearchResult[];
    };
  }>(
    `${BASE_URL}/api/search/albums?query=${encodeURIComponent(
      `${query}${langSegment}`
    )}&page=${page}&limit=${ALBUM_LIMIT}`
  , options);
  return {
    ...response,
    data: {
      ...response.data,
      results: response.data.results.map(normalizeAlbumSearchResult),
    },
  };
};

export const searchArtists = async (
  query: string,
  page: number = 1,
  options?: RequestOptions
) => {
  return fetchJson<{
    success: boolean;
    data: {
      total: number;
      start: number;
      results: Array<{
        id: string;
        name: string;
        image?: Array<{ quality?: string; url?: string; link?: string }>;
      }>;
    };
  }>(
    `${BASE_URL}/api/search/artists?query=${encodeURIComponent(query)}&page=${page}&limit=20`,
    options
  );
};
