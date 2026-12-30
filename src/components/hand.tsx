import { cardLabel, type Card, type Suit } from '@burst/game-engine';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, View } from 'react-native';
import { useConnection } from '@/game/connection';
import { HANDS } from './card-images';
import { nativeDriver, useStage } from './theme';
import { CARD_RATIO, CardImage } from './ui';

// Alternating colours keep neighbouring suits apart.
const SUIT_ORDER: Record<Suit, number> = { H: 0, S: 1, D: 2, C: 3 };
const sortHand = (hand: Card[]) => [...hand].sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || b.rank - a.rank);

/**
 * Sizes measured on the design picture, which is 756 units wide, and enlarged by `k` so that
 * the cards are easier to tap.
 */
function handGeometry(w: number, h: number) {
  const unit = w / 756;
  const k = unit * Math.min(1.22, (h * 0.265) / (316 * unit));
  return { k, pivotX: w / 2 + 10 * k, pivotY: h + 34 * k, radius: 250 * k, width: 142 * k };
}

/** The fingers go behind the cards and the thumb in front. */
function HandPhoto({ k, layer }: { k: number; layer: 'front' | 'back' }) {
  const { w } = useStage();
  const { shade } = useConnection();
  return (
    <Image accessible={false} source={HANDS[shade][layer]} resizeMode="stretch"
      style={{ position: 'absolute', pointerEvents: 'none', zIndex: layer === 'front' ? 12 : 9, left: w / 2 + (300 - 378) * k, bottom: 0, width: 340 * k, height: 294 * k }} />
  );
}

/** Your cards. The first tap lifts a card, the second plays it. */
export function Hand({ hand, legal, active, onPlay }: { hand: Card[]; legal: string[]; active: boolean; onPlay: (id: string) => void }) {
  const { w, h, u } = useStage();
  const [lifted, setLifted] = useState<string | null>(null);
  useEffect(() => {
    if (!active) setLifted(null);
  }, [active]);

  const cards = sortHand(hand);
  if (cards.length === 0) return null;
  const { k, pivotX, pivotY, radius, width } = handGeometry(w, h);
  const step = cards.length > 1 ? Math.min(8, 68 / (cards.length - 1)) : 0;
  // A small hand leans right, so the thumb always rests on a card.
  const middle = Math.max(0, 16 - ((cards.length - 1) / 2) * step);
  return (
    <>
      <HandPhoto k={k} layer="back" />
      {cards.map((card, i) => {
        const angle = middle + (i - (cards.length - 1) / 2) * step;
        const rad = (angle * Math.PI) / 180;
        const playable = active && legal.includes(card.id);
        const up = lifted === card.id;
        return (
          <DealtCard key={card.id} delay={i * 28} style={{ position: 'absolute', zIndex: 10, left: pivotX + Math.sin(rad) * radius - width / 2, top: pivotY - Math.cos(rad) * radius - (width * CARD_RATIO) / 2 }}>
            <View style={{ transform: [{ rotate: `${angle}deg` }, { translateY: up ? -26 * u : 0 }] }}>
              <Pressable
                disabled={!playable}
                onPress={() => (up ? onPlay(card.id) : setLifted(card.id))}
                accessibilityRole="button"
                accessibilityLabel={`${cardLabel(card)}${up ? ', lifted. Tap again to play' : ''}`}
                accessibilityState={{ disabled: !playable, selected: up }}
              >
                <CardImage card={card} width={width} dim={active && !playable} />
              </Pressable>
            </View>
          </DealtCard>
        );
      })}
      <HandPhoto k={k} layer="front" />
    </>
  );
}

function DealtCard({ delay, style, children }: { delay: number; style: object; children: React.ReactNode }) {
  const { h, reduceMotion } = useStage();
  const [t] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (!reduceMotion) Animated.timing(t, { toValue: 1, duration: 240, delay, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }).start();
    // Runs once, when the card is dealt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View pointerEvents="box-none" style={[style, { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-h * 0.2, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
