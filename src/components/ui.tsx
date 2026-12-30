import type { Card, Suit } from '@burst/game-engine';
import { rankLabel, suitSymbol } from '@burst/game-engine';
import type { ReactNode } from 'react';
import { Image, Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { CARD_BACK, CARD_FACES, SUIT_IMAGES } from './card-images';
import { colors, font, shadow, useStage } from './theme';

export function Label({ size = 15, weight = 'medium', color = colors.ink, style, children, lines }: {
  size?: number;
  weight?: keyof typeof font;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  lines?: number;
}) {
  const { u } = useStage();
  return (
    <Text numberOfLines={lines} maxFontSizeMultiplier={1.15} style={[font[weight], { fontSize: size * u, color }, style]}>
      {children}
    </Text>
  );
}

/** A picture rather than a character, because phones draw ♥ as an emoji. */
export function SuitIcon({ suit, size = 14 }: { suit: Suit; size?: number }) {
  const { u } = useStage();
  return <Image source={SUIT_IMAGES[suit]} style={{ width: size * u, height: size * u }} accessibilityLabel={suitSymbol(suit)} />;
}

export function CardName({ card, size = 15 }: { card: Card; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
      <Label size={size} weight="semibold">{rankLabel(card.rank)}</Label>
      <SuitIcon suit={card.suit} size={size * 0.95} />
    </View>
  );
}

export const CARD_RATIO = 1.4;
export function CardImage({ card, width, dim, style }: { card?: Card; width: number; dim?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ width, height: width * CARD_RATIO, borderRadius: width * 0.075 }, { boxShadow: '-2px 2px 6px rgba(20,18,14,0.4)' }, style]}>
      <Image source={card ? CARD_FACES[card.id] : CARD_BACK} style={{ width: '100%', height: '100%' }} resizeMode="stretch" />
      {dim && <View style={{ position: 'absolute', inset: 0, borderRadius: width * 0.075, backgroundColor: 'rgba(45,55,48,0.42)' }} />}
    </View>
  );
}

/** A card on the table, seen in perspective, with the soft shadow it throws on the felt. */
export function LyingCard({ card, width, tilt }: { card: Card; width: number; tilt: number }) {
  const lie = [{ perspective: width * 9 }, { rotateX: '24deg' }, { rotate: `${tilt}deg` }];
  const height = width * CARD_RATIO;
  return (
    <View style={{ width, height }}>
      <Image source={require('@/assets/images/card-shadow.webp')} resizeMode="stretch" style={{
        position: 'absolute', width: width * 1.62, height: height * 1.42, left: -width * 0.24, top: -height * 0.06, opacity: 0.72, transform: lie,
      }} />
      <View style={{ transform: lie }}>
        {/* The card's thickness, just showing along its near edge */}
        <View style={{ position: 'absolute', width, height, top: width * 0.018, borderRadius: width * 0.075, backgroundColor: '#b5ab99' }} />
        <Image source={CARD_FACES[card.id]} style={{ width, height }} resizeMode="stretch" />
      </View>
    </View>
  );
}

export function Glass({ children, style, strong }: { children: ReactNode; style?: StyleProp<ViewStyle>; strong?: boolean }) {
  const { u } = useStage();
  return (
    <View style={[{ backgroundColor: strong ? colors.panel : colors.glass, borderColor: colors.edge, borderWidth: 1, borderRadius: 10 * u }, shadow, style]}>
      {children}
    </View>
  );
}

export function Button({ title, onPress, kind = 'glass', disabled, small, style, hint }: {
  title: string;
  onPress: () => void;
  kind?: 'glass' | 'main' | 'quiet';
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  hint?: string;
}) {
  const { u } = useStage();
  const main = kind === 'main';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={small ? 8 : 0}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        {
          minHeight: (small ? 34 : 50) * u,
          paddingHorizontal: (small ? 14 : 22) * u,
          borderRadius: 25 * u,
          borderWidth: 1,
          alignItems: 'center',
          justifyContent: 'center',
          borderColor: main ? 'rgba(255,235,225,0.45)' : colors.edge,
          backgroundColor: main ? colors.burgundy : kind === 'quiet' ? 'transparent' : colors.glass,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
        kind !== 'quiet' && shadow,
        style,
      ]}
    >
      <Label size={small ? 15 : 17} weight="semibold" color={main ? colors.light : colors.ink} lines={1}>{title}</Label>
    </Pressable>
  );
}
