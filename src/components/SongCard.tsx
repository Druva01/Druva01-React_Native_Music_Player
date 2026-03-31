import React, { memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import AppImage from './AppImage';
import { SearchSong } from '../types';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

interface SongCardProps {
  song: SearchSong;
  onPress: (song: SearchSong) => void;
  isStarting?: boolean;
}

const SongCard: React.FC<SongCardProps> = ({ song, onPress, isStarting = false }) => {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress(song)}
      activeOpacity={0.88}
    >
      <AppImage images={song.image} style={styles.image} preferredQualities={['150x150']} />
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {sanitizeSongTitle(song.name)}
        </Text>
        <Text style={styles.artist} numberOfLines={1}>
          {isStarting ? 'Starting playback...' : song.primaryArtists}
        </Text>
      </View>
      <TouchableOpacity style={styles.playButton} onPress={() => onPress(song)}>
        <Text style={styles.playButtonText}>{isStarting ? '...' : '▶'}</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#FFF8F1',
    borderRadius: 20,
  },
  image: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#F0E7DD',
  },
  info: {
    flex: 1,
    marginLeft: 12,
  },
  name: {
    color: '#232323',
    fontSize: 15,
    fontWeight: '800',
  },
  artist: {
    color: '#7B7B7B',
    fontSize: 13,
    marginTop: 4,
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FF8A1F',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  playButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 1,
  },
});

export default memo(
  SongCard,
  (prevProps, nextProps) =>
    prevProps.song.id === nextProps.song.id &&
    prevProps.isStarting === nextProps.isStarting &&
    prevProps.song.name === nextProps.song.name &&
    prevProps.song.primaryArtists === nextProps.song.primaryArtists &&
    prevProps.song.image?.[0]?.url === nextProps.song.image?.[0]?.url &&
    prevProps.song.image?.[0]?.link === nextProps.song.image?.[0]?.link
);
