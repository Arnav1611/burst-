/** Plays Burst in real browsers against a real server. Usage: npx tsx scripts/e2e.ts <screenshot folder> [look|full|eight|photo] */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { startServer } from '../server/src/server';

const out = process.argv[2]!;
const full = process.argv[3] === 'full';
const photo = process.argv[3] === 'photo'; // The shape of docs/table-design.png
const eight = process.argv[3] === 'eight'; // The most players on a small screen

async function main() {
  const options: Parameters<typeof startServer>[0] = {
    port: 0,
    dataDir: mkdtempSync(join(tmpdir(), 'burst-e2e-')),
    webDir: resolve(__dirname, '../dist'),
    timings: full ? { deal: 20, aiBid: 20, aiPlay: 20, collect: 60 } : eight ? { aiBid: 50, aiPlay: 50 } : {},
    messagesPerSecond: 200,
  };
  let server = await startServer(options);
  const url = `http://localhost:${server.port}`;
  const browser = await chromium.launch();
  const errors: string[] = [];
  const phone = async (name: string, path = '/') => {
    const context = await browser.newContext({ viewport: eight ? { width: 360, height: 640 } : photo ? { width: 378, height: 672 } : { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: full ? 'reduce' : 'no-preference' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
    await page.goto(url + path);
    await page.getByLabel('Your name').fill(name);
    return page;
  };
  const shot = (p: Page, n: string) => p.screenshot({ path: join(out, `${n}.png`) });
  const button = (p: Page, n: string | RegExp) => p.getByRole('button', { name: n });

  /** Does whatever the screen allows. Returns false when it is not this player's move. */
  const move = async (p: Page): Promise<boolean> => {
    const next = button(p, /^Next round/);
    if (await next.count()) return next.click({ timeout: 1000 }).then(() => true, () => false);
    const bids = p.locator('[role=button][aria-label^="Bid "]:not([aria-disabled=true])');
    const n = await bids.count();
    if (n) return bids.nth(Math.floor(n / 4)).click({ timeout: 1000 }).then(() => true, () => false);
    const card = p.locator('[role=button][aria-label*="♠"]:not([aria-disabled=true]),[role=button][aria-label*="♥"]:not([aria-disabled=true]),[role=button][aria-label*="♦"]:not([aria-disabled=true]),[role=button][aria-label*="♣"]:not([aria-disabled=true])').first();
    if (!(await card.count())) return false;
    // Tap a spot where the card is really on top, as a finger would.
    const tap = async () => {
      const spot = await card.evaluate((el) => {
        const r = el.getBoundingClientRect();
        for (let y = r.top + 6; y < r.bottom; y += 8)
          for (let x = r.left + 4; x < r.right; x += 4)
            if (document.elementFromPoint(x + 5, y)?.closest('[role=button]') === el && document.elementFromPoint(x - 3, y)?.closest('[role=button]') === el) return { x, y };
        return null;
      }, undefined, { timeout: 1000 });
      if (!spot) throw new Error('A playable card cannot be tapped');
      await p.mouse.click(spot.x, spot.y);
    };
    return tap().then(tap).then(() => true, () => false);
  };

  const a = await phone('Arnav');
  await a.waitForTimeout(600);
  await shot(a, '1-home');
  // The hand shade shows at once and is remembered.
  const shade = (p: Page, n: string) => p.getByRole('radio', { name: n });
  const mine = eight ? 'Dark' : photo ? 'Medium' : 'Light';
  for (const n of ['Medium', 'Dark', mine]) {
    await shade(a, n).click();
    await a.locator(`img[src*="hand-${n.toLowerCase()}-front"]`).waitFor({ state: 'attached' });
    await a.waitForTimeout(150);
    await shot(a, `1-home-${n.toLowerCase()}`);
  }
  await a.reload();
  if ((await shade(a, mine).getAttribute('aria-checked')) !== 'true') throw new Error('The hand shade was not remembered');
  await button(a, 'Create room').click();
  await a.getByText('Room code').waitFor();
  const code = [...server.rooms.keys()][0]!;
  const b = await phone('Friend', `/join/${code.toLowerCase()}`);
  await shot(b, '2-join');
  await button(b, 'Join room').click();
  await a.getByText('Friend', { exact: true }).waitFor();
  await shot(a, '3-lobby');
  if (eight) for (let i = 0; i < 4; i++) await button(a, '+').click();
  if (eight) await a.getByText('8 players').waitFor();
  await button(a, 'Start game').click();

  if (full) {
    const started = Date.now();
    while ((await a.getByText(/wins?!$/).count()) === 0) {
      if (Date.now() - started > 240_000) throw new Error('The game did not finish');
      await Promise.all([move(a), move(b)]);
      await a.waitForTimeout(15);
    }
    await shot(a, '8-game-over');
    await button(a, 'Play again').click();
    await a.getByText('Open seat').first().waitFor();
    console.log(`Whole game finished in ${Math.round((Date.now() - started) / 1000)} s`);
  } else {
    const both = async (until: () => Promise<boolean>, limit = 60_000) => {
      const end = Date.now() + limit;
      while (!(await until())) {
        if (Date.now() > end) throw new Error('Timed out');
        if (!(await move(b))) await a.waitForTimeout(60);
      }
    };
    await both(async () => (await a.getByText('How many tricks will you win?').count()) > 0);
    await a.waitForTimeout(700);
    await shot(a, '4-bidding');
    await move(a);
    await both(async () => (await a.getByText(/^YOUR TURN ▪ (PLAY|FOLLOW)/).count()) > 0);
    await a.waitForTimeout(500);
    await shot(a, '5-your-turn');
    await move(a);
    await both(async () => (await a.getByText(/THE TRICK$/).count()) > 0);
    await a.waitForTimeout(500);
    await shot(a, '6-trick');
    await button(a, 'Menu').click();
    await shot(a, '7-menu');
    await button(a, 'Close').click();
    if (eight) {
      await both(async () => (await a.getByText(/results$/).count()) > 0 || ((await move(a)), false));
      await shot(a, '8-results');
    }

    // Lose the connection in the middle of the game, then come back.
    await a.reload();
    await a.getByText(/^ROUND/).waitFor();
    console.log('Reload returned to the same game');

    // The server restarts under both players.
    const { port } = server;
    await server.stop();
    await a.getByText('Reconnecting').waitFor();
    await shot(a, '9-reconnecting');
    server = await startServer({ ...options, port });
    await a.getByText('Reconnecting').waitFor({ state: 'detached', timeout: 15_000 });
    await a.getByText(/^ROUND/).waitFor();
    console.log('The game continued after a server restart');
  }
  console.log(errors.length ? `Browser errors:\n${[...new Set(errors)].join('\n')}` : 'No browser errors');
  await browser.close();
  await server.stop();
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
