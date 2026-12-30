import type { PlayerView, Suit } from '@burst/game-engine';
import { trickWinner } from '@burst/game-engine';
import type { RoomView } from '@burst/room';
import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { connection, useConnection } from '@/game/connection';
import { BidPanel } from './bid-panel';
import { seatSpots } from './geometry';
import { Hand } from './hand';
import { Menu } from './menu';
import { Scores } from './scores';
import { MySeat, Seat } from './seat';
import { Trick } from './trick';
import { useSecondsLeft } from './turn-bar';
import { colors, useStage } from './theme';
import { Button, Label, SuitIcon } from './ui';

export function GameTable({ room, game }: { room: RoomView; game: PlayerView }) {
  const { h, u, top } = useStage();
  const { deadline, sending, link } = useConnection();
  const [sheet, setSheet] = useState<'scores' | 'menu' | null>(null);
  const n = game.players.length;
  const spots = seatSpots(n - 1);
  const me = room.members[game.myIndex]!;
  const roundOver = game.phase === 'ROUND_COMPLETE' || game.phase === 'GAME_COMPLETE';
  const totalBids = game.bids.reduce<number>((sum, b) => sum + (b ?? 0), 0);

  useEffect(() => {
    // The Android back button opens the menu instead of dropping out of the game.
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      setSheet((open) => (open ? null : 'menu'));
      return true;
    });
    return () => s.remove();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ position: 'absolute', top: Math.max(top + 6 * u, h * 0.036), left: 22 * u, right: 22 * u, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 * u }}>
            <Label size={15} weight="bold">ROUND {game.round}/{game.totalRounds} ▪</Label>
            <SuitIcon suit="H" size={14} />
          </View>
          <Label size={14}>{game.cardsPerPlayer} {game.cardsPerPlayer === 1 ? 'Card' : 'Cards'}</Label>
          <Label size={14}>Total Bids: {totalBids}</Label>
        </View>
        <View style={{ flexDirection: 'row', gap: 9 * u }}>
          <Button title="Scores" small onPress={() => setSheet('scores')} />
          <Button title="Menu" small onPress={() => setSheet('menu')} />
        </View>
      </View>

      {spots.map((spot, i) => {
        const index = (game.myIndex + 1 + i) % n;
        return <Seat key={index} index={index} spot={spot} game={game} member={room.members[index]!} deadline={deadline} />;
      })}

      <Trick game={game} />

      <View pointerEvents="box-none" style={{ position: 'absolute', top: h * 0.675, left: 0, right: 0, alignItems: 'center', gap: 6 * u }}>
        {me.away ? (
          <Button title="The AI is playing for you. Tap to return" kind="main" small onPress={connection.back} />
        ) : (
          <Prompt game={game} deadline={deadline} />
        )}
      </View>

      <MySeat game={game} />
      <Hand hand={game.hand} legal={game.legalCardIds} active={game.legalCardIds.length > 0 && !sending && link === 'live'} onPlay={connection.play} />
      {game.legalBids.length > 0 && !me.away && <BidPanel game={game} sending={sending} />}

      {sheet === 'menu' ? (
        <Menu room={room} onClose={() => setSheet(null)} />
      ) : (
        (roundOver || sheet === 'scores') && <Scores game={game} room={room} onClose={() => setSheet(null)} />
      )}
    </View>
  );
}

function Prompt({ game, deadline }: { game: PlayerView; deadline: number | null }) {
  const { u } = useStage();
  const left = useSecondsLeft(deadline);
  const who = game.players[game.turnIndex]!.name.toUpperCase();
  const mine = game.turnIndex === game.myIndex;
  const lead = game.currentTrick[0]?.card.suit;
  let text = '';
  let suit: Suit | undefined;
  if (game.phase === 'DEALING') text = 'DEALING';
  else if (game.phase === 'BIDDING') text = mine ? 'YOUR TURN ▪ BID' : `${who} IS BIDDING`;
  else if (game.phase === 'TRICK_COMPLETE') {
    const winner = trickWinner(game.currentTrick).playerIndex;
    text = winner === game.myIndex ? 'YOU WIN THE TRICK' : `${game.players[winner]!.name.toUpperCase()} WINS THE TRICK`;
  } else if (game.phase === 'PLAYING_TRICK') {
    if (!mine) text = `${who} IS PLAYING`;
    else if (lead && game.hand.some((c) => c.suit === lead)) [text, suit] = ['YOUR TURN ▪ FOLLOW', lead];
    else text = 'YOUR TURN ▪ PLAY ANY CARD';
  }
  if (!text) return null;
  const hurry = mine && left !== null && left <= 15;
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * u, borderRadius: 20 * u, borderWidth: 1, borderColor: 'rgba(235,245,238,0.45)', backgroundColor: mine ? 'rgba(200,220,208,0.42)' : colors.prompt, paddingHorizontal: 16 * u, paddingVertical: 7 * u }}>
      <Label size={16} weight="bold" color={colors.light}>{text}</Label>
      {suit && <View style={{ backgroundColor: colors.light, borderRadius: 10 * u, padding: 3 * u }}><SuitIcon suit={suit} size={13} /></View>}
      {hurry && <Label size={16} weight="bold" color={colors.light}>▪ {left}</Label>}
    </View>
  );
}
