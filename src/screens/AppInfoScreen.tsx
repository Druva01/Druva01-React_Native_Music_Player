import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/RootNavigator';

type NavProp = StackNavigationProp<RootStackParamList, 'AppInfo'>;

const AppInfoScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { width } = useWindowDimensions();
  const isCompact = width < 380;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.headerIconButton}
          onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
        >
          <Text style={[styles.backIcon, isCompact && styles.backIconCompact]}>←</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isCompact && styles.headerTitleCompact]}>App Info</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.card}>
        <Text style={[styles.appName, isCompact && styles.appNameCompact]}>Lokal Music</Text>
        <Text style={styles.version}>Version 1.0.0</Text>
        <Text style={styles.infoLine}>Built with React Native + Expo</Text>
        <Text style={styles.infoLine}>Playback powered by react-native-track-player</Text>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F5F2',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
  },
  backIcon: {
    color: '#232323',
    fontSize: 30,
    fontWeight: '700',
  },
  backIconCompact: {
    fontSize: 24,
  },
  headerIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#232323',
    fontSize: 24,
    fontWeight: '800',
  },
  headerTitleCompact: {
    fontSize: 22,
  },
  headerSpacer: {
    width: 34,
  },
  card: {
    marginHorizontal: 18,
    marginTop: 12,
    backgroundColor: '#FFF8F1',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  appName: {
    color: '#232323',
    fontSize: 24,
    fontWeight: '800',
  },
  appNameCompact: {
    fontSize: 22,
  },
  version: {
    color: '#7A7A7A',
    fontSize: 14,
    marginTop: 4,
    marginBottom: 14,
  },
  infoLine: {
    color: '#5E5E5E',
    fontSize: 14,
    marginBottom: 8,
  },
});

export default AppInfoScreen;
