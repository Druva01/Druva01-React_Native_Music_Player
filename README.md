# Lokal Music

Lokal Music is a React Native music player built with Expo and TypeScript. It streams live music metadata from the JioSaavn-compatible API at `https://saavn.sumit.co`, supports queue-based playback with `react-native-track-player`, and includes offline downloads, favorites, playlists, recent history, and a persistent mini player.

## Highlights

- Live search and discovery using real API data
- Full player with play/pause, next/previous, seek, shuffle, and repeat
- Persistent mini player shared across the main tab flow
- Queue management with persistence across app restarts
- Offline downloads with local playback support
- Favorites and custom playlists
- Recently played songs and recent search history
- Language preference onboarding for localized discovery
- Bottom-tab main navigation with stack screens for details/player flows

## Tech Stack

- React Native `0.81`
- Expo `54`
- TypeScript
- React Navigation (`@react-navigation/native`, bottom tabs, stack)
- Zustand for app state
- AsyncStorage for persistence
- `react-native-track-player` for playback and background audio
- Expo FileSystem for offline download storage
- NetInfo for offline/online behavior

## Project Structure

```text
src/
├── api/                       # API client and result normalization
├── components/
│   ├── MiniPlayer.tsx
│   └── SongCard.tsx
├── constants/
│   └── languages.ts
├── navigation/
│   └── RootNavigator.tsx
├── screens/
│   ├── HomeScreen.tsx
│   ├── SearchScreen.tsx
│   ├── PlayerScreen.tsx
│   ├── QueueScreen.tsx
│   ├── OfflineSongsScreen.tsx
│   ├── FavoritesScreen.tsx
│   ├── PlaylistsScreen.tsx
│   ├── PlaylistDetailsScreen.tsx
│   ├── AlbumDetailsScreen.tsx
│   ├── SettingsScreen.tsx
│   ├── AppInfoScreen.tsx
│   └── LanguageOnboardingScreen.tsx
├── store/
│   ├── playerStore.ts
│   ├── queueStore.ts
│   ├── offlineLibraryStore.ts
│   ├── favoritesStore.ts
│   ├── playlistsStore.ts
│   └── languagePreferencesStore.ts
├── types/
│   └── index.ts
└── utils/
    ├── networkStatus.ts
    ├── offlineSong.ts
    ├── sanitizeSongTitle.ts
    └── trackPlayerService.ts
```

## Main App Flow

### Home

- Suggested discovery sections
- Songs, Artists, Albums, and Downloads tabs
- Local language-aware browsing
- Offline downloads entry point

### Search

- Search songs using live API data
- Recent searches are persisted
- Search screen resets current query/results when you leave and return

### Player

- Full-screen player
- Seek bar with drag support
- Shuffle and repeat
- Queue access
- Add to playlist
- Favorite / unfavorite
- Offline download / delete download

### Queue

- Persisted queue
- Reorder tracks
- Remove tracks
- Resume queue state after restart

### Library

- Favorites screen
- Playlists screen and playlist details
- Offline downloads screen

## Playback Architecture

- `queueStore` is the playback source of truth for queue order, current index, shuffle, repeat, and queue persistence.
- `playerStore` tracks UI-facing player state such as current song, play state, and whether the full player is open.
- `TrackPlayer` drives actual playback and remote controls.
- `App.tsx` listens to `PlaybackState` and `PlaybackActiveTrackChanged` to keep Zustand stores synchronized with the native player.

## Offline Playback

- Downloads are stored locally with Expo FileSystem.
- Downloaded song metadata is stored in `offlineLibraryStore`.
- Offline entries are converted to playable `Song` objects using local file URIs.
- Offline songs can be played without network connectivity from the downloads flow.

## Persistence

The app uses AsyncStorage for lightweight persistence.

Stored keys:

- `lokal_music_queue_v1`
- `lokal_music_recently_played_songs_v1`
- `lokal_music_recent_searches_v1`
- `lokal_music_offline_library_v1`

Language preferences, favorites, and playlists are also persisted through their respective stores.

## Performance Notes

Recent optimizations in the app include:

- Proper bottom-tab navigation for main sections
- Reduced rerenders in player- and queue-related screens
- Memoized shared list components
- More virtualized list rendering in heavy Home screen sections
- Smoother queue transitions by avoiding unnecessary native queue rebuilds on normal track skips

## Setup

### Requirements

- Node.js
- npm
- Android Studio for Android builds
- Xcode for iOS builds

### Install

```bash
npm install
```

### Start Expo

```bash
npm run start
```

### Run Android

```bash
npm run android
```

### Run iOS

```bash
npm run ios
```

### Run Web

```bash
npm run web
```

## Native Playback Service

- Entry point: [index.ts](/Users/druvahp/LokalMusic/index.ts)
- Remote handler: [src/utils/trackPlayerService.ts](/Users/druvahp/LokalMusic/src/utils/trackPlayerService.ts)

This is what allows background playback and remote media actions such as play, pause, next, previous, and stop.

## App Metadata

- App name: `Lokal Music`
- Package / bundle id: `com.anonymous.LokalMusic`
- Orientation: portrait

Configured in [app.json](/Users/druvahp/LokalMusic/app.json).

## Notes

- This app uses a live API, so search/discovery results depend on current API availability.
- Offline playback depends on successful local file download and retained storage permissions/environment.
- The app is currently optimized for a light-theme, mobile-first experience.
