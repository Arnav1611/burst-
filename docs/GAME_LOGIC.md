# Burst: Game Logic and Algorithm Report

This report describes how the offline game works as currently implemented: the rules, the
state machine, each algorithm, the AI, and the parts that drive them inside the app.

## 1. Overview

| Item | Value |
|---|---|
| Players offline | 4 (1 human, 3 AI) |
| Players supported by the engine | 4 to 8 |
| Deck | 52 cards, no jokers |
| Trump | Hearts, always |
| Rank order | A K Q J 10 9 8 7 6 5 4 3 2 |
| Rounds (4 players) | 13, hand size 13 down to 1 |
| Goal | Win exactly the number of tricks you bid |

### Code layout

| Part | Folder | Responsibility |
|---|---|---|
| Game engine | `packages/game-engine` | Rules and state changes. No UI, storage or timers |
| AI | `packages/bot-engine` | Chooses bids and cards from a player's view |
| Controller and store | `src/game` | Timing, AI turns, shuffling, saving |
| Storage | `src/storage` | SQLite save and settings |
| Screens | `src/app`, `src/components` | Display and taps |

```mermaid
flowchart LR
  UI[Screens] -->|action| S[Store]
  C[Controller] -->|action| S
  S -->|applyAction| E[Game engine]
  E -->|new state| S
  S --> DB[(SQLite)]
  S --> UI
  C -->|PlayerView| B[AI]
  B -->|bid or card| C
```

## 2. State machine

```mermaid
stateDiagram-v2
  [*] --> DEALING: initializeGame
  DEALING --> BIDDING: DEAL
  BIDDING --> BIDDING: BID
  BIDDING --> PLAYING_TRICK: dealer's BID
  PLAYING_TRICK --> PLAYING_TRICK: PLAY
  PLAYING_TRICK --> TRICK_COMPLETE: last PLAY of the trick
  TRICK_COMPLETE --> PLAYING_TRICK: COLLECT_TRICK, cards remain
  TRICK_COMPLETE --> ROUND_COMPLETE: COLLECT_TRICK, hand empty
  TRICK_COMPLETE --> GAME_COMPLETE: COLLECT_TRICK, final round
  ROUND_COMPLETE --> DEALING: NEXT_ROUND
  GAME_COMPLETE --> [*]
```

`WAITING_FOR_PLAYERS` and `INITIALIZING` exist in the type for online play but are not used offline.

### One function changes the state

```
applyAction(state, action) -> { ok: true, state } | { ok: false, error }
```

- The input state is never modified. A new one is returned.
- `version` goes up by one on each accepted action.
- A rejected action changes nothing.
- The same state and action always give the same result. Randomness enters only through the
  deck inside `DEAL`.

| Error | Meaning |
|---|---|
| `WRONG_PHASE` | The action does not fit the current phase |
| `NOT_YOUR_TURN` | Another player is due |
| `INVALID_BID` | Not a whole number from 0 to the hand size |
| `FORBIDDEN_BID` | The dealer's bid would make the total equal the tricks |
| `CARD_NOT_IN_HAND` | The player does not hold that card |
| `MUST_FOLLOW_SUIT` | The player holds the leading suit and played another |
| `INVALID_DECK` | The deck is not exactly the 52 cards |

### Main state fields

| Field | Content |
|---|---|
| `players` | Seats in clockwise order, each with a total score |
| `round`, `totalRounds`, `cardsPerPlayer` | Position in the game |
| `dealerIndex`, `turnIndex` | Seat numbers |
| `hands`, `undealt` | Hidden cards |
| `bids`, `tricksWon` | Current round |
| `currentTrick`, `completedTricks` | Cards on the table and already collected |
| `history` | Bid, tricks, round score and total for every finished round |

## 3. Setup and rounds

```
initialCards      = floor(52 / players)
totalRounds       = initialCards
cardsPerPlayer(R) = initialCards - R + 1
```

| Players | Rounds | First hand | Unused cards in round 1 |
|---|---|---|---|
| 4 | 13 | 13 | 0 |
| 5 | 10 | 10 | 2 |
| 6 | 8 | 8 | 4 |
| 7 | 7 | 7 | 3 |
| 8 | 6 | 6 | 4 |

The first dealer is chosen at random. After each round the dealer moves one seat clockwise:
`(dealerIndex + 1) % players`.

## 4. Shuffling and dealing

### Uniform random integer

Taking `random % n` favours small results when 2^32 is not a multiple of `n`. The engine
rejects the leftover range instead:

```
limit = 2^32 - (2^32 mod n)
repeat value = random32() until value < limit
return value mod n
```

### Fisher-Yates shuffle

```
for i from 51 down to 1:
    j = randomInt(i + 1)
    swap deck[i], deck[j]
```

Every ordering is equally likely given a uniform source. It runs in linear time.

