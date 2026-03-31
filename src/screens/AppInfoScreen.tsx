import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/RootNavigator';

type NavProp = StackNavigationProp<RootStackParamList, 'AppInfo'>;

const AppInfoScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>App Info</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.card}>
        <Text style={styles.appName}>Lokal Music</Text>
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
  headerTitle: {
    color: '#232323',
    fontSize: 24,
    fontWeight: '800',
  },
  headerSpacer: {
    width: 28,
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
