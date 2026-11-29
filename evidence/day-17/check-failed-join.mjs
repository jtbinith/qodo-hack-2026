// Day 17 check of one decision in PR #154 (Invite): how a join that fails before `live` is cleaned up.
// Runs the real web/index.html on 127.0.0.1 with the room server faked in the page, and every
// request that isn't 127.0.0.1 blocked, so it uses no Realtime quota.
// Each attempt's channel answers CHANNEL_ERROR after 300 ms, then a late SUBSCRIBED after 1500 ms.
// Usage: node evidence/day-17/check-failed-join.mjs [--hang]   (--hang: the channel never answers)
import { chromium } from 'playwright';
import { randomBytes } from 'node:crypto';
import { serve } from '../../tests/serve.mjs';

const HANG = process.argv.includes('--hang'), SHOT = process.argv.find((a) => a.startsWith('--shot='))?.slice(7);
const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const room = [...randomBytes(10)].map((b) => ALPHABET[b & 31]).join('');
let failed = false;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed = true; };

const fake = (hang) => {
  let real; window.__attempts = 0; window.__late = 0; window.__removed = 0;
  Object.defineProperty(window, 'supabase', { configurable: true, get: () => real, set(v) {
    real = { ...v, createClient: (...a) => {
      const client = v.createClient(...a), channel = client.channel.bind(client);
      client.channel = (...b) => {
        const ch = channel(...b);
        window.__attempts++;
        ch.subscribe = (cb) => {
          if (!hang) { setTimeout(() => cb('CHANNEL_ERROR'), 300); setTimeout(() => { window.__late++; cb('SUBSCRIBED'); }, 1500); }
          return ch;
        };
        ch.track = async () => {};
        return ch;
      };
      client.removeChannel = async () => { window.__removed++; };   // counted: the socket never opened, so nothing real to remove
      return client;
    } };
  } });
};

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 } });
  const off = [];
  await ctx.route('**/*', (r) => { const h = new URL(r.request().url()).hostname; if (h === '127.0.0.1') return r.continue(); off.push(h); return r.abort(); });
  await ctx.routeWebSocket(/.*/, (ws) => { off.push(new URL(ws.url()).hostname); ws.close(); });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('page error:', e.message); failed = true; });
  await page.addInitScript(`(${fake})(${HANG})`);
  const t0 = Date.now();
  await page.goto(`${BASE}?room=${room}&auto`);
  const read = () => page.evaluate(() => ({
    lobby: document.getElementById('lobby')?.hidden === false, code: document.getElementById('code')?.value,
    url: location.href, stored: sessionStorage.getItem('room'), invite: document.getElementById('invite')?.hidden === false,
    toast: document.getElementById('toast')?.textContent, status: window.__t?.net?.status, late: window.__late, attempts: window.__attempts, removed: window.__removed }));
  await page.waitForFunction(() => document.getElementById('lobby')?.hidden === false && window.__attempts > 0, null, { timeout: HANG ? 40000 : 10000 });
  const backAfter = ((Date.now() - t0) / 1000).toFixed(1);
  if (!HANG) await page.waitForFunction(() => window.__late >= 1, null, { timeout: 5000 });
  await new Promise((r) => setTimeout(r, 500));
  const s = await read();
  if (SHOT) await page.screenshot({ path: SHOT, mask: [page.locator('#code')], maskColor: '#9aa0a6' });   // the room code is covered
  console.log(`room server: faked in the page; requests off 127.0.0.1 blocked: ${off.length} (${[...new Set(off)].join(', ') || 'none'})`);
  console.log(`state ${HANG ? 'after the time limit' : 'after the late SUBSCRIBED'}:`, JSON.stringify({ ...s, url: s.url.replace(/127\.0\.0\.1:\d+/, '127.0.0.1:<port>'), lobbyBackAfterSeconds: Number(backAfter) }));
  check(s.lobby && s.code === room, `the lobby is back with the code filled in (${s.lobby}, ${s.code === room})`);
  check(s.url.includes(room), `the address bar keeps the code (${s.url.includes(room)})`);
  check(s.stored === null, `nothing is stored for this tab (${s.stored})`);
  check(!s.invite, `Invite stays hidden (${!s.invite})`);
  check(s.toast === 'Couldn’t join the room. Try again', `the toast says "${s.toast}"`);
  check(s.removed >= 1, `the failed attempt was shut down: removeChannel called ${s.removed} time(s)`);
  if (!HANG) check(s.late >= 1, `the late SUBSCRIBED did arrive (${s.late})`);
} finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);
