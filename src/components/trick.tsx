import type { PlayedCard, PlayerView } from '@burst/game-engine';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { seatSpots, trickSpot } from './geometry';
import { colors, nativeDriver, useStage } from './theme';
import { CardName, Label, LyingCard } from './ui';

/** The cards in the middle, inside the ring on the table. A collected trick slides to its winner. */
export function Trick({ game }: { game: PlayerView }) {
  const { reduceMotion } = useStage();
  const [leaving, setLeaving] = useState<{ plays: PlayedCard[]; winnerIndex: number; key: string } | null>(null);
  const collected = game.completedTricks.length;
  const before = useRef(collected);

  useEffect(() => {
    const isNew = collected === before.current + 1;
    before.current = collected;
    if (!isNew || reduceMotion) return;
    setLeaving({ ...game.completedTricks[collected - 1]!, key: `${game.round}-${collected}` });
    const t = setTimeout(() => setLeaving(null), 380);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collected, game.round, reduceMotion]);

  return (
    <>
      {leaving?.plays.map((p, i) => <Played key={`${leaving.key}-${p.card.id}`} play={p} order={i} game={game} takenBy={leaving.winnerIndex} />)}
      {game.currentTrick.map((p, i) => <Played key={`${game.round}-${p.card.id}`} play={p} order={i} game={game} />)}
    </>
  );
}

function Played({ play, order, game, takenBy }: { play: PlayedCard; order: number; game: PlayerView; takenBy?: number }) {
  const { w, h, u, reduceMotion } = useStage();
  const n = game.players.length;
  const step = (play.playerIndex - game.myIndex + n) % n;
  const me = step === 0;
  const spot = trickSpot(step, n);
  const home = (seat: number) => {
    const s = (seat - game.myIndex + n) % n;
    if (s === 0) return { x: 50, y: 88 };
    const o = seatSpots(n - 1)[s - 1]!;
    return { x: o.x, y: o.y + 7 };
  };
  const other = home(takenBy ?? play.playerIndex);
  const [progress] = useState(() => new Animated.Value(reduceMotion && takenBy === undefined ? 1 : 0));
  useEffect(() => {
    if (reduceMotion && takenBy === undefined) return;
    Animated.timing(progress, { toValue: 1, duration: takenBy === undefined ? 260 : 340, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }).start();
  }, [progress, reduceMotion, takenBy]);

  const dx = ((other.x - spot.x) / 100) * w;
  const dy = ((other.y - spot.y) / 100) * h;
  const range = takenBy === undefined ? [1, 0] : [0, 1];
  const move = (d: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [range[0]! * d, range[1]! * d] });
  const opacity = progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: takenBy === undefined ? [0.4, 1, 1] : [1, 0.9, 0] });

  const width = w * (me ? 0.16 : n <= 5 ? 0.125 : 0.108);
  const left = (spot.x / 100) * w;
  const top = (spot.y / 100) * h;
  const roomy = n === 4;
  const tag = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 * u, backgroundColor: 'rgba(205,220,211,0.88)', borderRadius: 6 * u, paddingHorizontal: 7 * u, paddingVertical: 3 * u }}>
      <Label size={roomy || me ? 13 : 11} lines={1} style={{ maxWidth: (roomy ? 62 : 54) * u }}>{me ? 'You' : game.players[play.playerIndex]!.name}</Label>
      {(roomy || me) && <Label size={9}>▪</Label>}
      {(roomy || me) && <CardName card={play.card} size={13} />}
    </View>
  );
  // With four players the tags sit beside the cards as in the design, and with five underneath.
  // A fuller table has no space for them, and each card already lies in front of its player.
  const tagSpot = me
    ? { left: left + width * 0.75, top: top - 12 * u }
    : !roomy
      ? { left: left - 40 * u, width: 80 * u, alignItems: 'center' as const, top: top + width * 0.72 }
      : step === 1
        ? { right: w - left + width * 0.72, top: top - 34 * u }
        : step === 2
          ? { left: left + width * 0.42, top: top - width * 1.02 }
          : { left: left + width * 0.72, top: top - 34 * u };

  return (
    <>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', zIndex: order + 1, left: left - width / 2, top: top - width * 0.7, opacity, transform: [{ translateX: move(dx) }, { translateY: move(dy) }] }}>
        <LyingCard card={play.card} width={width} tilt={spot.tilt} />
      </Animated.View>
      {takenBy === undefined && n <= 5 && <View pointerEvents="none" style={[{ position: 'absolute', zIndex: 20 }, tagSpot]}>{tag}</View>}
    </>
  );
}
