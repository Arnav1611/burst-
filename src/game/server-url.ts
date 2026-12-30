import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEV_PORT = 8787;

/** Address players' devices use, without a trailing slash. Set EXPO_PUBLIC_SERVER_URL for app builds. */
function findServer(): string {
  const configured = process.env.EXPO_PUBLIC_SERVER_URL;
  if (configured) return configured.replace(/\/+$/, '');
  if (Platform.OS === 'web')
    return __DEV__ ? `http://${window.location.hostname}:${DEV_PORT}` : window.location.origin;
  // In development the game server runs on the same computer as Expo.
  const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
  return `http://${host}:${DEV_PORT}`;
}

export const SERVER_URL = findServer();
export const SOCKET_URL = `${SERVER_URL.replace(/^http/, 'ws')}/ws`;
