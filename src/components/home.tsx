import { CODE_LENGTH, MAX_NAME_LENGTH, cleanCode } from '@burst/room';
import { createDeck } from '@burst/game-engine';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { HAND_SHADES, connection, useConnection, type HandShade } from '@/game/connection';
import { preloadHands } from './card-images';
import { colors, font, useStage } from './theme';
import { Hand } from './hand';
import { Button, Glass, Label } from './ui';

const ACES = createDeck().filter((c) => c.rank === 14);

const SHADES: Record<HandShade, { label: string; color: string }> = {
  light: { label: 'Light', color: '#dcae92' },
  medium: { label: 'Medium', color: '#bd8259' },
  dark: { label: 'Dark', color: '#7a452e' },
};

/** The hand below the form changes at once, so it shows the choice. */
function ShadePicker() {
  const { u } = useStage();
  const { shade } = useConnection();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Label weight="semibold">Hand shade</Label>
      <View role="radiogroup" aria-label="Hand shade" style={{ flexDirection: 'row', gap: 4 * u }}>
        {HAND_SHADES.map((s) => (
          <Pressable key={s} role="radio" aria-label={SHADES[s].label} aria-checked={s === shade} onPress={() => connection.setShade(s)}
            style={{ width: 46 * u, height: 46 * u, borderRadius: 23 * u, borderWidth: 2.5 * u, borderColor: s === shade ? colors.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 33 * u, height: 33 * u, borderRadius: 17 * u, backgroundColor: SHADES[s].color, borderWidth: 1, borderColor: 'rgba(60,35,20,0.35)' }} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Home({ invitedTo }: { invitedTo: string }) {
  const { u, h } = useStage();
  const { name, link } = useConnection();
  const [code, setCode] = useState(cleanCode(invitedTo).slice(0, CODE_LENGTH));
  const [joining, setJoining] = useState(invitedTo !== '');
  useEffect(preloadHands, []);
  const busy = link === 'joining';
  const input = {
    ...font.semibold,
    fontSize: 19 * u,
    color: colors.ink,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderColor: 'rgba(112,76,52,0.35)',
    borderWidth: 1,
    borderRadius: 10 * u,
    height: 50 * u,
    paddingHorizontal: 14 * u,
  };

  return (
    <>
    <Hand hand={ACES} legal={[]} active={false} onPlay={() => {}} />
    <ScrollView style={{ zIndex: 20 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ minHeight: h, alignItems: 'center', paddingTop: h * 0.19, paddingBottom: 30 * u }}>
      <Label size={56} weight="bold" color={colors.light} style={{ letterSpacing: 7 * u, marginRight: -7 * u, textShadowColor: 'rgba(20,30,24,0.45)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 8 }}>BURST</Label>
      <Label size={16} color={colors.light} style={{ marginBottom: 20 * u }}>Win exactly the tricks you bid</Label>

      <Glass style={{ width: '82%', padding: 18 * u, gap: 14 * u, borderRadius: 18 * u }}>
        <View style={{ gap: 6 * u }}>
          <Label weight="semibold">Your name</Label>
          <TextInput value={name} onChangeText={connection.setName} maxLength={MAX_NAME_LENGTH} placeholder="Enter your name"
            placeholderTextColor="#857c72" autoCorrect={false} autoComplete="off" returnKeyType="done" accessibilityLabel="Your name" style={input} />
        </View>
        <ShadePicker />
        {joining ? (
          <>
            <View style={{ gap: 6 * u }}>
              <Label weight="semibold">Room code</Label>
              <TextInput value={code} onChangeText={(t) => setCode(cleanCode(t).slice(0, CODE_LENGTH))} placeholder="ABCDE" placeholderTextColor="#a59c91"
                autoCapitalize="characters" autoCorrect={false} autoComplete="off" autoFocus={!invitedTo} returnKeyType="go" accessibilityLabel="Room code"
                onSubmitEditing={() => code.length === CODE_LENGTH && connection.joinRoom(code)}
                style={[input, { fontSize: 26 * u, letterSpacing: 8 * u, textAlign: 'center' }]} />
            </View>
            <Button title={busy ? 'Joining…' : 'Join room'} kind="main" disabled={busy || code.length !== CODE_LENGTH} onPress={() => connection.joinRoom(code)} />
            <Button title="Back" kind="quiet" small onPress={() => setJoining(false)} />
          </>
        ) : (
          <>
            <Button title={busy ? 'Creating…' : 'Create room'} kind="main" disabled={busy} onPress={connection.createRoom} />
            <Button title="Join room" disabled={busy} onPress={() => setJoining(true)} />
          </>
        )}
      </Glass>
    </ScrollView>
    </>
  );
}
