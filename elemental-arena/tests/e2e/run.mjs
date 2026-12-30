// Plays the built game in a real browser: every screen, a whole duel, a rematch, saved settings, and two people online.
// Needs a build (pnpm build) and Chrome or Edge. CHROME=/path/to/chrome to choose one. SHOTS=folder to keep pictures.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url)), port = 2571, url = `http://localhost:${port}/?test`, shots = process.env.SHOTS, only = process.env.ONLY;
if (shots) mkdirSync(shots, { recursive: true });
const server = spawn(process.execPath, ['play.mjs', '--quiet'], { cwd: root, env: { ...process.env, PORT: String(port), GRACE_SECONDS: '240' }, stdio: 'inherit' });
const chrome = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const args = ['--autoplay-policy=no-user-gesture-required', ...(process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])];
let browser, failed = 0; const problems = [];
const small = { state: { preset: 'custom', graphics: { scale: 0.5, shadow: 1024, aa: false, bloom: false, ao: false, particles: 600, distance: 0.4, grass: 0, adaptive: false, fps: 0 } }, version: 1 };
async function open(size = [880, 495], quality = small) {
  const c = await browser.newContext({ viewport: { width: size[0], height: size[1] } }), p = await c.newPage(); p.setDefaultTimeout(45000);
  p.on('pageerror', (e) => problems.push(`page error: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket is already in CLOS/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`); });
  if (quality) await p.addInitScript((s) => { if (!localStorage.getItem('elemental-arena-settings')) localStorage.setItem('elemental-arena-settings', JSON.stringify(s)); }, quality);
  await p.goto(url); return p;
}
const shot = async (p, n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
const world = (p) => p.evaluate(() => { const s = window.ea.game.getState(), w = s.session?.world; return w ? { me: s.session.me, tick: w.tick, match: w.match, fighters: w.fighters.map((f) => ({ hp: f.hp, x: f.x, z: f.z, y: f.y, state: f.state, energy: f.energy, stats: f.stats, cast: f.cast })), result: s.result, paused: s.paused } : { result: s.result, screen: s.screen }; });
const phase = (p, name) => p.waitForFunction((n) => window.ea.game.getState().session?.world.match.phase === n, name, { timeout: 120000 });
const ok = (v, what) => { if (!v) throw new Error(what); };
const menu = async (p) => { await p.getByText('Press any key').waitFor({ timeout: 90000 }); await p.keyboard.press('Enter'); await p.getByRole('button', { name: /Quick duel/ }).waitFor(); };
const button = (p, name) => p.getByRole('button', { name, exact: true }).click();
async function test(name, f) { if (only && !name.includes(only)) return; const t = Date.now(); try { await f(); console.log(`pass  ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`); } catch (e) { failed++; console.log(`FAIL  ${name}: ${e.message.split('\n').slice(0, 14).join(' | ')}`); for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, `fail-${name.replace(/\W+/g, '-')}`).catch(() => undefined); } for (const c of browser.contexts()) await c.close(); }

