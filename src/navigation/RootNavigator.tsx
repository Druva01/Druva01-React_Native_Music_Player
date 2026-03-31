import React, { useEffect } from 'react';
import {
  NavigationContainer,
  NavigatorScreenParams,
  useNavigationContainerRef,
  CompositeNavigationProp,
} from '@react-navigation/native';
import type { NavigationState } from '@react-navigation/native';
import {
  createStackNavigator,
  TransitionPresets,
  StackNavigationOptions,
  CardStyleInterpolators,
  StackNavigationProp,
} from '@react-navigation/stack';
import {
  BottomTabBarProps,
  BottomTabNavigationProp,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HomeScreen from '../screens/HomeScreen';
import PlayerScreen from '../screens/PlayerScreen';
import QueueScreen from '../screens/QueueScreen';
import OfflineSongsScreen from '../screens/OfflineSongsScreen';
import LanguageOnboardingScreen from '../screens/LanguageOnboardingScreen';
import AlbumDetailsScreen from '../screens/AlbumDetailsScreen';
import SearchScreen from '../screens/SearchScreen';
import FavoritesScreen from '../screens/FavoritesScreen';
import PlaylistsScreen from '../screens/PlaylistsScreen';
import PlaylistDetailsScreen from '../screens/PlaylistDetailsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import AppInfoScreen from '../screens/AppInfoScreen';
import MiniPlayer from '../components/MiniPlayer';
import { usePlayerStore } from '../store/playerStore';
import { useLanguagePreferencesStore } from '../store/languagePreferencesStore';
import { AlbumSearchItem, Song } from '../types';

export type RootTabParamList = {
  Home: undefined;
  Search: undefined;
  Favorites: undefined;
  Playlists: { pendingSong?: Song } | undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  LanguageOnboarding: { fromHome?: boolean } | undefined;
  MainTabs: NavigatorScreenParams<RootTabParamList> | undefined;
  PlaylistDetails: { playlistId: string };
  AppInfo: undefined;
  Offline: undefined;
  Player: undefined;
  Queue: undefined;
  AlbumDetails: { album: AlbumSearchItem };
};

export type RootTabScreenNavigationProp<
  RouteName extends keyof RootTabParamList,
> = CompositeNavigationProp<
  BottomTabNavigationProp<RootTabParamList, RouteName>,
  StackNavigationProp<RootStackParamList>
>;

const Stack = createStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<RootTabParamList>();

const TAB_ITEMS: Array<{
  name: keyof RootTabParamList;
  icon: string;
  label: string;
}> = [
  { name: 'Home', icon: '⌂', label: 'Home' },
  { name: 'Search', icon: '⌕', label: 'Search' },
  { name: 'Favorites', icon: '♡', label: 'Favorites' },
  { name: 'Playlists', icon: '☰', label: 'Playlists' },
  { name: 'Settings', icon: '⚙', label: 'Settings' },
];

const getActiveLeafRouteName = (
  state: NavigationState | undefined
): string | undefined => {
  if (!state?.routes?.length) {
    return undefined;
  }

  const route = state.routes[state.index];
  const childState = route.state as NavigationState | undefined;

  if (childState) {
    return getActiveLeafRouteName(childState);
  }

  return route.name;
};

const MainTabBar = ({ state, navigation }: BottomTabBarProps) => {
  const insets = useSafeAreaInsets();
  const currentSong = usePlayerStore((store) => store.currentSong);
  const isPlayerScreenOpen = usePlayerStore((store) => store.isPlayerScreenOpen);

  return (
    <View
      style={[
        styles.tabBarShell,
        { paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      {currentSong && !isPlayerScreenOpen ? <MiniPlayer /> : null}
      <View style={styles.bottomDock}>
        {TAB_ITEMS.map((item) => {
          const routeIndex = state.routes.findIndex((route) => route.name === item.name);
          if (routeIndex < 0) {
            return null;
          }

          const route = state.routes[routeIndex];
          const focused = state.index === routeIndex;

          return (
            <TouchableOpacity
              key={item.name}
              style={styles.bottomDockItem}
              onPress={() => navigation.navigate(route.name, route.params)}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.bottomDockIcon,
                  focused && styles.bottomDockTextActive,
                ]}
              >
                {item.icon}
              </Text>
              <Text
                style={[
                  styles.bottomDockText,
                  focused && styles.bottomDockTextActive,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const MainTabs = () => (
  <Tab.Navigator
    initialRouteName="Home"
    screenOptions={{
      headerShown: false,
      freezeOnBlur: true,
      lazy: true,
      animation: 'none',
    }}
    tabBar={(props) => <MainTabBar {...props} />}
  >
    <Tab.Screen name="Home" component={HomeScreen} />
    <Tab.Screen name="Search" component={SearchScreen} />
    <Tab.Screen name="Favorites" component={FavoritesScreen} />
    <Tab.Screen name="Playlists" component={PlaylistsScreen} />
    <Tab.Screen name="Settings" component={SettingsScreen} />
  </Tab.Navigator>
);

const RootNavigator = () => {
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const hydrated = useLanguagePreferencesStore((state) => state.hydrated);
  const preferredLanguageIds = useLanguagePreferencesStore(
    (state) => state.preferredLanguageIds
  );
  const hydrate = useLanguagePreferencesStore((state) => state.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const routeName = getActiveLeafRouteName(
        navigationRef.getRootState() as NavigationState | undefined
      );

      if (routeName && routeName !== 'Home') {
        navigationRef.navigate('MainTabs', { screen: 'Home' });
      }
      return true;
    });
    return () => sub.remove();
  }, [navigationRef]);

  if (!hydrated) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color="#6C63FF" />
      </View>
    );
  }

  const initialRouteName: keyof RootStackParamList =
    preferredLanguageIds.length === 0 ? 'LanguageOnboarding' : 'MainTabs';

  const screenOptions: StackNavigationOptions = {
    headerShown: false,
    gestureEnabled: true,
    freezeOnBlur: true,
    ...TransitionPresets.SlideFromRightIOS,
  };

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        initialRouteName={initialRouteName}
        screenOptions={screenOptions}
      >
        <Stack.Screen
          name="LanguageOnboarding"
          component={LanguageOnboardingScreen}
          options={{ ...TransitionPresets.FadeFromBottomAndroid }}
        />
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ cardStyleInterpolator: CardStyleInterpolators.forNoAnimation }}
        />
        <Stack.Screen name="PlaylistDetails" component={PlaylistDetailsScreen} />
        <Stack.Screen name="AppInfo" component={AppInfoScreen} />
        <Stack.Screen
          name="Offline"
          component={OfflineSongsScreen}
          options={{ cardStyleInterpolator: CardStyleInterpolators.forNoAnimation }}
        />
        <Stack.Screen name="Player" component={PlayerScreen} />
        <Stack.Screen name="Queue" component={QueueScreen} />
        <Stack.Screen name="AlbumDetails" component={AlbumDetailsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  tabBarShell: {
    backgroundColor: '#F7F5F2',
  },
  bottomDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    paddingTop: 8,
    backgroundColor: '#F7F5F2',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  bottomDockItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    paddingBottom: 2,
  },
  bottomDockIcon: {
    color: '#9C9C9C',
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '700',
  },
  bottomDockText: {
    color: '#9C9C9C',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
  bottomDockTextActive: {
    color: '#FF8A1F',
  },
  boot: {
    flex: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default RootNavigator;
