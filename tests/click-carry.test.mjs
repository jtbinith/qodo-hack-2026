// #82 (F17): on a laptop a print can be moved without holding the button down. Right-click a deck for its actions,
// choose Move, and it follows the pointer until the next click drops it, the same way a drag does. Esc (or leaving
// the tab) puts it back. Arrow keys move a focused deck. A plain click still saves or opens, and touch is unchanged.
// These run the real page in demo mode (a pretend Sam's phone joined on my right), with a real mouse and keyboard.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

let server, browser, BASE;
before(async () => {
  server = await serve(0);
  BASE = `http://127.0.0.1:${server.address().port}/index.html?demo`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// the page once Sam's phone has joined and its first photo is in
async function demo() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(BASE);
  await page.locator('#demohint').waitFor({ state: 'visible', timeout: 20000 });
  return page;
}
// my deck: where it is on my screen (client px), its size, and whose screen its middle is on
const mine = (page) => page.evaluate(() => {
  const t = window.__t, d = t.decks().find((x) => x.owner === t.id), p = d.top, [wx, wy] = t.world(p), me = t.layout.pos[t.id] || [0, 0];
  return { x: wx - me[0], y: wy - me[1], w: p.w, h: p.h, n: d.pids.length, on: t.screenAt(wx + p.w / 2, wy + p.h / 2), me: t.id, key: d.key };
});
const middle = (d) => ({ x: d.x + d.w / 2, y: d.y + d.h / 2 });
const cursor = (page) => page.locator('#c').evaluate((el) => el.style.cursor);
const shown = (page, sel) => page.locator(sel).isVisible();
async function settled(page, sel) {
  await page.locator(sel).waitFor({ state: 'visible', timeout: 5000 });
  await page.locator(`${sel} .sheet`).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}
async function gone(page, sel) { await page.locator(sel).waitFor({ state: 'hidden', timeout: 5000 }); }
// right-click my deck, choose Move, and wait for the sheet to go
async function pickUp(page) {
  const at = middle(await mine(page));
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await settled(page, '#deckacts');
  await page.locator('#damove').click();
  await gone(page, '#deckacts');
  return at;
}
// move the mouse with no button held, in small steps, then rest so the drop isn't a flick
async function glideTo(page, from, to) {
  await page.mouse.move(from.x, from.y);
  for (let i = 1; i <= 20; i++) { await page.mouse.move(from.x + (to.x - from.x) * i / 20, from.y + (to.y - from.y) * i / 20); await page.waitForTimeout(16); }
  await page.waitForTimeout(120);
}

test('a right-click on my deck opens its actions with a Move item, and doesn’t start a drag, open the deck or save', async () => {
  const page = await demo();
  const was = await mine(page), at = middle(was);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await settled(page, '#deckacts');
  assert.equal((await page.locator('#damove').textContent()).trim(), 'Move');
  assert.ok(!(await shown(page, '#deckbox')), 'the deck didn’t open');
  const now = await mine(page);
  assert.deepEqual([now.x, now.y], [was.x, was.y], 'the deck stayed where it was');
  await page.close();
});

test('a right button held down and moved doesn’t drag the deck', async () => {
  const page = await demo();
  const was = await mine(page), at = middle(was);
  await page.mouse.move(at.x, at.y); await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= 10; i++) { await page.mouse.move(at.x - i * 15, at.y - i * 10); await page.waitForTimeout(16); }
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(200);
  const now = await mine(page);
  assert.deepEqual([now.x, now.y], [was.x, was.y]);
  assert.ok(!(await shown(page, '#deckbox')), 'the deck didn’t open');
  await page.close();
});

