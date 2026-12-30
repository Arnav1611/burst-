import { isValidDeck, type Card } from './cards';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  cardsInRound,
  forbiddenBid,
  getLegalCards,
  initialCards,
  roundScore,
  trickWinner,
} from './rules';
import type { ApplyResult, GameAction, GameError, GameState } from './types';

export function initializeGame(
  players: readonly { id: string; name: string }[],
  dealerIndex: number,
): GameState {
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error(`Burst needs 4 to 8 players, got ${n}`);
  if (new Set(players.map((p) => p.id)).size !== n) throw new Error('Player ids must be unique');
  if (!Number.isInteger(dealerIndex) || dealerIndex < 0 || dealerIndex >= n)
    throw new Error('Dealer is not a seat');
  return {
    version: 0,
    phase: 'DEALING',
    players: players.map(({ id, name }) => ({ id, name, totalScore: 0 })),
    round: 1,
    totalRounds: initialCards(n),
    cardsPerPlayer: initialCards(n),
    dealerIndex,
    turnIndex: (dealerIndex + 1) % n,
    hands: players.map(() => []),
    undealt: [],
    bids: players.map(() => null),
    tricksWon: players.map(() => 0),
    currentTrick: [],
    completedTricks: [],
    history: [],
  };
}

const fail = (error: GameError): ApplyResult => ({ ok: false, error });

/** The only function that changes the game. Never modifies its input. */
export function applyAction(state: GameState, action: GameAction): ApplyResult {
  const n = state.players.length;
  const done = (changes: Partial<GameState>): ApplyResult => ({
    ok: true,
    state: { ...state, ...changes, version: state.version + 1 },
  });

  switch (action.type) {
    case 'DEAL': {
      if (state.phase !== 'DEALING') return fail('WRONG_PHASE');
      if (!isValidDeck(action.deck)) return fail('INVALID_DECK');
      const hands: Card[][] = state.players.map(() => []);
      const dealt = state.cardsPerPlayer * n;
      for (let i = 0; i < dealt; i++) hands[(state.dealerIndex + 1 + i) % n]!.push(action.deck[i]!);
      return done({
        phase: 'BIDDING',
        hands,
        undealt: action.deck.slice(dealt),
        bids: state.players.map(() => null),
        tricksWon: state.players.map(() => 0),
        currentTrick: [],
        completedTricks: [],
        turnIndex: (state.dealerIndex + 1) % n,
      });
    }

    case 'BID': {
      if (state.phase !== 'BIDDING') return fail('WRONG_PHASE');
      const seat = state.turnIndex;
      if (state.players[seat]!.id !== action.playerId) return fail('NOT_YOUR_TURN');
      const { bid } = action;
      if (!Number.isInteger(bid) || bid < 0 || bid > state.cardsPerPlayer) return fail('INVALID_BID');
      if (bid === forbiddenBid(state.bids, seat, state.dealerIndex, state.cardsPerPlayer))
        return fail('FORBIDDEN_BID');
      return done({
        bids: state.bids.map((b, i) => (i === seat ? bid : b)),
        phase: seat === state.dealerIndex ? 'PLAYING_TRICK' : 'BIDDING',
        // After the dealer this is the seat to the dealer's left, who leads.
        turnIndex: (seat + 1) % n,
      });
    }

    case 'PLAY': {
      if (state.phase !== 'PLAYING_TRICK') return fail('WRONG_PHASE');
      const seat = state.turnIndex;
      if (state.players[seat]!.id !== action.playerId) return fail('NOT_YOUR_TURN');
      const hand = state.hands[seat]!;
      const card = hand.find((c) => c.id === action.cardId);
      if (!card) return fail('CARD_NOT_IN_HAND');
      if (!getLegalCards(hand, state.currentTrick).includes(card)) return fail('MUST_FOLLOW_SUIT');
      const currentTrick = [...state.currentTrick, { playerIndex: seat, card }];
      const complete = currentTrick.length === n;
      return done({
        hands: state.hands.map((h, i) => (i === seat ? h.filter((c) => c !== card) : h)),
        currentTrick,
        phase: complete ? 'TRICK_COMPLETE' : 'PLAYING_TRICK',
        turnIndex: complete ? trickWinner(currentTrick).playerIndex : (seat + 1) % n,
      });
    }

    case 'COLLECT_TRICK': {
      if (state.phase !== 'TRICK_COMPLETE') return fail('WRONG_PHASE');
      const winnerIndex = trickWinner(state.currentTrick).playerIndex;
      const tricksWon = state.tricksWon.map((t, i) => (i === winnerIndex ? t + 1 : t));
      const collected = {
        tricksWon,
        completedTricks: [...state.completedTricks, { plays: state.currentTrick, winnerIndex }],
        currentTrick: [],
        turnIndex: winnerIndex,
      };
      if (state.hands[0]!.length > 0) return done({ ...collected, phase: 'PLAYING_TRICK' });

      const results = state.players.map((p, i) => {
        const bid = state.bids[i]!;
        const score = roundScore(bid, tricksWon[i]!);
        return {
          bid,
          tricksWon: tricksWon[i]!,
          roundScore: score,
          totalScore: p.totalScore + score,
        };
      });
      return done({
        ...collected,
        phase: state.round === state.totalRounds ? 'GAME_COMPLETE' : 'ROUND_COMPLETE',
        players: state.players.map((p, i) => ({ ...p, totalScore: results[i]!.totalScore })),
        history: [
          ...state.history,
          {
            round: state.round,
            cardsPerPlayer: state.cardsPerPlayer,
            dealerIndex: state.dealerIndex,
            results,
          },
        ],
      });
    }

    case 'NEXT_ROUND': {
      if (state.phase !== 'ROUND_COMPLETE') return fail('WRONG_PHASE');
      const dealerIndex = (state.dealerIndex + 1) % n;
      return done({
        phase: 'DEALING',
        round: state.round + 1,
        cardsPerPlayer: cardsInRound(n, state.round + 1),
        dealerIndex,
        turnIndex: (dealerIndex + 1) % n,
        hands: state.players.map(() => []),
        undealt: [],
        bids: state.players.map(() => null),
        tricksWon: state.players.map(() => 0),
        currentTrick: [],
        completedTricks: [],
      });
    }
  }
}
