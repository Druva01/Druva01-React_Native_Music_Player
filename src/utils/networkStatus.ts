import type { NetInfoState } from '@react-native-community/netinfo';

export const isDeviceOffline = (state: NetInfoState) =>
  state.isConnected === false || state.isInternetReachable === false;
