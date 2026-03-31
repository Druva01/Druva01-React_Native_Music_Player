import React, { memo } from 'react';
import {
  Image,
  ImageResizeMode,
  ImageStyle,
  StyleProp,
  View,
} from 'react-native';
import { getBestImageUrl, MediaImage, normalizeMediaUrl } from '../utils/media';

type AppImageProps = {
  images?: MediaImage[];
  uri?: string;
  style: StyleProp<ImageStyle>;
  preferredQualities?: string[];
  resizeMode?: ImageResizeMode;
};

const AppImage: React.FC<AppImageProps> = ({
  images,
  uri,
  style,
  preferredQualities,
  resizeMode = 'cover',
}) => {
  const sourceUri = uri
    ? normalizeMediaUrl(uri)
    : getBestImageUrl(images, preferredQualities);

  if (!sourceUri) {
    return <View style={style} />;
  }

  return <Image source={{ uri: sourceUri }} style={style} resizeMode={resizeMode} />;
};

export default memo(AppImage);
