import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';
import { connection } from './connection';
import { SERVER_URL } from './server-url';

export async function invite(code: string) {
  // The game server also serves the browser version, so the link works without the app.
  const message = `Join my Burst game. Room code: ${code}\n${SERVER_URL}/join/${code}`;
  try {
    if (Platform.OS !== 'web' || 'share' in navigator) return void (await Share.share({ message }));
  } catch (e) {
    if ((e as Error).name === 'AbortError') return; // They closed the share menu
  }
  const copied = await Clipboard.setStringAsync(message).catch(() => false);
  connection.notify(copied ? 'Invitation copied. Paste it to your friends.' : `Tell your friends the code ${code}.`);
}
