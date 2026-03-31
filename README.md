# Lokal Music

Lokal Music is a React Native music player built with Expo and TypeScript for the JioSaavn API assignment. It focuses on smooth playback, synced mini/full player state, queue persistence, offline downloads, and a lightweight mobile UI.

## Demo Scope

This project was built to satisfy the core assignment requirements and includes a few extra library features for usability:

- Home discovery with `Suggested`, `Songs`, `Artists`, `Albums`, and `Downloads`
- Full player with seek, next/previous, shuffle, repeat, and background playback
- Persistent mini player synced with the full player
- Queue management with add, remove, reorder, and restore after restart
- Search using live JioSaavn-compatible API data
- Offline song downloads and offline playback
- Favorites, playlists, recently played, and recent searches
- Language-based discovery and onboarding

## Stack

- React Native `0.81`
- Expo `54`
- TypeScript
- React Navigation v7
- Zustand
- AsyncStorage
- `react-native-track-player`
- Expo FileSystem
- NetInfo

## API

- Base URL: `https://saavn.sumit.co`
- No API key required
- Docs: `https://saavn.sumit.co/docs`

This app uses live API data. No mock data is used.

## Main Features

### Home

- Suggested discovery sections built from live album/category endpoints
- Songs tab with metadata-first loading and pagination on scroll
- Artist and album browsing
- Downloads tab backed by local offline storage
- Pull-to-refresh for manual refresh only

### Search

- Search songs, artists, and albums from live API results
- Recent searches persisted locally
- Search state clears when leaving and re-entering the screen

### Player

- Full-screen player with play/pause, seek, next, previous
- Shuffle and repeat controls
- Download / delete offline song
- Favorite toggle
- Queue access

### Mini Player

- Persistent bottom mini player across tab navigation
- Synced with current track and playback state
- Opens full player on tap

### Queue

- Local queue persistence
- Reorder and remove tracks
- Queue and current index restored on app restart

### Offline

- Download songs for offline listening
- Play downloaded songs with local file URIs
- Offline library persisted locally

## Architecture

### Navigation

- Bottom tabs for main sections:
  - `Home`
  - `Search`
  - `Favorites`
  - `Playlists`
  - `Settings`
- Stack screens for:
  - `Player`
  - `Queue`
  - `AlbumDetails`
  - `Offline`
  - `PlaylistDetails`
  - `AppInfo`
  - `LanguageOnboarding`

### State

Zustand stores are split by responsibility:

- `queueStore`
  - queue order
  - current queue index
  - shuffle/repeat
  - queue persistence
  - TrackPlayer queue sync
- `playerStore`
  - current song
  - play/pause UI state
  - full-player visibility
- `offlineLibraryStore`
  - downloaded songs
  - local file metadata
- `favoritesStore`
  - saved liked songs
- `playlistsStore`
  - user playlists
- `languagePreferencesStore`
  - selected language preferences

### Playback

- Native playback is handled by `react-native-track-player`
- `index.ts` registers the playback service
- `src/utils/trackPlayerService.ts` keeps progress and resume position persisted
- `App.tsx` initializes TrackPlayer, hydrates stores, restores queue, and restores playback progress

## Performance Choices

The app is intentionally optimized around lightweight playback and faster screen response:

- metadata-first loading for songs and albums
- full playable song payload fetched on demand when the user taps play
- Songs tab uses paginated loading on scroll instead of eager large preloads
- Home refresh only happens on manual pull-to-refresh
- stale async requests are ignored or aborted to avoid race conditions
- memoized shared UI like `SongCard`, `MiniPlayer`, and image handling
- virtualized lists with tuned `FlatList` props
- queue updates avoid unnecessary full native queue rebuilds during normal playback

## Reliability Notes

Recent stability work includes:

- safer Home refresh logic
- fewer false redirects to Offline on slow API responses
- app-level error boundary
- user-friendly status banners on major data-loading errors
- playback progress persistence for restoring the last song position

## Project Structure

```text
src/
├── api/
├── components/
│   ├── AppErrorBoundary.tsx
│   ├── AppImage.tsx
│   ├── MiniPlayer.tsx
│   ├── SongCard.tsx
│   └── StatusBanner.tsx
├── constants/
├── navigation/
├── screens/
├── store/
├── types/
└── utils/
```

## Setup

### Requirements

- Node.js
- npm
- Android Studio for Android builds
- Xcode for iOS builds
- Java 17 for Android release builds

### Install

```bash
npm install
```

### Start Development Server

```bash
npm run start
```

### Run on Android

```bash
npm run android
```

### Run on iOS

```bash
npm run ios
```

### Type Check

```bash
npx tsc --noEmit
```

## Build APK

### Debug APK

```bash
cd android
./gradlew assembleDebug
```

Output:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

### Release APK

```bash
cd android
./gradlew assembleRelease
```

Output:

```text
android/app/build/outputs/apk/release/app-release.apk
```

If you need a completely fresh native build:

```bash
cd android
./gradlew clean assembleRelease
```

## Persistence

AsyncStorage is used for lightweight local persistence, including:

- queue state
- playback progress
- recent searches
- recently played songs
- favorites
- playlists
- language preferences
- offline library metadata

## Trade-offs

- The app prioritizes a lightweight client and live API integration over deep offline catalog caching.
- Full song and album detail payloads are fetched on demand instead of being cached aggressively.
- Slow API responses are surfaced as retryable UI errors instead of silently forcing navigation changes.
- Some extra library screens were added beyond the minimum assignment scope to improve usability.

## Current Limitations

- This project depends on a third-party public API, so uptime and response quality can vary.
- Release-readiness for public app-store deployment would still need broader QA, crash reporting, and test coverage.
- Some Expo dependencies remain in the project even if they are not central to runtime behavior.

## Submission Checklist

- GitHub repository
- APK build
- README with setup, architecture, and trade-offs
- Demo video

## Metadata

- App name: `Lokal Music`
- Android package: `com.anonymous.LokalMusic`
- iOS bundle id: `com.anonymous.LokalMusic`

Configured in `app.json`.
