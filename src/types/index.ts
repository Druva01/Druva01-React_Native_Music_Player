export interface Image {
  quality: string;
  url?: string;
  link?: string;
}

export interface DownloadUrl {
  quality: string;
  url?: string;
  link?: string;
}

export interface Artist {
  id: string;
  name: string;
}

export interface Album {
  id: string;
  name: string;
  year?: string | number | null;
  image?: Image[];
  artists?: {
    primary?: Artist[];
  };
}

export interface Song {
  id: string;
  name: string;
  duration: number;
  language: string;
  album: Album;
  artists: {
    primary: Artist[];
  };
  image: Image[];
  downloadUrl: DownloadUrl[];
  /** When set, playback uses this local file URI (offline). */
  offlineLocalUri?: string;
}

export interface OfflineLibraryEntry {
  id: string;
  localUri: string;
  name: string;
  artist: string;
  artworkUrl?: string;
  downloadedAt: number;
}

export interface SearchSong {
  id: string;
  name: string;
  duration: string;
  album: {
    id: string;
    name: string;
    url: string;
  };
  primaryArtists: string;
  image: {
    quality: string;
    link?: string;
    url?: string;
  }[];
  downloadUrl: {
    quality: string;
    link?: string;
    url?: string;
  }[];
}

export interface SearchResponse {
  status: string;
  data: {
    results: SearchSong[];
    total: number;
    start: number;
  };
}

export interface SongResponse {
  success: boolean;
  data: Song[];
}

export interface AlbumSearchItem {
  id: string;
  name: string;
  year?: string;
  image: Image[];
  primaryArtists?: string;
}