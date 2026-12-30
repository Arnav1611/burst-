import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { connection, useConnection } from '@/game/connection';
import { colors, shadow, useStage } from './theme';
import { Button, Glass, Label } from './ui';

/** A short message near the top that goes away by itself. */
export function Notice() {
  const { u, top } = useStage();
  const { notice } = useConnection();
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!notice) return;
    setShown(notice.id);
    const t = setTimeout(() => setShown(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  if (!notice || shown !== notice.id) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: top + 14 * u, left: 24 * u, right: 24 * u, alignItems: 'center', zIndex: 50 }}>
      <View accessibilityLiveRegion="polite" style={[{ backgroundColor: 'rgba(38,36,34,0.92)', borderRadius: 14 * u, paddingVertical: 11 * u, paddingHorizontal: 18 * u }, shadow]}>
        <Label color={colors.light} style={{ textAlign: 'center' }}>{notice.text}</Label>
      </View>
    </View>
  );
}

export function Reconnecting() {
  const { u } = useStage();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(25,30,26,0.45)', alignItems: 'center', justifyContent: 'center', zIndex: 40 }]}>
      <Glass strong style={{ padding: 24 * u, alignItems: 'center', gap: 12 * u, width: '78%' }}>
        <ActivityIndicator color={colors.burgundy} />
        <Label size={18} weight="bold">Reconnecting</Label>
        <Label color={colors.inkSoft} style={{ textAlign: 'center' }}>Your seat is kept. You will be back at the table as soon as the connection returns.</Label>
        <Button title="Leave game" kind="quiet" small onPress={connection.leave} />
      </Glass>
    </View>
  );
}

/** A panel over the table, used for scores and the menu. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose?: () => void; children: ReactNode; footer?: ReactNode }) {
  const { u, h, top, bottom } = useStage();
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 30, justifyContent: 'center', paddingHorizontal: 14 * u, paddingTop: top + 10 * u, paddingBottom: bottom + 10 * u }]}>
      <Pressable accessible={false} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(25,30,26,0.45)' }]} />
      <Glass strong style={{ padding: 16 * u, gap: 12 * u, maxHeight: h - top - bottom - 20 * u, borderRadius: 18 * u }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 34 * u }}>
          <Label size={21} weight="bold">{title}</Label>
          {onClose && <Button title="Close" small onPress={onClose} />}
        </View>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 12 * u }}>{children}</ScrollView>
        {footer}
      </Glass>
    </View>
  );
}
