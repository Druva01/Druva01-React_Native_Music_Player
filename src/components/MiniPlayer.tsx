import React, { memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import AppImage from './AppImage';
import { usePlayerStore } from '../store/playerStore';
import { RootStackParamList } from '../navigation/RootNavigator';
import TrackPlayer, { usePlaybackState, State } from 'react-native-track-player';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';
import { getArtistsText } from '../utils/media';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const MiniPlayer: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { width } = useWindowDimensions();
  const currentSong = usePlayerStore((state) => state.currentSong);
  const playbackState = usePlaybackState();
  const isPlaying = playbackState.state === State.Playing;

  if (!currentSong) return null;

  const artistText = getArtistsText(currentSong.artists?.primary);
  const isCompact = width < 380;

  const handlePlayPause = async () => {
    if (isPlaying) {
      await TrackPlayer.pause();
    } else {
      await TrackPlayer.play();
    }
  };

  return (
    <TouchableOpacity
      style={[styles.container, isCompact && styles.containerCompact]}
      onPress={() => navigation.navigate('Player')}
      activeOpacity={0.92}
    >
      <AppImage
        images={currentSong.image}
        style={[styles.image, isCompact && styles.imageCompact]}
        preferredQualities={['150x150']}
      />
      <View style={styles.info}>
        <Text style={[styles.name, isCompact && styles.nameCompact]} numberOfLines={1}>
          {sanitizeSongTitle(currentSong.name)}
        </Text>
        <Text style={[styles.artist, isCompact && styles.artistCompact]} numberOfLines={1}>
          {artistText}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.button, isCompact && styles.buttonCompact]}
        onPress={handlePlayPause}
      >
        <Text style={[styles.buttonText, isCompact && styles.buttonTextCompact]}>
          {isPlaying ? '❚❚' : '▶'}
        </Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8F1',
    marginHorizontal: 12,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 22,
    shadowColor: '#D66A00',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  containerCompact: {
    marginHorizontal: 10,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 20,
  },
  image: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F0E7DD',
  },
  imageCompact: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  info: {
    flex: 1,
    marginLeft: 12,
    minWidth: 0,
  },
  name: {
    color: '#232323',
    fontSize: 14,
    fontWeight: '800',
  },
  nameCompact: {
    fontSize: 13,
  },
  artist: {
    color: '#7B7B7B',
    fontSize: 12,
    marginTop: 3,
  },
  artistCompact: {
    fontSize: 11,
    marginTop: 2,
  },
  button: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF8A1F',
  },
  buttonCompact: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  buttonText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  buttonTextCompact: {
    fontSize: 14,
  },
});

export default memo(MiniPlayer);
