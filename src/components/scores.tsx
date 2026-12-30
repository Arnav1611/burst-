import { getWinners, type PlayerView } from '@burst/game-engine';
import type { RoomView } from '@burst/room';
import { View } from 'react-native';
import { connection, useConnection } from '@/game/connection';
import { Sheet } from './overlays';
import { colors, useStage } from './theme';
import { useSecondsLeft } from './turn-bar';
import { Button, Label } from './ui';

export function Scores({ game, room, onClose }: { game: PlayerView; room: RoomView; onClose?: () => void }) {
  const over = game.phase === 'GAME_COMPLETE';
  const between = game.phase === 'ROUND_COMPLETE';
  const title = over ? winnerText(game) : between ? `Round ${game.round} results` : 'Scores';
  const footer = over ? <GameOver room={room} /> : between ? <NextRound room={room} /> : undefined;
  return (
    <Sheet title={title} onClose={over || between ? undefined : onClose} footer={footer}>
      {(over || between) && <Standings game={game} over={over} />}
      {game.history.length > 0 ? <History game={game} /> : <Label color={colors.inkSoft}>The first round is still being played.</Label>}
    </Sheet>
  );
}

function winnerText(game: PlayerView): string {
  const winners = getWinners(game.players);
  const names = winners.map((i) => (i === game.myIndex ? 'You' : game.players[i]!.name));
  if (names.length === 1) return names[0] === 'You' ? 'You win!' : `${names[0]} wins!`;
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} win!`;
}

function Standings({ game, over }: { game: PlayerView; over: boolean }) {
  const { u } = useStage();
  const last = game.history.at(-1)!;
  const order = game.players.map((_, i) => i).sort((a, b) => game.players[b]!.totalScore - game.players[a]!.totalScore);
  return (
    <View style={{ gap: 5 * u }}>
      {order.map((i) => {
        const r = last.results[i]!;
        const hit = r.bid === r.tricksWon;
        const place = 1 + order.filter((o) => game.players[o]!.totalScore > game.players[i]!.totalScore).length;
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * u, paddingVertical: 7 * u, paddingHorizontal: 10 * u, borderRadius: 9 * u, backgroundColor: i === game.myIndex ? 'rgba(86,122,104,0.22)' : 'rgba(255,255,255,0.55)' }}>
            {over && <Label weight="bold" style={{ width: 16 * u }}>{place}</Label>}
            <View style={{ flex: 1 }}>
              <Label size={16} weight="bold" lines={1}>{i === game.myIndex ? 'You' : game.players[i]!.name}</Label>
              <Label size={13} color={colors.inkSoft}>Bid {r.bid}, won {r.tricksWon}</Label>
            </View>
            <Label size={15} weight="semibold" color={hit ? '#2e6b4e' : colors.inkSoft}>{hit ? `+${r.roundScore}` : 'Missed'}</Label>
            <Label size={20} weight="bold" style={{ minWidth: 44 * u, textAlign: 'right' }}>{game.players[i]!.totalScore}</Label>
          </View>
        );
      })}
    </View>
  );
}

/** One row a round, newest first: points, then tricks won of tricks bid. */
function History({ game }: { game: PlayerView }) {
  const { u } = useStage();
  const many = game.players.length > 5;
  const cell = { flex: 1, alignItems: 'center' as const, minWidth: 0 };
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, paddingVertical: 4 * u, borderBottomWidth: 1, borderColor: 'rgba(112,76,52,0.18)' };
  return (
    <View>
      <View style={row}>
        <View style={{ width: 26 * u }} />
        {game.players.map((p, i) => (
          <View key={p.id} style={cell}><Label size={many ? 10.5 : 13} weight="bold" lines={1}>{i === game.myIndex ? 'You' : p.name}</Label></View>
        ))}
      </View>
      <View style={row}>
        <Label size={11} weight="bold" style={{ width: 26 * u }}>Total</Label>
        {game.players.map((p) => <View key={p.id} style={cell}><Label size={many ? 14 : 17} weight="bold">{p.totalScore}</Label></View>)}
      </View>
      {[...game.history].reverse().map((r) => (
        <View key={r.round} style={row}>
          <Label size={13} color={colors.inkSoft} style={{ width: 26 * u }}>{r.round}</Label>
          {r.results.map((x, i) => (
            <View key={i} style={cell}>
              <Label size={many ? 13 : 15} weight="semibold" color={x.bid === x.tricksWon ? '#2e6b4e' : colors.inkSoft}>{x.roundScore}</Label>
              <Label size={10.5} color={colors.inkSoft}>{x.tricksWon} of {x.bid}</Label>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function NextRound({ room }: { room: RoomView }) {
  const left = useSecondsLeft(useConnection().deadline);
  const ready = room.members.find((m) => m.id === room.you)?.ready;
  const waiting = room.members.filter((m) => !m.isAI && m.connected && !m.away && !m.ready).map((m) => m.name);
  return ready ? (
    <Label size={16} weight="semibold" style={{ textAlign: 'center' }}>Waiting for {waiting.join(', ') || 'the next deal'}{left ? ` ▪ ${left}` : ''}</Label>
  ) : (
    <Button title={left ? `Next round ▪ ${left}` : 'Next round'} kind="main" onPress={connection.ready} />
  );
}

function GameOver({ room }: { room: RoomView }) {
  const { u } = useStage();
  const host = room.members.find((m) => m.id === room.hostId);
  return (
    <View style={{ gap: 8 * u }}>
      {room.you === room.hostId ? (
        <Button title="Play again" kind="main" onPress={connection.again} />
      ) : (
        <Label size={16} weight="semibold" style={{ textAlign: 'center' }}>{host?.name ?? 'The host'} can start another game</Label>
      )}
      <Button title="Leave room" onPress={connection.leave} />
    </View>
  );
}