- The app uses `expo-crypto` secure random values.
- Tests use a seeded generator (mulberry32), so any failing game can be replayed.

### Dealing

1. Check that the deck is exactly the 52 distinct cards.
2. Give one card at a time, clockwise from the dealer's left, until each hand is full.
3. Keep the rest in `undealt`. They are never shown or used.
4. Clear bids, tricks won and collected tricks. Totals carry over.

A full fresh deck is shuffled before every round.

## 5. Bidding

Order: the player left of the dealer first, clockwise, **dealer last**. Earlier bids are public.

Legal bids are `0 … cardsPerPlayer`. For the dealer only:

```
forbidden = cardsPerPlayer - (sum of the other bids)
legal     = all bids except forbidden
```

| Hand size | Earlier bids | Forbidden for dealer |
|---|---|---|
| 13 | 3, 4, 2 | 4 |
| 13 | 6, 6, 6 | none (-5 is outside the range) |
| 2 | 1, 1, 0 | 0 |

So the total of all bids never equals the number of tricks, and **at least one player misses
in every round**.

When the dealer has bid, the player to the dealer's left leads.

## 6. Playing a trick

### Legal cards

```
if the trick is empty:               any card
else if you hold the leading suit:   only cards of that suit
else:                                any card
```

There is no duty to win, trump or overtrump. Hearts may be led at any time.

### Winner

Card `c` beats the current best card `b` when:

```
same suit:       c.rank > b.rank
different suit:  c is a Heart
```

Start with the lead card as best and compare each later card in turn. This gives the highest
Heart if any Heart was played, otherwise the highest card of the leading suit.

| Cards in play order | Winner |
|---|---|
| K♠, A♠, 2♥, Q♠ | 2♥ |
| 8♣, K♣, A♠, 3♣ | K♣ |
| A♦, 5♥, J♥, K♦ | J♥ |

After the last card the game holds the finished trick (`TRICK_COMPLETE`) so it can be seen.
`COLLECT_TRICK` then adds one to the winner's count, stores the trick, and the winner leads.

## 7. Scoring and game end

```
roundScore = (tricksWon == bid) ? 11 * bid + 10 : 0
total     += roundScore
```

| Bid | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Score | 10 | 21 | 32 | 43 | 54 | 65 | 76 | 87 | 98 | 109 | 120 | 131 | 142 | 153 |

There are no partial points, penalties or bonuses. After the one-card round, everyone with the
highest total wins. There is no tiebreaker.

## 8. Hidden information

The AI and the screens of a player work from a `PlayerView`, built by
`getPlayerVisibleState(state, playerId)`.

| Visible | Hidden |
|---|---|
| Own hand | Other hands |
| Each player's card count and total | Undealt cards |
| Bids, tricks won | |
| Current and collected tricks | |
| Dealer, turn, round history | |
| Own legal bids or cards, on own turn | |

Fields are copied one by one, so a new secret field added to the state later is not exposed by
accident. A test checks that no hidden card id appears in a view. Online play can send this same
object to each client.

## 9. AI

The AI uses rules of thumb. It does not search ahead or simulate deals. Its constants were
chosen by hand.

### 9.1 What it remembers

From its hand and the public tricks of the current round:

- **Higher unseen cards:** for any card, how many higher cards of that suit it has neither seen
  nor holds.
- **Shown voids:** a player who did not follow the leading suit has none of that suit.
- **Ruff risk:** a side suit is risky if an opponent is void in it and not known to be out of Hearts.
- **Master card:** no higher card is unseen and there is no ruff risk.

### 9.2 Bidding

The AI estimates expected tricks by adding a win chance for each card.

```
p = cardsPerPlayer * (players - 1) / (52 - cardsPerPlayer)    share of unseen cards opponents hold
top = (1 - p) ^ higherUnseen(card)                            chance nothing higher is against you
```

This is an approximation that treats each higher card independently.

| Card | Contribution |
|---|---|
| Heart | `top` |
| Other suit | `top * access * crowding * ruff` |

| Factor | Value |
|---|---|
| `access` | 1 if leading first or hand is 4+; else 0.3 for one card, 0.65 for 2 or 3 |
| `crowding` | `max(0.3, 1 - 0.14 * max(0, suitLength - 3))` |
| `ruff` | 0.93 with 4 players, 0.85 with more |

With 4 or more cards, extra tricks are added for spare Hearts:

```
spare     = max(0, hearts - cardsPerPlayer / 4)
shortness = sum over non-Heart suits of max(0, 2 - length)
expected += 0.45 * spare + 0.35 * min(spare, shortness)
```

Then, if others have already bid:

```
claimed   = sum of earlier bids
fairShare = cardsPerPlayer * numberOfEarlierBids / players
expected -= 0.12 * (claimed - fairShare)
```

The bid is the legal value nearest to `expected`. This also handles the dealer's forbidden bid.

#### Worked example

