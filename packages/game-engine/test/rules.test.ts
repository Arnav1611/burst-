import { describe, expect, it } from 'vitest';
import {
  applyAction, beats, cardsInRound, createDeck, getLegalBids, getLegalCards, getPlayerVisibleState,
  getWinners, initialCards, initializeGame, isValidDeck, mulberry32, randomInt, roundScore, shuffle,
  trickWinner, type Card, type GameState,
} from '../src';

const RANK: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 };
const SUIT: Record<string, string> = { '♠': 'S', '♥': 'H', '♦': 'D', '♣': 'C' };
const deck = createDeck();
const card = (s: string): Card =>
  deck.find((c) => c.id === SUIT[s.slice(-1)]! + (RANK[s.slice(0, -1)] ?? s.slice(0, -1)))!;
const trick = (s: string) => s.split(' ').map((c, playerIndex) => ({ playerIndex, card: card(c) }));
const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const must = (state: GameState, action: Parameters<typeof applyAction>[1]) => {
  const r = applyAction(state, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('setup', () => {
  it.each([[4, 13], [5, 10], [6, 8], [7, 7], [8, 6]])('%i players start with %i cards', (n, c) => {
    expect(initialCards(n)).toBe(c);
    expect(cardsInRound(n, c)).toBe(1);
  });
  it('rejects a bad deck', () => {
    expect(isValidDeck(deck)).toBe(true);
    const bad = [...deck.slice(1), deck[1]!];
    expect(applyAction(initializeGame(seats(4), 0), { type: 'DEAL', deck: bad })).toEqual({ ok: false, error: 'INVALID_DECK' });
  });
  it('deals clockwise from the dealer\'s left and keeps the rest hidden', () => {
    const s = must(initializeGame(seats(5), 2), { type: 'DEAL', deck });
    expect(s.hands[3]![0]).toBe(deck[0]);
    expect(s.hands[2]![0]).toBe(deck[4]);
    expect(s.undealt).toHaveLength(2);
    expect(s.turnIndex).toBe(3);
  });
  it('shuffles uniformly and keeps every card', () => {
    const rnd = mulberry32(1);
    expect(isValidDeck(shuffle(deck, rnd))).toBe(true);
    const counts = [0, 0, 0];
    for (let i = 0; i < 30000; i++) counts[randomInt(3, rnd)]!++;
    counts.forEach((c) => expect(Math.abs(c - 10000)).toBeLessThan(400));
  });
  it('rejects the leftover random range', () => {
    const values = [2 ** 32 - 1, 7];
    expect(randomInt(3, () => values.shift()!)).toBe(1);
  });
});

describe('bidding', () => {
  it.each([
    [13, [3, 4, 2], 4],
    [13, [6, 6, 6], null],
    [2, [1, 1, 0], 0],
  ])('hand of %i after %j forbids %s', (size, bids, forbidden) => {
    const legal = getLegalBids([...bids, null], 3, 3, size);
    const all = Array.from({ length: size + 1 }, (_, i) => i);
    expect(legal).toEqual(all.filter((b) => b !== forbidden));
  });
  it('reports each bidding error and leaves the state alone', () => {
    let s = must(initializeGame(seats(4), 3), { type: 'DEAL', deck });
    const before = JSON.stringify(s);
    const bid = (playerId: string, b: number) => applyAction(s, { type: 'BID', playerId, bid: b });
    expect(bid('p1', 1)).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
    for (const b of [-1, 14, 1.5, NaN]) expect(bid('p0', b)).toEqual({ ok: false, error: 'INVALID_BID' });
    expect(applyAction(s, { type: 'PLAY', playerId: 'p0', cardId: 'H2' })).toEqual({ ok: false, error: 'WRONG_PHASE' });
    expect(JSON.stringify(s)).toBe(before);
    [3, 4, 2].forEach((b, i) => (s = must(s, { type: 'BID', playerId: `p${i}`, bid: b })));
    expect(bid('p3', 4)).toEqual({ ok: false, error: 'FORBIDDEN_BID' });
    s = must(s, { type: 'BID', playerId: 'p3', bid: 5 });
    expect(s.phase).toBe('PLAYING_TRICK');
    expect(s.turnIndex).toBe(0);
  });
});

describe('tricks and scoring', () => {
  it.each([['K♠ A♠ 2♥ Q♠', '2♥'], ['8♣ K♣ A♠ 3♣', 'K♣'], ['A♦ 5♥ J♥ K♦', 'J♥']])('%s is won by %s', (t, w) => {
    expect(trickWinner(trick(t)).card).toBe(card(w));
  });
  it('makes you follow suit only when you can', () => {
    const hand = ['A♠', '2♥', '9♦'].map(card);
    expect(getLegalCards(hand, trick('3♠'))).toEqual([card('A♠')]);
    expect(getLegalCards(hand, trick('3♣'))).toEqual(hand);
    expect(getLegalCards(hand, [])).toEqual(hand);
    expect(beats(card('A♦'), card('2♠'))).toBe(false);
  });
  it('scores exact bids only', () => {
    expect([0, 1, 5, 13].map((b) => roundScore(b, b))).toEqual([10, 21, 65, 153]);
    expect(roundScore(2, 3)).toBe(0);
    expect(getWinners([5, 9, 9, 1].map((totalScore) => ({ totalScore })))).toEqual([1, 2]);
  });
});

function playRandomGame(n: number, seed: number) {
  const rnd = mulberry32(seed);
  const pick = <T,>(a: T[]): T => a[randomInt(a.length, rnd)]!;
  let s = initializeGame(seats(n), randomInt(n, rnd));
  let steps = 0;
  while (s.phase !== 'GAME_COMPLETE') {
    const id = s.players[s.turnIndex]!.id;
    const view = getPlayerVisibleState(s, id);
    const prev = s;
    if (s.phase === 'DEALING') s = must(s, { type: 'DEAL', deck: shuffle(deck, rnd) });
    else if (s.phase === 'BIDDING') s = must(s, { type: 'BID', playerId: id, bid: pick(view.legalBids) });
    else if (s.phase === 'PLAYING_TRICK') s = must(s, { type: 'PLAY', playerId: id, cardId: pick(view.legalCardIds) });
    else if (s.phase === 'TRICK_COMPLETE') s = must(s, { type: 'COLLECT_TRICK' });
    else {
      s = must(s, { type: 'NEXT_ROUND' });
      if (s.dealerIndex !== (prev.dealerIndex + 1) % n) throw new Error('dealer');
    }
    steps++;
    check(s, n, steps);
  }
  if (s.history.length !== s.totalRounds) throw new Error('rounds');
  s.players.forEach((p, i) => {
    if (p.totalScore !== s.history.reduce((t, r) => t + r.results[i]!.roundScore, 0)) throw new Error('totals');
  });
}

function check(s: GameState, n: number, steps: number) {
  if (s.version !== steps) throw new Error('version');
  if (s.phase === 'DEALING') return;
  const all = [...s.hands.flat(), ...s.undealt, ...s.currentTrick.map((p) => p.card), ...s.completedTricks.flatMap((t) => t.plays.map((p) => p.card))];
  if (!isValidDeck(all)) throw new Error('cards lost or duplicated');
  if (s.completedTricks.some((t) => new Set(t.plays.map((p) => p.playerIndex)).size !== n)) throw new Error('trick');
  if (s.tricksWon.reduce((a, b) => a + b) !== s.completedTricks.length) throw new Error('tricks won');
  if (s.phase !== 'BIDDING' && s.bids.reduce<number>((a, b) => a + b!, 0) === s.cardsPerPlayer) throw new Error('bid total');
  if (s.phase === 'ROUND_COMPLETE' || s.phase === 'GAME_COMPLETE') {
    if (s.completedTricks.length !== s.cardsPerPlayer) throw new Error('trick count');
    if (s.bids.every((b, i) => b === s.tricksWon[i])) throw new Error('nobody missed');
  }
}

describe('random full games', () => {
  it.each([4, 5, 6, 7, 8])('1,000 games with %i players keep every invariant', (n) => {
    for (let seed = 0; seed < 1000; seed++) playRandomGame(n, seed * 10 + n);
  }, 120_000);
});

it('a view never contains a hidden card', () => {
  const s = must(initializeGame(seats(5), 0), { type: 'DEAL', deck: shuffle(deck, mulberry32(3)) });
  const text = JSON.stringify(getPlayerVisibleState(s, 'p1'));
  const hidden = [...s.hands.filter((_, i) => i !== 1).flat(), ...s.undealt];
  expect(hidden).toHaveLength(42);
  hidden.forEach((c) => expect(text).not.toContain(`"${c.id}"`));
});
