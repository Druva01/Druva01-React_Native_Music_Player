import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

type StatusBannerProps = {
  message: string;
  onDismiss?: () => void;
};

const StatusBanner: React.FC<StatusBannerProps> = ({ message, onDismiss }) => {
  if (!message) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.message}>{message}</Text>
      {onDismiss ? (
        <TouchableOpacity onPress={onDismiss} style={styles.dismissButton} activeOpacity={0.8}>
          <Text style={styles.dismissText}>Dismiss</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 18,
    marginTop: 10,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#FFF0E4',
    borderWidth: 1,
    borderColor: 'rgba(255,138,31,0.2)',
    flexDirection: 'row',
    alignItems: 'center',
  },
  message: {
    flex: 1,
    color: '#7A4513',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  dismissButton: {
    marginLeft: 12,
  },
  dismissText: {
    color: '#FF8A1F',
    fontSize: 12,
    fontWeight: '800',
  },
});

export default memo(StatusBanner);
