import { SUITS, TRUMP, type PlayerView } from '@burst/game-engine';
import { Memory } from './memory';

export function expectedTricks(view: PlayerView): number {
  const { hand, cardsPerPlayer } = view;
  const players = view.players.length;
  const memory = new Memory(view);
  const p = (cardsPerPlayer * (players - 1)) / (52 - cardsPerPlayer);
  const leadsFirst = (view.dealerIndex + 1) % players === view.myIndex;
  const access = leadsFirst || cardsPerPlayer >= 4 ? 1 : cardsPerPlayer === 1 ? 0.3 : 0.65;
  const ruff = players === 4 ? 0.93 : 0.85;
  const length = (suit: string) => hand.filter((c) => c.suit === suit).length;

  let expected = 0;
  for (const card of hand) {
    const top = (1 - p) ** memory.higherUnseen(card);
    const crowding = Math.max(0.3, 1 - 0.14 * Math.max(0, length(card.suit) - 3));
    expected += card.suit === TRUMP ? top : top * access * crowding * ruff;
  }

  if (cardsPerPlayer >= 4) {
    const spare = Math.max(0, length(TRUMP) - cardsPerPlayer / 4);
    const shortness = SUITS.filter((s) => s !== TRUMP).reduce(
      (sum, s) => sum + Math.max(0, 2 - length(s)),
      0,
    );
    expected += 0.45 * spare + 0.35 * Math.min(spare, shortness);
  }

  const earlier = view.bids.filter((b) => b !== null);
  if (earlier.length > 0) {
    const claimed = earlier.reduce((a, b) => a + b, 0);
    expected -= 0.12 * (claimed - (cardsPerPlayer * earlier.length) / players);
  }
  return expected;
}

/** The legal bid nearest to the expected tricks. */
export function chooseBid(view: PlayerView): number {
  if (view.legalBids.length === 0) throw new Error('Not this player\'s turn to bid');
  const expected = expectedTricks(view);
  return view.legalBids.reduce((best, bid) =>
    Math.abs(bid - expected) < Math.abs(best - expected) ? bid : best,
  );
}
