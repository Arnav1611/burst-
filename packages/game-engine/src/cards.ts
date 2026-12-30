export type Suit = 'S' | 'H' | 'D' | 'C';
/** 2 to 10 as numbers, J = 11, Q = 12, K = 13, A = 14 */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
/** Suit letter plus rank, for example "H11" for the Jack of Hearts */
export type CardId = string;
export interface Card {
  id: CardId;
  suit: Suit;
  rank: Rank;
}

export const TRUMP: Suit = 'H';
export const SUITS: readonly Suit[] = ['H', 'S', 'D', 'C'];
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export const createDeck = (): Card[] =>
  SUITS.flatMap((suit) => RANKS.map((rank) => ({ id: `${suit}${rank}`, suit, rank })));

const FULL_DECK = new Map(createDeck().map((c) => [c.id, c]));

export const isValidDeck = (deck: readonly Card[]): boolean =>
  deck.length === 52 &&
  new Set(deck.map((c) => c.id)).size === 52 &&
  deck.every((c) => {
    const real = FULL_DECK.get(c.id);
    return real !== undefined && real.suit === c.suit && real.rank === c.rank;
  });

export const rankLabel = (rank: Rank): string =>
  ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[rank as number] ?? String(rank);
export const suitSymbol = (suit: Suit): string => ({ S: '♠', H: '♥', D: '♦', C: '♣' })[suit];
export const cardLabel = (card: Card): string => rankLabel(card.rank) + suitSymbol(card.suit);
