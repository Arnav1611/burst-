import { useEffect, useRef } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/** Window size that ignores the phone keyboard, which would otherwise shrink the table while typing. */
export function useStableWindow(): { width: number; height: number } {
  const { width, height } = useWindowDimensions();
  const last = useRef({ width, height });
  const typing = Platform.OS === 'web' && document.activeElement?.tagName === 'INPUT';
  // Turning the phone changes the width too, and then the new size counts.
  if (!typing || width !== last.current.width || height > last.current.height) last.current = { width, height };
  return last.current;
}

/** Keeps the phone's screen on during a game, because a sleeping phone drops out of it. */
export function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || Platform.OS !== 'web' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (ended) return void next.release();
        lock = next;
      } catch {
        // Refused in battery saver. The game still works.
      }
    };
    void request();
    document.addEventListener('visibilitychange', request); // The browser drops the lock in the background
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [on]);
}
