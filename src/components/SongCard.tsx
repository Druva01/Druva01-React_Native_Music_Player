import React, { memo } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SearchSong } from '../types';
import { sanitizeSongTitle } from '../utils/sanitizeSongTitle';

interface SongCardProps {
  song: SearchSong;
  onPress: (song: SearchSong) => void;
}

const SongCard: React.FC<SongCardProps> = ({ song, onPress }) => {
  const preferredImage = song.image?.find((img) => img.quality === '150x150');
  const imageUrl = preferredImage?.link ?? preferredImage?.url ?? song.image?.[0]?.link ?? song.image?.[0]?.url;

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress(song)}
      activeOpacity={0.88}
    >
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={styles.image} />
      ) : (
        <View style={styles.image} />
      )}
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {sanitizeSongTitle(song.name)}
        </Text>
        <Text style={styles.artist} numberOfLines={1}>
          {song.primaryArtists}
        </Text>
      </View>
      <TouchableOpacity style={styles.playButton} onPress={() => onPress(song)}>
        <Text style={styles.playButtonText}>▶</Text>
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
    prevProps.song.name === nextProps.song.name &&
    prevProps.song.primaryArtists === nextProps.song.primaryArtists &&
    prevProps.song.image?.[0]?.url === nextProps.song.image?.[0]?.url &&
    prevProps.song.image?.[0]?.link === nextProps.song.image?.[0]?.link
);
