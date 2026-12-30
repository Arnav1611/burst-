import { describe, expect, it } from 'vitest';
import { applyAction, createDeck, getPlayerVisibleState, initializeGame, mulberry32, randomInt, shuffle, type PlayerView } from '@burst/game-engine';
import { chooseBid, chooseCard, expectedTricks } from '../src';

type Kind = 'ai' | 'random';
function hits(kinds: Kind[], games: number) {
  const hit = kinds.map(() => 0);
  let rounds = 0;
  for (let seed = 0; seed < games; seed++) {
    const rnd = mulberry32(seed + 1);
    let s = initializeGame(kinds.map((_, i) => ({ id: `${i}`, name: `${i}` })), randomInt(kinds.length, rnd));
    while (s.phase !== 'GAME_COMPLETE') {
      const playerId = `${s.turnIndex}`;
      const view = getPlayerVisibleState(s, playerId);
      const ai = kinds[s.turnIndex] === 'ai';
      const r = applyAction(s,
        s.phase === 'DEALING' ? { type: 'DEAL', deck: shuffle(createDeck(), rnd) }
        : s.phase === 'BIDDING' ? { type: 'BID', playerId, bid: ai ? chooseBid(view) : view.legalBids[randomInt(view.legalBids.length, rnd)]! }
        : s.phase === 'PLAYING_TRICK' ? { type: 'PLAY', playerId, cardId: ai ? chooseCard(view).id : view.legalCardIds[randomInt(view.legalCardIds.length, rnd)]! }
        : s.phase === 'TRICK_COMPLETE' ? { type: 'COLLECT_TRICK' } : { type: 'NEXT_ROUND' });
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    rounds += s.totalRounds;
    s.history.forEach((h) => h.results.forEach((x, i) => x.bid === x.tricksWon && hit[i]!++));
  }
  return hit.map((h) => h / rounds);
}

describe('AI', () => {
  it('matches the worked example in GAME_LOGIC.md 9.2', () => {
    const deck = createDeck();
    const view = {
      myIndex: 0, dealerIndex: 3, cardsPerPlayer: 5, players: [{}, {}, {}, {}], bids: [null, null, null, null],
      hand: ['H14', 'H7', 'S14', 'S13', 'D4'].map((id) => deck.find((c) => c.id === id)),
      currentTrick: [], completedTricks: [], legalBids: [0, 1, 2, 3, 4, 5],
    } as unknown as PlayerView;
    expect(expectedTricks(view)).toBeCloseTo(3.58, 2);
    expect(chooseBid(view)).toBe(4);
  });
  it.each([4, 5, 6, 7, 8])('plays only legal moves with %i players', (n) => {
    hits(Array(n).fill('ai'), 40);
  }, 60_000);
  it('has the strength GAME_LOGIC.md 9.4 reports', () => {
    const mixed = hits(['ai', 'random', 'random', 'random'], 300);
    const all = hits(['ai', 'ai', 'ai', 'ai'], 300);
    console.log('one AI', mixed, 'four AIs', all);
    expect(mixed[0]).toBeGreaterThan(0.4);
    expect(mixed[1]).toBeLessThan(0.22);
    expect(all[0]).toBeGreaterThan(0.4);
  }, 60_000);
});
