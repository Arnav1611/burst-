# Burst

Online multiplayer version of Burst for Android, iOS and the browser. The rules are in
[docs/GAME_LOGIC.md](docs/GAME_LOGIC.md).

## Try it

Needs Node 22.13 or newer.

```
npm install
npm run play
```

Open the address it prints. Friends on the same Wi-Fi can open the "same Wi-Fi" address on their
phones. Create a room, share the code, and start. AI players take any open seats.

## Develop

| Command | What it does |
|---|---|
| `npm run server` | Game server on port 8787 |
| `npm start` | Expo. Run it beside the server, then open the app on a phone, an emulator or the browser |
| `npm test` | Rules, AI and server tests |
| `npm run typecheck` | Type check |
| `npm run e2e -- <folder> look` | Plays in real browsers and saves screenshots. Also `full` and `eight`. Run `npm run build:web` first |

## Layout

| Folder | Content |
|---|---|
| `packages/game-engine` | Rules and state machine (GAME_LOGIC.md 2 to 8) |
| `packages/bot-engine` | AI (GAME_LOGIC.md 9) |
| `packages/room` | One online table: seats, timers, AI turns, reconnection, and the message format |
| `server/src` | Rooms (`hub.ts`), and the Node server with room files and the browser version |
| `server/cloudflare` | The same rooms on Cloudflare |
| `src/app`, `src/components`, `src/game` | Screens and the connection to the server |

## How online play works

- The server holds the only full copy of each game. Each phone receives just its own `PlayerView`,
  so other hands never leave the server.
- A move carries an action id and the game version. A repeated move is answered again but never
  played twice, and a late one is refused.
- A dropped player's seat is kept. After 20 seconds the AI plays for them until they return.
- A turn may take 45 seconds. Then the AI plays, until the player taps to return.
- A player who leaves for good is replaced by the AI. If the host goes, the next person is host.
- The game pauses when nobody is connected. An empty room is removed after 30 minutes.
- Rooms are saved after each move, so games survive a server restart.

The timings are in `packages/room/src/room.ts`.

## Put it online

**Cloudflare, free and without a card:** in Workers & Pages, import the repository and deploy.
`wrangler.jsonc` holds every setting. Its `name` must match the project's name on Cloudflare. Each
push to the main branch updates the site. Games are saved, so they continue after an update. To try
it on your own computer, run `npx wrangler dev`.

**Render, free:** connect the repository as a Blueprint. `render.yaml` holds every setting, and each
push to the main branch updates the site. The free plan sleeps after 15 minutes without players,
takes about a minute to wake, and loses running games when it restarts.

**Any other host:**

Run the `Dockerfile` on any host that allows WebSockets, with a disk at `/data`. Run one copy only,
because rooms live in that process.

| Variable | Use |
|---|---|
| `PORT`, `DATA_DIR` | Port and folder for saved rooms |
| `TURN_SECONDS` | Time for a turn, default 45 |
| `CLIENT_IP_HEADER` | Header with the player's address, when the host's proxy sets one |
| `TRUST_PROXY=1` | Set when the host puts its own proxy in front |

For phone apps, set `EXPO_PUBLIC_SERVER_URL=https://your-server` and build with
`npx eas-cli build --profile preview --platform android` for an installable APK. Use an https
address: phones block unencrypted connections in released apps. Change `com.burst.cardgame` in
`app.json` to your own id before publishing to a store.

## Credits

Court card art: Adrian Kennard's playing cards, CC0, through `@letele/playing-cards`. Font: Barlow,
SIL Open Font License. The room, table and hand are cut from the project's design image, and the
standing card fans in `assets/fans` are 3D renders.
