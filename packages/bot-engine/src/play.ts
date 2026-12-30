import { TRUMP, beats, trickWinner, type Card, type PlayerView } from '@burst/game-engine';
import { Memory } from './memory';

const power = (c: Card): number => c.rank + (c.suit === TRUMP ? 13 : 0);
const lowest = (cards: Card[]): Card => cards.reduce((a, b) => (power(b) < power(a) ? b : a));
const highest = (cards: Card[]): Card => cards.reduce((a, b) => (power(b) > power(a) ? b : a));

export function chooseCard(view: PlayerView): Card {
  const legal = view.hand.filter((c) => view.legalCardIds.includes(c.id));
  if (legal.length === 0) throw new Error('Not this player\'s turn to play');
  if (legal.length === 1) return legal[0]!;

  const need = view.bids[view.myIndex]! - view.tricksWon[view.myIndex]!;
  if (need < 0) return lowest(legal);

  const memory = new Memory(view);
  if (view.currentTrick.length === 0)
    return need > 0 ? leadToWin(view, legal, need, memory) : leadToLose(legal, memory);

  const best = trickWinner(view.currentTrick).card;
  const winners = legal.filter((c) => beats(c, best));
  const losers = legal.filter((c) => !beats(c, best));
  const last = view.currentTrick.length === view.players.length - 1;

  if (need === 0) {
    if (losers.length > 0) return highest(losers);
    return last ? highest(winners) : lowest(winners);
  }

  if (winners.length === 0) return lowest(legal);
  if (last) return lowest(winners);
  const masters = winners.filter((c) => memory.isMaster(c));
  if (masters.length > 0) return lowest(masters);
  if (need >= view.hand.length) return highest(winners);
  const likely = winners.filter((c) => c.suit === TRUMP || memory.higherUnseen(c) <= 1);
  if (likely.length > 0) return lowest(likely);
  return lowest(losers.length > 0 ? losers : winners);
}

function leadToWin(view: PlayerView, legal: Card[], need: number, memory: Memory): Card {
  const side = legal.filter((c) => c.suit !== TRUMP);
  const hearts = legal.filter((c) => c.suit === TRUMP);
  const sideMasters = side.filter((c) => memory.isMaster(c));
  if (sideMasters.length > 0) return highest(sideMasters);
  const heartMasters = hearts.filter((c) => memory.isMaster(c));
  if (heartMasters.length > 0) return highest(heartMasters);
  if (need >= view.hand.length) return highest(legal);
  if (hearts.length > legal.length / 2) return highest(hearts);
  return lowest(side.length > 0 ? side : legal);
}

function leadToLose(legal: Card[], memory: Memory): Card {
  const score = (c: Card) =>
    2 * memory.higherUnseen(c) - c.rank / 14 - (c.suit === TRUMP ? 3 : 0);
  return legal.reduce((a, b) => (score(b) > score(a) ? b : a));
}
