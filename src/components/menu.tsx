import type { RoomView } from '@burst/room';
import { useState } from 'react';
import { View } from 'react-native';
import { connection } from '@/game/connection';
import { Sheet } from './overlays';
import { colors, useStage } from './theme';
import { Button, Label } from './ui';

const RULES = [
  'Bid how many tricks you will win. You score only if you win exactly that many.',
  'An exact bid scores 10 points plus 11 for each trick. Anything else scores 0.',
  'Follow the suit that was led if you can. If you cannot, play any card.',
  'The highest card of the suit led wins the trick, unless someone plays a Heart. Then the highest Heart wins.',
  'The dealer bids last and may not make the bids add up to the number of cards.',
  'Each round has one card fewer. The highest total after the last round wins.',
];

export function Menu({ room, onClose }: { room: RoomView; onClose: () => void }) {
  const { u } = useStage();
  const [leaving, setLeaving] = useState(false);
  if (leaving)
    return (
      <Sheet title="Leave this game?" onClose={() => setLeaving(false)}>
        <Label size={16}>You can't come back to it. An AI player will finish the game in your seat.</Label>
        <Button title="Leave game" kind="main" onPress={connection.leave} />
        <Button title="Keep playing" onPress={() => setLeaving(false)} />
      </Sheet>
    );
  return (
    <Sheet title="Menu" onClose={onClose} footer={<Button title="Leave game" onPress={() => setLeaving(true)} />}>
      <Label size={16}>Room {room.code}</Label>
      <Label size={17} weight="bold">How to play</Label>
      <View style={{ gap: 8 * u }}>
        {RULES.map((rule) => <Label key={rule} color={colors.inkSoft} style={{ lineHeight: 21 * u }}>{rule}</Label>)}
      </View>
    </Sheet>
  );
}
