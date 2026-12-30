import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { colors, useStage } from './theme';

export function useSecondsLeft(deadline: number | null): number | null {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === null) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** Runs down over the last 20 seconds of a turn. */
export function TurnBar({ deadline }: { deadline: number | null }) {
  const { u } = useStage();
  const left = useSecondsLeft(deadline);
  const share = left === null ? 1 : Math.min(1, left / 20);
  return (
    <View style={{ position: 'absolute', left: 0, bottom: 0, height: 3 * u, width: `${share * 100}%`, backgroundColor: left !== null && left <= 10 ? colors.red : '#3f7a5f' }} />
  );
}