try {
  browser = await chromium.launch({ executablePath: chrome, args }); await new Promise((r) => setTimeout(r, 1500));
  await test('menus', async () => {
    const p = await open(); await menu(p); await shot(p, 'menu');
    for (const [name, back, text] of [['Single player', 'Back', 'Survival'], ['Warriors', 'Back', 'Burning Spirit'], ['Your record', 'Back', 'No fights yet'], ['Settings', 'Back', 'Graphics']]) { await p.getByRole('button', { name: new RegExp(`^${name}`) }).click(); await p.getByText(text).first().waitFor(); await p.waitForTimeout(500); await shot(p, `screen-${name.replace(/ /g, '-')}`); await button(p, back); await p.getByRole('button', { name: /Quick duel/ }).waitFor(); }
  });
  await test('a whole duel', async () => {
    const p = await open(); await menu(p); await p.getByRole('button', { name: /Quick duel/ }).click(); await button(p, 'Choose Agni'); await p.getByRole('radio', { name: 'Beginner' }).click(); await p.getByRole('radio', { name: 'Varuna' }).click(); await shot(p, 'arena'); await button(p, 'Enter'); await phase(p, 'fight');
    const a = await world(p); await p.keyboard.down('KeyW'); await p.waitForTimeout(2500); await p.keyboard.up('KeyW'); const b = await world(p); ok(Math.hypot(a.fighters[0].x - b.fighters[0].x, a.fighters[0].z - b.fighters[0].z) > 0.5 || b.fighters[0].stats.hits || b.fighters[1].stats.hits, 'W did not move the fighter');
    await p.keyboard.press('Escape'); await p.getByText('Paused').waitFor(); const c = await world(p); await p.waitForTimeout(800); ok((await world(p)).tick === c.tick, 'time went on while paused'); await shot(p, 'pause'); await p.getByRole('button', { name: 'Moves' }).click(); await p.getByText('Phoenix').first().waitFor(); await shot(p, 'moves'); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Continue' }).click();
    const drive = async (until) => { const keys = ['KeyF', 'KeyQ', 'KeyR', 'KeyC', 'KeyE', 'KeyX']; let k = 0, last = null; for (let n = 0; n < 900; n++) { last = await world(p); if (until(last)) return last; await p.keyboard.down('KeyW'); await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up(); if (n % 5 === 0) { await p.keyboard.down(keys[k % 6]); await p.waitForTimeout(120); await p.keyboard.up(keys[k++ % 6]); } if (n === 12) await shot(p, 'fight'); } throw new Error(`never finished: ${JSON.stringify(last?.match)}`); };
    const mid = await drive((w) => w.fighters[0].stats.casts >= 2 && w.fighters[0].stats.hits >= 3 && w.fighters[1].hp < 200); ok(mid.fighters[0].stats.damage > 0, 'no damage was done');
    // The software-drawn test runs slowly, so the opponent is weakened here. The blows that finish each round are real ones.
    for (const wins of [1, 2]) { await p.evaluate(() => { const w = window.ea.game.getState().session.world; w.fighters[1].hp = 4; w.fighters[0].hp = 200; }); await drive((w) => (w.match.wins[0] ?? 0) >= wins || (w.match.wins[1] ?? 0) > 0); await p.keyboard.up('KeyW'); if (wins === 1) { await shot(p, 'round-won'); await phase(p, 'fight'); } }
    await p.waitForFunction(() => window.ea.game.getState().result, null, { timeout: 120000 }); const r = (await world(p)).result; ok(r.won, 'the result says lost'); await p.waitForTimeout(1200); await shot(p, 'won');
    await p.getByRole('button', { name: 'Rematch' }).first().click(); await phase(p, 'fight'); const again = await world(p); ok(again.match.round === 1 && again.fighters[0].stats.damage === 0, 'the rematch did not start clean');
    await p.evaluate(() => { const w = window.ea.game.getState().session.world; w.match.wins[1] = 1; w.match.round = 2; w.fighters[0].hp = 1; w.fighters[1].hp = 180; }); await p.waitForFunction(() => window.ea.game.getState().result, null, { timeout: 240000 }); ok(!(await world(p)).result.won, 'the result says won'); await p.waitForTimeout(1000); await shot(p, 'lost');
    await p.getByRole('button', { name: 'Leave' }).first().click(); await p.getByRole('button', { name: /Your record/ }).click(); await p.getByText('Agni against Varuna').first().waitFor(); await shot(p, 'record');
  });
  await test('every warrior and arena opens', async () => {
    const p = await open(); await menu(p); const arenas = ['temple', 'monastery', 'volcano', 'islands', 'forest'];
    for (const [i, me] of ['agni', 'varuna', 'prithvi', 'vayu', 'vidyut'].entries()) { await p.evaluate(([me, arena]) => window.ea.game.setState({ me, arena, mode: 'training', foe: 'agni', screen: 'arena' }), [me, arenas[i]]); await button(p, 'Enter'); await phase(p, 'fight'); await p.waitForTimeout(1500); for (const k of ['KeyQ', 'KeyE', 'KeyR', 'KeyC', 'KeyX']) { const before = (await world(p)).fighters[0].stats.casts; for (let n = 0; n < 30 && (await world(p)).fighters[0].stats.casts === before; n++) { await p.keyboard.down(k); await p.waitForTimeout(110); await p.keyboard.up(k); await p.waitForTimeout(120); } ok((await world(p)).fighters[0].stats.casts > before, `${me} ${k} did not cast`); if (k === 'KeyR' || k === 'KeyX') { await p.waitForTimeout(500); await shot(p, `${me}-${k}`); } } await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click(); await p.getByRole('button', { name: /Quick duel/ }).waitFor(); }
  });
  await test('other modes', async () => {
    const p = await open(); await menu(p);
    for (const [mode, n] of [['survival', 2], ['team', 4], ['brawl', 8], ['ladder', 2]]) { await p.evaluate((mode) => window.ea.game.setState({ mode, screen: 'arena', me: 'vayu', arena: 'temple' }), mode); await button(p, 'Enter'); await phase(p, 'fight'); await p.waitForTimeout(3000); const w = await world(p); ok(w.fighters.length === n, `${mode} has ${w.fighters.length} fighters`); await shot(p, `mode-${mode}`); if (mode === 'survival') { await p.evaluate(() => { const f = window.ea.game.getState().session.world.fighters[1]; f.hp = 0; f.state = 'DEAD'; f.t = 0; }); await p.waitForFunction(() => window.ea.game.getState().session.world.match.wave === 2, null, { timeout: 60000 }); } await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Leave' }).click(); await p.getByRole('button', { name: /Quick duel/ }).waitFor(); }
  });
  await test('settings are remembered', async () => {
    const p = await open(); await menu(p); await p.getByRole('button', { name: /^Settings/ }).click(); await p.getByRole('radio', { name: 'Medium' }).click(); ok((await p.evaluate(() => window.ea.settings.getState().preset)) === 'medium', 'the preset did not change'); await p.reload(); await p.getByText('Press any key').waitFor({ timeout: 90000 }); ok((await p.evaluate(() => window.ea.settings.getState().preset)) === 'medium', 'the preset was forgotten');
  });
  await test('online', async () => {
    const tiny = { state: { ...small.state, graphics: { ...small.state.graphics, scale: 0.25, shadow: 0 } }, version: 1 }, a = await open([800, 450], tiny), b = await open([800, 450], tiny); for (const p of [a, b]) p.setDefaultTimeout(180000); for (const p of [a, b]) { await menu(p); await p.getByRole('button', { name: 'Online', exact: true }).click(); await p.getByText('Connected').waitFor(); } await shot(a, 'online');
    await a.getByRole('button', { name: /Private room/ }).click(); const code = (await a.getByTestId('code').textContent()).trim(); await b.getByLabel('Join with a code').fill('ZZZZZ'); await button(b, 'Join'); await b.getByRole('alert').waitFor(); await b.getByLabel('Join with a code').fill(code); await button(b, 'Join'); await b.getByTestId('code').waitFor(); await b.getByRole('radio', { name: 'Vidyut' }).click(); await b.getByLabel('Chat').fill('namaste'); await b.keyboard.press('Enter'); await a.getByText('namaste').waitFor(); await shot(a, 'room');
    await button(a, 'Ready'); await button(b, 'Ready'); await phase(a, 'fight'); await phase(b, 'fight'); const start = await world(a);
    await a.keyboard.down('KeyW'); await b.keyboard.down('KeyW'); let hit = false; for (let n = 0; n < 120 && !hit; n++) { for (const p of [a, b]) { await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up(); } const w = await world(a); hit = w.fighters.some((f, i) => f.hp < start.fighters[i].hp); } ok(hit, 'nobody was hurt'); await shot(a, 'online-a'); await shot(b, 'online-b'); await a.keyboard.up('KeyW'); await b.keyboard.up('KeyW'); await a.waitForTimeout(1500);
    const [x, y] = await Promise.all([world(a), world(b)]); ok(x.fighters.every((f, i) => Math.abs(f.hp - y.fighters[i].hp) < 25 && Math.hypot(f.x - y.fighters[i].x, f.z - y.fighters[i].z) < 1.5), `the two screens disagree: ${JSON.stringify([x.fighters, y.fighters])}`);
    await b.reload(); await b.waitForFunction(() => window.ea.game.getState().session, null, { timeout: 60000 }).catch(() => { throw new Error('a reload did not come back to the match'); });
    // Drawn in software the page is slow to answer a click: so try more than once.
    for (let n = 0; n < 12 && (await world(b)).match; n++) { if (!(await world(b)).paused) await b.keyboard.press('Escape'); await b.getByRole('button', { name: 'Leave the match' }).click({ timeout: 20000 }).catch(() => undefined); } ok(!(await world(b)).match, 'could not leave the match'); await a.waitForFunction(() => window.ea.game.getState().result?.won, null, { timeout: 90000 }); await shot(a, 'online-won');
  });
} finally { await browser?.close(); server.kill(); }
const seen = [...new Set(problems)]; for (const s of seen) console.log(s); console.log(failed || seen.length ? `${failed} failed, ${seen.length} problems` : 'All passed'); process.exit(failed || seen.length ? 1 : 0);
