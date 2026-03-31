import type { OfflineLibraryEntry, Song } from '../types';

export function songFromOfflineEntry(entry: OfflineLibraryEntry): Song {
  const artwork = entry.artworkUrl
    ? [{ quality: '500x500', url: entry.artworkUrl }]
    : [];

  return {
    id: entry.id,
    name: entry.name,
    duration: 0,
    language: '',
    album: { id: 'offline', name: 'Offline' },
    artists: {
      primary: entry.artist
        ? [{ id: '0', name: entry.artist }]
        : [{ id: '0', name: 'Unknown Artist' }],
    },
    image: artwork,
    downloadUrl: [{ quality: '320kbps', url: entry.localUri }],
    offlineLocalUri: entry.localUri,
  };
}