Round 9 (5 cards), 4 players, bidding first. Hand: A♥ 7♥ A♠ K♠ 4♦. Here `p = 15/47 = 0.319`.

| Card | Higher unseen | Contribution |
|---|---|---|
| A♥ | 0 | 1.00 |
| 7♥ | 6 | 0.10 |
| A♠ | 0 | 0.93 |
| K♠ | 0 (holds the Ace) | 0.93 |
| 4♦ | 10 | 0.02 |
| Spare Hearts (0.75) | | 0.34 |
| Short suits | | 0.26 |
| **Total** | | **3.58, so the AI bids 4** |

### 9.3 Choosing a card

`need = bid - tricksWon`. For comparing cards, `power = rank`, plus 13 for a Heart.

```mermaid
flowchart TD
  A{Only one legal card?} -->|yes| Z[Play it]
  A -->|no| B{need < 0: already over?}
  B -->|yes| L[Play lowest]
  B -->|no| C{Leading?}
  C -->|yes| D[Lead rules]
  C -->|no| E{need > 0?}
  E -->|yes| F[Try to win]
  E -->|no| G[Try to lose]
```

**Leading when it still needs tricks**, first rule that applies:

1. Highest master card outside Hearts, before it can be trumped.
2. Highest master Heart.
3. If it needs every remaining trick, the highest card.
4. If more than half its cards are Hearts, the highest Heart.
5. Otherwise the lowest card outside Hearts, or lowest overall.

**Leading when the bid is met:** play the card most likely to be beaten, scored as
`2 * higherUnseen - rank/14`, minus 3 for a Heart.

**Following when it needs tricks:**

1. Cannot beat the current winner: play the lowest card.
2. Last to play: win with the cheapest winning card.
3. Has a winning master card: play the lowest such card.
4. Needs every remaining trick: play the highest winner.
5. Has a winner likely to hold (a Heart, or at most one higher card unseen): play the lowest such.
6. Otherwise duck with the lowest losing card, or the lowest winner if none loses.

**Following when the bid is met (including a bid of 0):**

1. Can lose: play the **highest** losing card, to get rid of dangerous cards.
2. Forced to be winning and last: play the highest, since the trick is taken anyway.
3. Forced to be winning, others still to play: play the lowest, hoping to be overtaken.

### 9.4 Measured strength

Share of rounds in which the exact bid was hit, 4 players, seeded games:

| Setup | Rate |
|---|---|
| One AI against three random players | 45% (random players: 16%) |
| Four AIs | 46% |

This shows it plays far better than chance. It has not been measured against people.

### 9.5 Known weaknesses

- It does not use opponents' bids or tricks during play, for example to force an opponent over
  their bid.
- Void knowledge affects only whether a card counts as a master, not how it follows.
- It plans one card at a time.

## 10. Controller, saving and screens

### Automatic moves

| Phase | Delay | Move |
|---|---|---|
| `DEALING` | 250 ms | Shuffle and deal |
| `BIDDING`, AI turn | 650 ms | AI bid |
| `PLAYING_TRICK`, AI turn | 600 ms | AI card |
| `TRICK_COMPLETE` | 1400 ms | Collect the trick |

One timer runs at a time. It is cancelled when the game screen loses focus, the score history
is open, or the app is not in the foreground. On the human's turn there is no timer.

### Saving

- The whole state is written to SQLite after every accepted action, with a schema version.
- One saved game. A new game replaces it after confirmation.
- A save that cannot be parsed, or has another schema version, is deleted and the player is told.

### Input

- A card is played with two taps: lift, then play. Illegal cards are dimmed.
- The bid panel shows every value and disables the forbidden one.
- The engine validates every action again, so a late or repeated tap has no effect.

### Animation

Cards fade and slide in on the deal, move from the player's seat to the centre, and move
towards the winner. Reduced animation (app setting or system setting) removes the movement.

## 11. Testing

| Test | What it checks |
|---|---|
| Rule tests | Deck, shuffle, dealing, bidding, follow suit, winners, scoring, views |
| Random full games | 1,000 games for each of 4 to 8 players with random legal moves |
| AI tests | Only legal moves for 4 to 8 players, and strength against random play |

Invariants checked after every action in the random games:

- The 52 cards are all accounted for, with no duplicates.
- Each collected trick has one card from every player.
- Tricks won add up to tricks collected.
- The bid total never equals the hand size.
- A round has exactly as many tricks as the hand size, and at least one player misses.
- The dealer rotates correctly and totals match the history.

Run with `npm test`.

## 12. Limits of the current build

- Not yet tested on a physical phone. SQLite saving and secure shuffling on Android are unexercised.
- Performance on low-end devices has not been measured.
- Online multiplayer is not built. It will need action ids and reconnection handling.
- A save is checked only for schema version and basic shape, not for rule consistency.
- If you leave the game after the last round without opening the results, the app offers no way
  back to them.