test('after Move the deck follows the pointer with no button held, shows the grabbing cursor, and a click on Sam’s phone drops it there', async () => {
  const page = await demo();
  const was = await mine(page), at = await pickUp(page);
  await glideTo(page, at, { x: at.x - 120, y: at.y - 60 });
  const mid = await mine(page);
  assert.ok(Math.abs(mid.x - (was.x - 120)) <= 2 && Math.abs(mid.y - (was.y - 60)) <= 2, `the deck follows the pointer (${mid.x},${mid.y} from ${was.x},${was.y})`);
  assert.equal(await cursor(page), 'grabbing');
  const ph = await page.locator('#demophone .ph').boundingBox();
  const to = { x: ph.x + ph.width / 2, y: ph.y + ph.height / 2 };
  await glideTo(page, { x: at.x - 120, y: at.y - 60 }, to);
  await page.mouse.click(to.x, to.y);
  await page.waitForTimeout(200);
  const after = await page.evaluate((pids) => pids.map((k) => { const t = window.__t, p = t.prints.get(k), [x, y] = t.world(p); return t.screenAt(x + p.w / 2, y + p.h / 2); }),
    await page.evaluate(() => window.__t.decks().filter((d) => d.owner === window.__t.id).flatMap((d) => d.pids)));
  assert.equal(after.length, was.n);
  assert.ok(after.every((s) => s && s !== was.me), 'the whole deck landed on Sam’s phone');
  assert.notEqual(await cursor(page), 'grabbing');
  // the next move doesn't carry it any more
  const before = await page.evaluate(() => JSON.stringify([...window.__t.prints.values()].map((p) => [p.anchor, p.x, p.y])));
  await glideTo(page, to, { x: 300, y: 300 });
  assert.equal(await page.evaluate(() => JSON.stringify([...window.__t.prints.values()].map((p) => [p.anchor, p.x, p.y]))), before);
  await page.close();
});

test('Esc while a deck is carried puts it back where it started', async () => {
  const page = await demo();
  const was = await mine(page), at = await pickUp(page);
  await glideTo(page, at, { x: at.x - 150, y: at.y - 100 });
  assert.notEqual((await mine(page)).x, was.x, 'it moved first');
  await page.keyboard.press('Escape');
  const now = await mine(page);
  assert.deepEqual([now.x, now.y], [was.x, was.y]);
  assert.notEqual(await cursor(page), 'grabbing');
  await glideTo(page, at, { x: 200, y: 200 });
  const still = await mine(page);
  assert.deepEqual([still.x, still.y], [was.x, was.y], 'it doesn’t follow any more');
  await page.close();
});

test('the tab losing focus while a deck is carried puts it back too', async () => {
  const page = await demo();
  const was = await mine(page), at = await pickUp(page);
  await glideTo(page, at, { x: at.x - 150, y: at.y - 100 });
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  const now = await mine(page);
  assert.deepEqual([now.x, now.y], [was.x, was.y]);
  await page.close();
});

test('a right-click while a deck is carried doesn’t drop it or open its actions', async () => {
  const page = await demo();
  const at = await pickUp(page);
  const to = { x: at.x - 150, y: at.y - 100 };
  await glideTo(page, at, to);
  await page.mouse.click(to.x, to.y, { button: 'right' });
  await page.waitForTimeout(300);
  assert.ok(!(await shown(page, '#deckacts')), 'no actions sheet');
  assert.equal(await cursor(page), 'grabbing', 'still carried');
  const next = { x: to.x + 40, y: to.y + 40 };
  await glideTo(page, to, next);
  const now = await mine(page);
  assert.ok(Math.abs(now.x + now.w / 2 - next.x) <= 2, 'it still follows the pointer');
  await page.close();
});

test('the click that drops a carried deck doesn’t also press the button under it', async () => {
  const page = await demo();
  const at = await pickUp(page);
  const b = await page.locator('#menu').boundingBox(), to = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await glideTo(page, at, to);
  await page.mouse.click(to.x, to.y);
  await page.waitForTimeout(300);
  assert.notEqual(await cursor(page), 'grabbing', 'dropped');
  assert.ok(!(await shown(page, '#menubox')), 'the menu didn’t open');
  await page.mouse.click(to.x, to.y);
  await page.locator('#menubox').waitFor({ state: 'visible', timeout: 5000 });   // the next click is a click again
  await page.close();
});

