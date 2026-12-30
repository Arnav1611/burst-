import type { PlayerView } from '@burst/game-engine';
import type { RoomView } from '@burst/room';
import { memo } from 'react';
import { Image, View } from 'react-native';
import { FANS } from './card-images';
import type { SeatSpot } from './geometry';
import { TurnBar } from './turn-bar';
import { colors, useStage } from './theme';
import { Glass, Label } from './ui';

export const bidText = (bid: number | null | undefined, won: number | undefined) =>
  bid === null || bid === undefined ? 'No bid yet' : `Bid ${bid} ▪ Won ${won ?? 0}`;

export function Seat({ index, spot, game, member, deadline }: {
  index: number;
  spot: SeatSpot;
  game: PlayerView;
  member: RoomView['members'][number];
  deadline: number | null;
}) {
  const { w, h, u } = useStage();
  const many = game.players.length > 5;
  const width = w * (many ? 0.21 : 0.225);
  const onTurn = game.turnIndex === index && (game.phase === 'BIDDING' || game.phase === 'PLAYING_TRICK');
  const status = member.isAI ? null : !member.connected ? 'Offline' : member.away ? 'Away' : null;
  const name = game.players[index]!.name;
  return (
    <View style={{ position: 'absolute', left: (spot.x / 100) * w - width / 2, top: (spot.y / 100) * h, width, alignItems: 'center' }}>
      <Fan count={game.players[index]!.cardCount} x={spot.x} small={many} />
      <Glass style={[{ width, paddingVertical: 4 * u, alignItems: 'center', borderRadius: 7 * u, overflow: 'hidden' }, onTurn && { backgroundColor: 'rgba(255,251,243,0.96)', borderColor: '#fff' }]}>
        <Label size={many ? 13 : 15} weight="bold" lines={1} style={{ textTransform: 'uppercase', paddingHorizontal: 3 * u }}>{name}</Label>
        <Label size={many ? 11 : 12.5} lines={1}>{status ?? bidText(game.bids[index], game.tricksWon[index])}</Label>
        {onTurn && <TurnBar deadline={deadline} />}
      </Glass>
      {game.dealerIndex === index && <DealerChip />}
    </View>
  );
}

/** Your own name plate, in the corner beside your hand. */
export function MySeat({ game }: { game: PlayerView }) {
  const { w, u, bottom } = useStage();
  const onTurn = game.turnIndex === game.myIndex && (game.phase === 'BIDDING' || game.phase === 'PLAYING_TRICK');
  return (
    <View style={{ position: 'absolute', zIndex: 15, left: 10 * u, bottom: bottom + 12 * u, width: w * 0.225 }}>
      <Glass style={[{ paddingVertical: 4 * u, alignItems: 'center', borderRadius: 7 * u }, onTurn && { backgroundColor: 'rgba(255,251,243,0.96)' }]}>
        <Label size={15} weight="bold">YOU</Label>
        <Label size={12.5} lines={1}>{bidText(game.bids[game.myIndex], game.tricksWon[game.myIndex])}</Label>
      </Glass>
      {game.dealerIndex === game.myIndex && <DealerChip />}
    </View>
  );
}

export function DealerChip() {
  const { u } = useStage();
  return (
    <View accessibilityLabel="Dealer" style={{ position: 'absolute', top: -8 * u, right: -6 * u, width: 18 * u, height: 18 * u, borderRadius: 9 * u, backgroundColor: colors.burgundy, borderWidth: 1, borderColor: colors.light, alignItems: 'center', justifyContent: 'center' }}>
      <Label size={10.5} weight="bold" color={colors.light}>D</Label>
    </View>
  );
}

/** Face-down cards standing on the table in front of an opponent. */
const Fan = memo(function Fan({ count, x, small }: { count: number; x: number; small: boolean }) {
  const { w, h, u } = useStage();
  if (count === 0) return null;
  const view = x < 40 ? 'left' : x > 60 ? 'right' : 'center';
  const width = small ? w * 0.27 : Math.min(w * 0.4, h * 0.21);
  // Side fans lean outwards, so they sit a little closer to the middle than their name.
  const shift = view === 'left' ? 0.05 : view === 'right' ? -0.045 : 0;
  return (
    <Image source={FANS[view][Math.min(count, 13) - 1]} resizeMode="contain" style={{
      position: 'absolute', width, height: (width * 330) / 490, left: '50%', marginLeft: -width / 2 + shift * w,
      top: (small ? 32 : 38) * u - width * 0.04,
    }} />
  );
});
