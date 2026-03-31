import AsyncStorage from '@react-native-async-storage/async-storage';
import TrackPlayer, { Event } from 'react-native-track-player';

const PLAYBACK_PROGRESS_KEY = 'lokal_music_playback_progress_v1';

const persistPlaybackProgress = async () => {
  try {
    const activeTrack = await TrackPlayer.getActiveTrack();
    if (!activeTrack?.id) {
      return;
    }

    const progress = await TrackPlayer.getProgress();
    await AsyncStorage.setItem(
      PLAYBACK_PROGRESS_KEY,
      JSON.stringify({
        trackId: activeTrack.id,
        position: progress.position ?? 0,
      })
    );
  } catch {
    // ignore background persistence failures
  }
};

module.exports = async function () {
  TrackPlayer.addEventListener(Event.RemotePause, () => {
    void persistPlaybackProgress();
    TrackPlayer.pause();
  });

  TrackPlayer.addEventListener(Event.RemotePlay, () => {
    TrackPlayer.play();
  });

  TrackPlayer.addEventListener(Event.RemoteNext, () => {
    TrackPlayer.skipToNext();
  });

  TrackPlayer.addEventListener(Event.RemotePrevious, () => {
    TrackPlayer.skipToPrevious();
  });

  TrackPlayer.addEventListener(Event.RemoteStop, () => {
    void persistPlaybackProgress();
    TrackPlayer.stop();
  });

  TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, () => {
    void persistPlaybackProgress();
  });

  TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, () => {
    void persistPlaybackProgress();
  });
};
