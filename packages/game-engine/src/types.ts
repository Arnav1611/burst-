import type { Card, CardId } from './cards';

export type Phase =
  | 'WAITING_FOR_PLAYERS'
  | 'INITIALIZING'
  | 'DEALING'
  | 'BIDDING'
  | 'PLAYING_TRICK'
  | 'TRICK_COMPLETE'
  | 'ROUND_COMPLETE'
  | 'GAME_COMPLETE';

export interface Player {
  id: string;
  name: string;
  totalScore: number;
}
export interface PlayedCard {
  playerIndex: number;
  card: Card;
}
export interface CompletedTrick {
  plays: PlayedCard[];
  winnerIndex: number;
}
export interface RoundResult {
  round: number;
  cardsPerPlayer: number;
  dealerIndex: number;
  /** One entry per seat */
  results: { bid: number; tricksWon: number; roundScore: number; totalScore: number }[];
}

/** Every array indexed by player uses the seat number. */
export interface GameState {
  version: number;
  phase: Phase;
  players: Player[];
  round: number;
  totalRounds: number;
  cardsPerPlayer: number;
  dealerIndex: number;
  turnIndex: number;
  hands: Card[][];
  undealt: Card[];
  bids: (number | null)[];
  tricksWon: number[];
  currentTrick: PlayedCard[];
  completedTricks: CompletedTrick[];
  history: RoundResult[];
}

export type GameAction =
  | { type: 'DEAL'; deck: Card[] }
  | { type: 'BID'; playerId: string; bid: number }
  | { type: 'PLAY'; playerId: string; cardId: CardId }
  | { type: 'COLLECT_TRICK' }
  | { type: 'NEXT_ROUND' };

export type GameError =
  | 'WRONG_PHASE'
  | 'NOT_YOUR_TURN'
  | 'INVALID_BID'
  | 'FORBIDDEN_BID'
  | 'CARD_NOT_IN_HAND'
  | 'MUST_FOLLOW_SUIT'
  | 'INVALID_DECK';

export type ApplyResult = { ok: true; state: GameState } | { ok: false; error: GameError };

/** Everything one player may know. Safe to send to that player's device. */
export interface PlayerView {
  version: number;
  phase: Phase;
  myIndex: number;
  players: { id: string; name: string; totalScore: number; cardCount: number }[];
  round: number;
  totalRounds: number;
  cardsPerPlayer: number;
  dealerIndex: number;
  turnIndex: number;
  hand: Card[];
  bids: (number | null)[];
  tricksWon: number[];
  currentTrick: PlayedCard[];
  completedTricks: CompletedTrick[];
  history: RoundResult[];
  /** Empty unless it is this player's turn to bid */
  legalBids: number[];
  /** Empty unless it is this player's turn to play */
  legalCardIds: CardId[];
}
