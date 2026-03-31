import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { RootTabScreenNavigationProp } from '../navigation/RootNavigator';

type NavProp = RootTabScreenNavigationProp<'Settings'>;

const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const { width } = useWindowDimensions();
  const isCompact = width < 380;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.headerIconButton} onPress={() => navigation.navigate('Home')}>
          <Text style={[styles.backIcon, isCompact && styles.backIconCompact]}>←</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isCompact && styles.headerTitleCompact]}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.content}>
        <TouchableOpacity
          style={styles.settingsButton}
          activeOpacity={0.88}
          onPress={() => navigation.navigate('LanguageOnboarding', { fromHome: true })}
        >
          <Text style={styles.settingsButtonText}>Language Preferences</Text>
          <Text style={styles.settingsChevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingsButton}
          activeOpacity={0.88}
          onPress={() => navigation.navigate('AppInfo')}
        >
          <Text style={styles.settingsButtonText}>App Info</Text>
          <Text style={styles.settingsChevron}>›</Text>
        </TouchableOpacity>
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
  content: {
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF8F1',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 10,
  },
  settingsButtonText: {
    color: '#232323',
    fontSize: 17,
    fontWeight: '700',
  },
  settingsChevron: {
    color: '#232323',
    fontSize: 28,
    fontWeight: '500',
  },
});

export default SettingsScreen;
