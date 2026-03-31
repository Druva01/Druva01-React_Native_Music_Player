import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useNavigation,
  useRoute,
  RouteProp,
  useFocusEffect,
} from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { MUSIC_LANGUAGES } from '../constants/languages';
import { useLanguagePreferencesStore } from '../store/languagePreferencesStore';
import { RootStackParamList } from '../navigation/RootNavigator';

type NavProp = StackNavigationProp<RootStackParamList, 'LanguageOnboarding'>;
type RouteProps = RouteProp<RootStackParamList, 'LanguageOnboarding'>;

const LanguageOnboardingScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RouteProps>();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isCompact = width < 380;
  const fromHome = route.params?.fromHome ?? false;

  const preferredLanguageIds = useLanguagePreferencesStore(
    (s) => s.preferredLanguageIds
  );
  const setPreferredLanguages = useLanguagePreferencesStore(
    (s) => s.setPreferredLanguages
  );

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(preferredLanguageIds.length ? preferredLanguageIds : [])
  );

  useFocusEffect(
    useCallback(() => {
      if (fromHome) {
        setSelected(new Set(preferredLanguageIds));
      }
    }, [fromHome, preferredLanguageIds])
  );

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleContinue = async () => {
    const ids = Array.from(selected);
    if (!ids.length) {
      return;
    }
    await setPreferredLanguages(ids);
    if (fromHome) {
      navigation.goBack();
    } else {
      navigation.replace('MainTabs', { screen: 'Home' });
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingHorizontal: isCompact ? 16 : 20, paddingBottom: 24 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, isCompact && styles.titleCompact]}>What do you listen to?</Text>
        <Text style={styles.subtitle}>
          Pick one or more languages. We will show latest songs and albums for
          your choices. You can change this anytime from Home.
        </Text>

        <View style={styles.chipWrap}>
          {MUSIC_LANGUAGES.map((lang) => {
            const active = selected.has(lang.id);
            return (
              <TouchableOpacity
                key={lang.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => toggle(lang.id)}
                activeOpacity={0.85}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {lang.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[
            styles.continueBtn,
            selected.size === 0 && styles.continueBtnDisabled,
          ]}
          onPress={handleContinue}
          disabled={selected.size === 0}
          activeOpacity={0.9}
        >
          <Text style={styles.continueText}>
            {fromHome ? 'Save' : 'Continue'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  title: {
    color: '#000000',
    fontSize: 26,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 10,
  },
  titleCompact: {
    fontSize: 24,
  },
  subtitle: {
    color: 'rgba(0,0,0,0.7)',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#000000',
    marginRight: 10,
    marginBottom: 10,
  },
  chipActive: {
    backgroundColor: '#000000',
    borderColor: '#000000',
  },
  chipText: {
    color: '#000000',
    fontSize: 15,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.12)',
  },
  continueBtn: {
    backgroundColor: '#000000',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  continueBtnDisabled: {
    opacity: 0.4,
  },
  continueText: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
  },
});

export default LanguageOnboardingScreen;
