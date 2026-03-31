# Lokal Music

Lokal Music is a React Native music player built with Expo and TypeScript for the JioSaavn API assignment. The app focuses on smooth playback, a synced mini/full player experience, queue persistence, offline downloads, and a clean mobile-first UI.

## What The App Includes

- Home with `Suggested`, `Songs`, `Artists`, `Albums`, and `Downloads`
- Full player with seek, next/previous, shuffle, repeat, and background playback
- Persistent mini player synced with the full player
- Search with live JioSaavn-compatible API results
- Queue management with add, remove, reorder, and restore after restart
- Offline downloads and offline playback
- Favorites, playlists, recent searches, and recently played songs
- Language-based onboarding and discovery

## Tech Stack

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
- Docs: `https://saavn.sumit.co/docs`
- No API key required

The app uses live API data and does not rely on mock data.

## Core Screens

### Home

- Suggested discovery sections from live album/category endpoints
- Songs tab with metadata-first loading and pagination on scroll
- Artists and albums browsing
- Downloads tab backed by local offline storage
- Manual pull-to-refresh

### Search

- Live song, artist, and album search
- Recent searches stored locally
- Search state clears when leaving and returning

### Player

- Full-screen player
- Play/pause, seek, previous, next
- Shuffle and repeat
- Queue access
- Add to playlist
- Favorite toggle
- Offline download / delete

### Queue

- Queue persistence
- Reorder and remove songs
- Restore queue and active index after restart

### Library

- Favorites
- Playlists
- Playlist details
- Offline downloads

## Architecture

### Navigation

Bottom tabs:

- `Home`
- `Search`
- `Favorites`
- `Playlists`
- `Settings`

Stack screens:

- `Player`
- `Queue`
- `AlbumDetails`
- `Offline`
- `PlaylistDetails`
- `AppInfo`
- `LanguageOnboarding`

### State Management

The app uses Zustand with stores split by responsibility:

- `queueStore`
  - queue order
  - current index
  - shuffle/repeat
  - queue persistence
  - native TrackPlayer sync
- `playerStore`
  - current song
  - play/pause UI state
  - full player visibility
- `offlineLibraryStore`
  - downloaded songs and local file metadata
- `favoritesStore`
  - liked songs
- `playlistsStore`
  - user playlists
- `languagePreferencesStore`
  - selected language preferences

### Playback

- Playback is powered by `react-native-track-player`
- `index.ts` registers the playback service
- `src/utils/trackPlayerService.ts` persists playback progress
- `App.tsx` sets up the player, hydrates stores, restores queue, and restores playback position

## Performance And UX Choices

The app is intentionally tuned toward lightweight playback and faster UI response:

- metadata-first loading for songs and albums
- full playable song payload fetched on demand when the user taps play
- Songs tab paginates on scroll instead of preloading large lists
- stale async requests are aborted or ignored to avoid race conditions
- Home data no longer auto-refreshes in the background after initial load
- memoized shared components like `SongCard`, `MiniPlayer`, and image handling
- virtualized list rendering with tuned `FlatList` props
- queue transitions avoid unnecessary native queue rebuilds

## Reliability Improvements

Recent hardening work includes:

- safer Home refresh logic
- fewer false redirects to Offline on slow API responses
- playback progress restore for the last played song
- app-level error boundary
- user-friendly status banners for loading and network issues
- cleaner handling of offline/local file playback

## Responsive UI Work

The latest pass also improved layout adaptation for smaller devices and varying safe areas:

- player controls and artwork scale down more cleanly on short screens
- search header and back button spacing are more consistent on narrow devices
- playlists, queue, album details, favorites, settings, and app info use more balanced headers and spacing
- mini player and bottom tab bar are tighter on compact layouts

This makes the app behave more cleanly across a wider range of Android phone sizes. A full “all devices guaranteed” claim would still require broader manual QA across more iPhone/iPad and Android form factors.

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

### Run Android

```bash
npm run android
```

### Run iOS

```bash
npm run ios
```

### Type Check

```bash
npx tsc --noEmit
```

## APK Build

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

If you need a fully fresh native build:

```bash
cd android
./gradlew clean assembleRelease
```

## Persistence

AsyncStorage is used for lightweight persistence, including:

- queue state
- playback progress
- recent searches
- recently played songs
- favorites
- playlists
- language preferences
- offline library metadata

## Trade-offs

- The app prioritizes a lightweight client and live API integration over aggressive deep caching.
- Full song and album detail payloads are fetched on demand instead of being retained broadly.
- Slow API responses are surfaced as retryable UI issues instead of silently forcing navigation changes.
- A few extra screens and library features were added beyond the minimum assignment scope for usability.

## Current Limitations

- The app depends on a third-party public API, so results and response times can vary.
- It is polished for phone-sized devices first; full multi-device QA would still be needed for a stronger production-readiness claim.
- Some Expo dependencies remain in the repo even if they are not central to the runtime feature set.

## Metadata

- App name: `Lokal Music`
- Android package: `com.anonymous.LokalMusic`
- iOS bundle id: `com.anonymous.LokalMusic`

Configured in `app.json`.
