import type { PlayerView } from '@burst/game-engine';
import { Pressable, View } from 'react-native';
import { connection } from '@/game/connection';
import { colors, useStage } from './theme';
import { Glass, Label } from './ui';

export function BidPanel({ game, sending }: { game: PlayerView; sending: boolean }) {
  const { w, h, u } = useStage();
  const all = Array.from({ length: game.cardsPerPlayer + 1 }, (_, i) => i);
  const forbidden = all.find((b) => !game.legalBids.includes(b));
  const size = 40 * u;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: h * 0.34, height: h * 0.33, alignItems: 'center', justifyContent: 'center', zIndex: 25 }}>
      <Glass style={{ width: Math.min(w * 0.72, 300 * u), padding: 12 * u, gap: 10 * u, alignItems: 'center', borderRadius: 16 * u, backgroundColor: 'rgba(243,236,230,0.92)' }}>
        <Label size={17} weight="bold">How many tricks will you win?</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 * u }}>
          {all.map((bid) => {
            const off = bid === forbidden || sending;
            return (
              <Pressable key={bid} disabled={off} onPress={() => connection.bid(bid)} accessibilityRole="button" accessibilityLabel={`Bid ${bid}`} accessibilityState={{ disabled: off }}
                style={({ pressed }) => ({
                  width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
                  borderColor: 'rgba(112,76,52,0.35)', backgroundColor: pressed ? colors.burgundy : '#fffdf8', opacity: off ? 0.35 : 1,
                })}>
                {({ pressed }) => <Label size={18} weight="semibold" color={pressed ? colors.light : colors.ink}>{bid}</Label>}
              </Pressable>
            );
          })}
        </View>
        {forbidden !== undefined && (
          <Label size={13} color={colors.inkSoft} style={{ textAlign: 'center' }}>You bid last, so you can't bid {forbidden}. Bids may not add up to {game.cardsPerPlayer}.</Label>
        )}
      </Glass>
    </View>
  );
}
