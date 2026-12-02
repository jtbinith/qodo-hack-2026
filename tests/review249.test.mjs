// PR #249 (F17, #82) blind review: Move must never leave touch stuck in a mouse-only carry, and a macOS Ctrl+click
// (a right-click whose press is button 0) opens the actions sheet without also starting a drag that opens or saves.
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

async function open(ctx) {
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.locator('#demohint').waitFor({ state: 'visible', timeout: 20000 });
  return page;
}
const myDeck = (page) => page.evaluate(() => {
  const t = window.__t, d = t.decks().find((x) => x.owner === t.id), p = d.top, [wx, wy] = t.world(p), me = t.layout.pos[t.id] || [0, 0];
  return { key: d.key, x: wx - me[0] + p.w / 2, y: wy - me[1] + p.h / 2 };
});
const settled = async (page) => {
  await page.locator('#deckacts').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#deckacts .sheet').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
};
async function tapOpensDeck(page, at) {
  await page.touchscreen.tap(at.x, at.y);
  await page.locator('#deckbox').waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  return page.locator('#deckbox').isVisible();
}

async function touchSheet(move) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await open(ctx);
  const at = await myDeck(page);
  await page.evaluate((key) => document.querySelector(`.deckbtn[data-key="${CSS.escape(key)}"]`).parentElement.querySelector('.deckacts').click(), at.key);
  await settled(page);
  if (move && await page.locator('#damove').isVisible()) await page.locator('#damove').tap();
  else await page.locator('#daclose').tap();
  await page.locator('#deckacts').waitFor({ state: 'hidden', timeout: 5000 });
  await page.waitForTimeout(300);
  assert.ok(await tapOpensDeck(page, at), 'a tap on the deck opens it, but the touch-started carry swallows every tap');
  await ctx.close();
}
test('control: after closing the actions sheet by touch, a tap on the deck opens it', () => touchSheet(false));
test('after the actions sheet is used by touch, a tap on the deck still opens it (touch is unchanged)', () => touchSheet(true));

test('a mouse carry doesn’t swallow a touch: the touch puts the carry back and acts as today', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await open(ctx);
  const at = await myDeck(page);
  const before = await page.evaluate(() => { const t = window.__t, p = t.decks().find((x) => x.owner === t.id).top; return t.world(p); });
  await page.mouse.move(at.x, at.y); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
  await settled(page);
  await page.locator('#damove').click();
  await page.locator('#deckacts').waitFor({ state: 'hidden', timeout: 5000 });
  await page.mouse.move(at.x - 60, at.y - 30, { steps: 4 });
  assert.equal(await page.evaluate(() => document.getElementById('c').style.cursor), 'grabbing', 'the mouse picked the deck up');
  assert.ok(await tapOpensDeck(page, at), 'a touch tap on the deck acts as today once the carry is put back');
  const after = await page.evaluate(() => { const t = window.__t, p = t.decks().find((x) => x.owner === t.id).top; return t.world(p); });
  assert.deepEqual(after, before, 'the carried deck went back where it started');
  await ctx.close();
});

// Qodo, PR #249 at 08ea64b: a sheet opened from the keyboard after an earlier mouse press offered Move, a carry that
// only a mouse click can drop. Whatever the last press was, a sheet opened from the keyboard has no Move.
async function keyboardSheet(how) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await open(ctx);
  const at = await myDeck(page);
  await page.mouse.click(4, 790);   // an earlier mouse press, away from every deck
  await page.keyboard.press('Escape');
  assert.ok(!(await page.locator('#deckacts').isVisible()) && !(await page.locator('#deckbox').isVisible()), 'nothing open before the keys');
  await page.evaluate(({ key, acts }) => {
    const b = document.querySelector(`.deckbtn[data-key="${CSS.escape(key)}"]`);
    (acts ? b.parentElement.querySelector('.deckacts') : b).focus();
  }, { key: at.key, acts: how === 'actions' });
  await page.keyboard.press(how === 'actions' ? 'Enter' : how);
  await settled(page);
  assert.ok(!(await page.locator('#damove').isVisible()), `Move is offered in a sheet opened with ${how}: only a mouse click could drop it`);
  await ctx.close();
}
test('a sheet opened with Shift+F10 after a mouse press has no Move', () => keyboardSheet('Shift+F10'));
test('a sheet opened with the ContextMenu key after a mouse press has no Move', () => keyboardSheet('ContextMenu'));
test('a sheet opened with Enter on the Actions button after a mouse press has no Move', () => keyboardSheet('actions'));

test('a Mac Ctrl+click (a right-click) opens the actions sheet without also opening or saving the deck', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await open(ctx);
  const at = await myDeck(page);
  await page.evaluate(() => { window.__toasts0 = window.__t.toasts.length; });
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down('Control');
  await page.mouse.down();
  // macOS fires contextmenu on the press of a Ctrl+click; Linux Chromium doesn't, so it is sent here as the Mac would
  await page.evaluate(({ x, y }) => document.getElementById('c').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, ctrlKey: true, button: 0 })), at);
  await page.mouse.up();
  await page.keyboard.up('Control');
  await page.waitForTimeout(600);
  assert.ok(await page.locator('#deckacts').isVisible(), 'the actions sheet opened');
  assert.ok(!(await page.locator('#deckbox').isVisible()), 'the deck also opened: the right-click started a drag and its release acted as a tap');
  const toasts = await page.evaluate(() => window.__t.toasts.slice(window.__toasts0));
  assert.deepEqual(toasts.filter((m) => /Yours|Already yours/.test(String(m?.text ?? m))), [], 'nor did it try to save');
  await ctx.close();
});

// blind review: a Mac Ctrl+click is a right-click whose press and release are button 0, so during a carry it must
// neither drop nor cancel it (D-60), and the next plain click must still drop it
test('a Mac Ctrl+click during a carry neither drops nor cancels it, and the next click still drops it', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await open(ctx);
  const at = await myDeck(page);
  await page.mouse.move(at.x, at.y); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
  await settled(page);
  await page.locator('#damove').click();
  await page.locator('#deckacts').waitFor({ state: 'hidden', timeout: 5000 });
  const cursor = () => page.evaluate(() => document.getElementById('c').style.cursor);
  await page.mouse.move(at.x - 60, at.y - 30, { steps: 4 });
  assert.equal(await cursor(), 'grabbing', 'control: the deck is carried');
  const t = { x: at.x - 120, y: at.y - 60 };
  await page.mouse.move(t.x, t.y, { steps: 4 });
  // as the Mac sends it: button 0 down, contextmenu on the press to whatever is under the pointer, button 0 up
  // (Linux Chromium doesn't fire it, so it is sent here)
  await page.keyboard.down('Control');
  await page.mouse.down();
  await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, ctrlKey: true, button: 0 })), t);
  await page.mouse.up();
  await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  assert.equal(await cursor(), 'grabbing', 'a right-click (Mac Ctrl+click) dropped the carry');
  await page.mouse.move(t.x - 20, t.y - 10, { steps: 2 });
  await page.mouse.down(); await page.mouse.up();
  await page.waitForTimeout(300);
  assert.equal(await cursor(), '', 'the plain click after it didn’t drop the carry');
  await ctx.close();
});