test('a plain click on my deck still opens it, as before', async () => {
  const page = await demo();
  const at = middle(await mine(page));
  await page.mouse.click(at.x, at.y);
  await page.locator('#deckbox').waitFor({ state: 'visible', timeout: 5000 });
  assert.ok(!(await shown(page, '#deckacts')));
  await page.close();
});

test('a contextmenu after a touch press doesn’t open the actions sheet', async () => {
  const page = await demo();
  const at = middle(await mine(page));
  const prevented = await page.evaluate(({ x, y }) => {
    const cv = document.getElementById('c');
    cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 790, pointerId: 7, pointerType: 'touch', button: 0, isPrimary: true }));
    cv.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 5, clientY: 790, pointerId: 7, pointerType: 'touch', button: 0, isPrimary: true }));
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y });
    cv.dispatchEvent(e); return e.defaultPrevented;
  }, at);
  await page.waitForTimeout(300);
  assert.equal(prevented, false);
  assert.ok(!(await shown(page, '#deckacts')));
  await page.close();
});

// focus my deck's button, the one screen readers and the keyboard use
const focusMine = (page) => page.evaluate(() => { const t = window.__t, d = t.decks().find((x) => x.owner === t.id); document.querySelector(`.deckbtn[data-key="${CSS.escape(d.key)}"]`).focus(); });
const focusedDeck = (page) => page.evaluate(() => document.activeElement?.classList.contains('deckbtn') ? document.activeElement.getAttribute('aria-label') : null);

test('arrow keys move a focused deck 10 px, Shift 50 px, and focus stays on it', async () => {
  const page = await demo();
  const was = await mine(page);
  await focusMine(page);
  const label = await focusedDeck(page);
  assert.ok(label);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  let now = await mine(page);
  assert.deepEqual([now.x, now.y], [was.x - 10, was.y - 10]);
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  now = await mine(page);
  assert.deepEqual([now.x, now.y], [was.x + 40, was.y + 40]);
  await page.waitForTimeout(100);
  assert.equal(await focusedDeck(page), label, 'focus stayed on the same deck');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await mine(page)).x, was.x + 30, 'and the next press still moves it');
  await page.close();
});

test('arrow keys stop a deck at the outer edge, with no Send to… opened', async () => {
  const page = await demo();
  const was = await mine(page);
  await focusMine(page);
  for (let i = 0; i < 40; i++) await page.keyboard.press('Shift+ArrowUp');
  const now = await mine(page);
  assert.equal(now.on, now.me, 'still on my screen');
  assert.ok(now.y < was.y, 'it moved up first');
  assert.ok(now.y + now.h / 2 >= 0 && now.y + now.h / 2 - 50 < 0, `it stopped at the top edge (${now.y})`);
  assert.ok(!(await shown(page, '#sendbox')), 'no Send to…');
  assert.ok(await focusedDeck(page), 'focus stayed on the deck');
  await page.close();
});

test('arrow keys move a deck across the seam onto Sam’s phone as a drop, and say where it is now', async () => {
  const page = await demo();
  const was = await mine(page);
  await focusMine(page);
  let now = was;
  for (let i = 0; i < 60 && now.on === was.me; i++) { await page.keyboard.press('Shift+ArrowRight'); now = await mine(page); }
  assert.notEqual(now.on, was.me, 'the deck is on Sam’s phone');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#say').textContent(), 'On Sam’s phone');
  await page.close();
});

test('arrow keys do nothing while a sheet is open', async () => {
  const page = await demo();
  const was = await mine(page);
  await focusMine(page);
  await page.evaluate(() => { document.getElementById('keysbox').hidden = false; });
  await page.keyboard.press('ArrowLeft');
  const now = await mine(page);
  assert.deepEqual([now.x, now.y], [was.x, was.y]);
  await page.close();
});
