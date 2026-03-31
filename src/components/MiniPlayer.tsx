import React, { memo } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { usePlayerStore } from '../store/playerStore';
import { RootStackParamList } from '../navigation/RootNavigator';
import TrackPlayer, { usePlaybackState, State } from 'react-native-track-player';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const MiniPlayer: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const currentSong = usePlayerStore((state) => state.currentSong);
  const playbackState = usePlaybackState();
  const isPlaying = playbackState.state === State.Playing;

  if (!currentSong) return null;

  const imageUrl =
    currentSong.image?.find((img) => img.quality === '150x150')?.url ??
    currentSong.image?.find((img) => img.quality === '150x150')?.link ??
    currentSong.image?.[0]?.url ??
    currentSong.image?.[0]?.link;

  const artistText =
    currentSong.artists?.primary?.map((a) => a.name).join(', ') || 'Unknown Artist';

  const handlePlayPause = async () => {
    if (isPlaying) {
      await TrackPlayer.pause();
    } else {
      await TrackPlayer.play();
    }
  };

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => navigation.navigate('Player')}
      activeOpacity={0.92}
    >
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={styles.image} />
      ) : (
        <View style={styles.image} />
      )}
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {sanitizeSongTitle(currentSong.name)}
        </Text>
        <Text style={styles.artist} numberOfLines={1}>
          {artistText}
        </Text>
      </View>
      <TouchableOpacity style={styles.button} onPress={handlePlayPause}>
        <Text style={styles.buttonText}>{isPlaying ? '❚❚' : '▶'}</Text>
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
  image: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F0E7DD',
  },
  info: {
    flex: 1,
    marginLeft: 12,
  },
  name: {
    color: '#232323',
    fontSize: 14,
    fontWeight: '800',
  },
  artist: {
    color: '#7B7B7B',
    fontSize: 12,
    marginTop: 3,
  },
  button: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF8A1F',
  },
  buttonText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '800',
  },
});

export default memo(MiniPlayer);
