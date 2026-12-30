import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Image, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStableWindow } from '@/game/browser';
import { StageContext } from './theme';

/** Every screen sits on the same table. Wide windows show it as a tall phone-shaped area. */
export function TableBackground({ children }: { children: ReactNode }) {
  const window = useStableWindow();
  const insets = useSafeAreaInsets();
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const s = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => s.remove();
  }, []);

  const h = window.height;
  const w = Math.min(window.width, h * 0.62);
  const u = Math.min(w / 390, h / 700);
  return (
    <StageContext.Provider value={{ w, h, u, top: insets.top, bottom: insets.bottom, reduceMotion }}>
      <View style={styles.outside}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: w, height: h, overflow: 'hidden' }}>
          <Image source={require('@/assets/images/table.jpg')} style={[StyleSheet.absoluteFill, { width: w, height: h }]} resizeMode="stretch" />
          {children}
        </KeyboardAvoidingView>
      </View>
    </StageContext.Provider>
  );
}

const styles = StyleSheet.create({
  outside: { flex: 1, alignItems: 'center', backgroundColor: '#3b2b20' },
});
