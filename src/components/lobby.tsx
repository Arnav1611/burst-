import { MAX_PLAYERS, MIN_PLAYERS, initialCards } from '@burst/game-engine';
import type { RoomView } from '@burst/room';
import { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { connection } from '@/game/connection';
import { invite } from '@/game/invite';
import { preloadPictures } from './card-images';
import { colors, useStage } from './theme';
import { Button, Glass, Label } from './ui';

export function Lobby({ room }: { room: RoomView }) {
  const { u, h, top } = useStage();
  useEffect(preloadPictures, []);
  const isHost = room.you === room.hostId;
  const host = room.members.find((m) => m.id === room.hostId);
  const open = room.seats - room.members.length;

  return (
    <ScrollView contentContainerStyle={{ minHeight: h, paddingTop: Math.max(top + 12 * u, h * 0.045), paddingBottom: 30 * u, alignItems: 'center' }}>
      <View style={{ width: '88%', flexDirection: 'row', justifyContent: 'space-between' }}>
        <Label size={17} weight="bold">BURST</Label>
        <Button title="Leave" small onPress={connection.leave} />
      </View>

      <Glass style={{ marginTop: h * 0.055, paddingVertical: 12 * u, paddingHorizontal: 28 * u, alignItems: 'center' }}>
        <Label>Room code</Label>
        <Label size={40} weight="bold" style={{ letterSpacing: 6 * u, marginRight: -6 * u }}>{room.code}</Label>
      </Glass>
      <Button title="Invite friends" small onPress={() => void invite(room.code)} style={{ marginTop: 12 * u }} />

      <View style={{ width: '82%', marginTop: 20 * u, gap: 7 * u }}>
        {room.members.map((m) => (
          <Glass key={m.id} style={{ flexDirection: 'row', alignItems: 'center', height: 42 * u, paddingHorizontal: 14 * u, gap: 8 * u }}>
            <Label size={17} weight="bold" lines={1} style={{ flex: 1 }}>{m.name}{m.id === room.you ? ' (you)' : ''}</Label>
            {!m.connected && <Label color={colors.inkSoft}>Offline</Label>}
            {m.id === room.hostId && <Label color={colors.inkSoft}>Host</Label>}
            {isHost && m.id !== room.you && (
              <Pressable onPress={() => connection.kick(m.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${m.name}`}>
                <Label weight="semibold" color={colors.burgundy}>Remove</Label>
              </Pressable>
            )}
          </Glass>
        ))}
        {Array.from({ length: open }, (_, i) => (
          <View key={i} style={{ height: 42 * u, borderRadius: 10 * u, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.5)', justifyContent: 'center', paddingHorizontal: 14 * u }}>
            <Label color={colors.light}>Open seat</Label>
          </View>
        ))}
      </View>

      <View style={{ width: '82%', marginTop: 18 * u, gap: 12 * u }}>
        {isHost ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 * u }}>
              <Button title="−" small hint="Fewer seats" disabled={room.seats <= Math.max(MIN_PLAYERS, room.members.length)} onPress={() => connection.setSeats(room.seats - 1)} />
              <Label size={17} weight="semibold" color={colors.light}>{room.seats} players, {initialCards(room.seats)} rounds</Label>
              <Button title="+" small hint="More seats" disabled={room.seats >= MAX_PLAYERS} onPress={() => connection.setSeats(room.seats + 1)} />
            </View>
            <Button title="Start game" kind="main" onPress={connection.start} />
          </>
        ) : (
          <Label size={17} weight="semibold" color={colors.light} style={{ textAlign: 'center' }}>Waiting for {host?.name ?? 'the host'} to start</Label>
        )}
        {open > 0 && <Label color={colors.light} style={{ textAlign: 'center' }}>AI players take any open seats.</Label>}
      </View>
    </ScrollView>
  );
}
