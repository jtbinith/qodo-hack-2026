// The README's commands and paths stay true (#252): every `npm test` and `npm run <name>` it names is a script in
// package.json, and every repo path it names in backticks exists. Only README.md is checked, not docs/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { missingFromReadme } from './readme-lib.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const disk = {
  exists: (p) => existsSync(join(root, p)),
  list: (dir) => { try { return readdirSync(join(root, dir)); } catch { return null; } },
};

// A small repo for the fixtures: what exists and what each folder holds
const files = new Set(['AGENTS.md', 'scripts/', 'scripts/intake.mjs', 'scripts/systemd/', 'scripts/systemd/qodo-agent.service',
  'web/', 'web/check.js', 'docs/', 'docs/PRD.md', 'tests/', '.github/']);
const fake = {
  exists: (p) => files.has(p) || files.has(p + '/'),
  list: (dir) => {
    const d = dir.replace(/\/?$/, '/');
    if (!files.has(d)) return null;
    return [...files].filter((f) => f.startsWith(d) && f !== d && !f.slice(d.length).replace(/\/$/, '').includes('/'))
      .map((f) => f.slice(d.length).replace(/\/$/, ''));
  },
};
const fakeScripts = { test: 'x', 'test:unit': 'x', 'test:browsers': 'x' };

test('every command and path the real README names exists', () => {
  assert.deepEqual(missingFromReadme(readme, scripts, disk), []);
});

test('the real README check is not empty: it reads the commands and paths in the README', () => {
  const none = { exists: () => false, list: () => null };
  const missing = missingFromReadme(readme, {}, none);
  for (const named of ['npm test', 'npm run test:browsers:live', 'web/check.js', 'scripts/intake.mjs',
    'scripts/systemd/*.service', 'AGENTS.md', '.github/', 'scripts/']) {
    assert.ok(missing.includes(named), `reads ${named}: ${JSON.stringify(missing)}`);
  }
  assert.ok(!missing.some((m) => m.startsWith('~')), 'skips ~/ paths');
});

test('a README naming npm run test:nope or scripts/missing.mjs fails, naming each', () => {
  const text = 'Run `npm run test:nope` and look at `scripts/missing.mjs`.\n';
  const missing = missingFromReadme(text, fakeScripts, fake);
  assert.ok(missing.some((m) => m.includes('test:nope')), `names test:nope: ${JSON.stringify(missing)}`);
  assert.ok(missing.some((m) => m.includes('scripts/missing.mjs')), `names scripts/missing.mjs: ${JSON.stringify(missing)}`);
  assert.equal(missing.length, 2);
});

test('npm test and npm run <name> are found anywhere, fenced blocks included, ignoring -- and arguments', () => {
  const text = [
    'Run `npm test` then `npm run test:unit`.',
    '```sh',
    'npm run test:browsers -- --relay',
    'npm run -- test:gone --x',
    'npm run test:fenced   # a comment',
    '```',
  ].join('\n');
  assert.deepEqual(missingFromReadme(text, fakeScripts, fake).sort(), ['npm run test:fenced', 'npm run test:gone']);
  assert.deepEqual(missingFromReadme('Run `npm test`.', { 'test:unit': 'x' }, fake), ['npm test']);
});

test('backticked repo paths are checked: the four folders and top-level names with an extension or a trailing /', () => {
  const ok = '`scripts/intake.mjs` `web/check.js` `docs/PRD.md` `tests/` `scripts/` `AGENTS.md` `.github/`';
  assert.deepEqual(missingFromReadme(ok, fakeScripts, fake), []);
  const bad = '`web/gone.js` `docs/gone/` `tests/nope.test.mjs` `LICENSE.md` `.claude/`';
  assert.deepEqual(missingFromReadme(bad, fakeScripts, fake).sort(), ['.claude/', 'LICENSE.md', 'docs/gone/', 'tests/nope.test.mjs', 'web/gone.js'].sort());
});

test('a path with * passes when at least one entry in its folder matches, and a miss names the pattern', () => {
  assert.deepEqual(missingFromReadme('`scripts/systemd/*.service`', fakeScripts, fake), []);
  assert.deepEqual(missingFromReadme('`scripts/systemd/*.timer`', fakeScripts, fake), ['scripts/systemd/*.timer']);
  assert.deepEqual(missingFromReadme('`scripts/nowhere/*.service`', fakeScripts, fake), ['scripts/nowhere/*.service']);
  // . in the pattern is a literal dot, not any character
  assert.deepEqual(missingFromReadme('`scripts/systemd/*xservice`', fakeScripts, fake), ['scripts/systemd/*xservice']);
});

test('tokens that are not repo paths are ignored: names, settings, ~/ paths, URLs and links', () => {
  const text = [
    '`qodo-gate` `test:` `PATH=` `QODO_DRY_RUN=1` `QODO_STATE` `main` `found-by: factory`',
    '`~/.claude/settings.json` `~/.config/qodo-agent/env` `https://example.com/x.js`',
    '[PRD](docs/GONE.md) <img src="docs/img/gone.png">',
  ].join('\n');
  assert.deepEqual(missingFromReadme(text, fakeScripts, fake), []);
});

test('a real script named at the end of a sentence is not reported missing (blind review)', () => {
  const text = 'To start the site, run npm run serve. Then open it.\nFor the unit tests, use npm run test:unit.\n';
  assert.deepEqual(missingFromReadme(text, { serve: 'x', 'test:unit': 'x' }, fake), []);
  assert.deepEqual(missingFromReadme('Then run npm run test:gone.', fakeScripts, fake), ['npm run test:gone']);
});

test('npm run --silent <name> checks <name>, not the flag (blind review)', () => {
  assert.deepEqual(missingFromReadme('```sh\nnpm run --silent test:unit\n```\n', { 'test:unit': 'x' }, fake), []);
  assert.deepEqual(missingFromReadme('npm run -s --silent test:gone', fakeScripts, fake), ['npm run test:gone']);
});

test('a flag that takes a value is skipped with its value, and a bare flag is not read as a name (blind review)', () => {
  assert.deepEqual(missingFromReadme('npm run --prefix web serve\n', { serve: 'x' }, fake), []);
  assert.deepEqual(missingFromReadme('npm run -w web --prefix=web test:gone\n', fakeScripts, fake), ['npm run test:gone']);
  assert.deepEqual(missingFromReadme('Add `npm run --silent` to quiet it.\n', {}, fake), []);
});

test('a quoted flag value with a space is skipped whole, separate or after = (Qodo)', () => {
  assert.deepEqual(missingFromReadme('npm run --prefix "web dir" serve\n', { serve: 'x' }, fake), []);
  assert.deepEqual(missingFromReadme("npm run -w 'my pkg' test:gone\n", fakeScripts, fake), ['npm run test:gone']);
  assert.deepEqual(missingFromReadme("npm run --prefix='web dir' test:gone\n", fakeScripts, fake), ['npm run test:gone']);
  assert.deepEqual(missingFromReadme('npm run --prefix=web"/my dir" serve\n', { serve: 'x' }, fake), []);
});

test('a command ends with its line: a bare npm run or flag at the end of one does not take the next line as its name (Qodo)', () => {
  assert.deepEqual(missingFromReadme('```sh\nnpm run --silent\nnpm run test:gone\n```\n', {}, fake), ['npm run test:gone']);
  assert.deepEqual(missingFromReadme('```sh\nnpm run --prefix\nnpm run test:gone\n```\n', {}, fake), ['npm run test:gone']);
  assert.deepEqual(missingFromReadme('```sh\nnpm run\nnpm run test:gone\n```\n', {}, fake), ['npm run test:gone']);
});

test('backticks pair left to right: a missing path right after a span with a space is still reported (blind review)', () => {
  const text = 'Run `npm test`/`tests/gone.test.mjs` before pushing.\n';
  assert.deepEqual(missingFromReadme(text, { test: 'x' }, fake), ['tests/gone.test.mjs']);
});

test('a ``double-backtick`` span closes on a run of the same length, so a missing path after it is still reported (blind review)', () => {
  const text = 'Run ``npm test`` and read `tests/gone.test.mjs` first.\n';
  assert.deepEqual(missingFromReadme(text, { test: 'x' }, fake), ['tests/gone.test.mjs']);
  // A span may hold a shorter run of backticks, and a run that is never closed is plain text
  assert.deepEqual(missingFromReadme('`` a`b `` then `web/gone.js`, and ``` alone, then `docs/gone.md`', {}, fake),
    ['web/gone.js', 'docs/gone.md']);
});

test('a span wrapped onto the next line is one span, so a missing path after it is still reported (blind review)', () => {
  const text = 'Set `QODO_DRY_RUN=1\nnpm test` and see `scripts/gone.mjs`.\n';
  assert.deepEqual(missingFromReadme(text, { test: 'x' }, fake), ['scripts/gone.mjs']);
  // A span ends with its paragraph: a stray backtick doesn't pair across a blank line
  assert.deepEqual(missingFromReadme('A stray ` here.\n\nThen `web/gone.js` here.\n', {}, fake), ['web/gone.js']);
});

test('a blank line with Windows line endings ends a span too, so a missing path after it is still reported (Qodo)', () => {
  assert.deepEqual(missingFromReadme('A stray ` here.\r\n\r\nThen `web/gone.js` here.\r\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('A stray ` here.\r\n \t\r\nThen `web/gone.js` here.\r\n', {}, fake), ['web/gone.js']);
  // A span still wraps across one CRLF line break
  assert.deepEqual(missingFromReadme('Set `QODO_DRY_RUN=1\r\nnpm test` and see `scripts/gone.mjs`.\r\n', { test: 'x' }, fake), ['scripts/gone.mjs']);
});

test('a span ends with its list item, heading or table row, so a stray backtick there does not hide the next block\'s missing path (Qodo)', () => {
  // A list item, - * + or numbered, starts a new block
  assert.deepEqual(missingFromReadme('- A stray ` here\n- Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('* A stray ` here\n* Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('1. A stray ` here\n2) Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('Some prose with a stray ` here\n  - Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  // A heading and a table row are one line each: a span in one never wraps onto the next line
  assert.deepEqual(missingFromReadme('## A stray ` here\nThen `web/gone.js` here.\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('Some prose with a stray ` here\n# Then `web/gone.js`\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('| A stray ` here | x |\n| `web/gone.js` | y |\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('| A stray ` here | x |\r\n| `web/gone.js` | y |\r\n', {}, fake), ['web/gone.js']);
  // A span still wraps onto a list item's next line when that line doesn't start a new block
  assert.deepEqual(missingFromReadme('- Set `QODO_DRY_RUN=1\n  npm test` and see `scripts/gone.mjs`.\n', { test: 'x' }, fake), ['scripts/gone.mjs']);
});

test('the lines of one blockquote are one block, so a span wraps within it and a missing path after it is still reported (blind review)', () => {
  assert.deepEqual(missingFromReadme('> Set `QODO_DRY_RUN=1\n> npm test` and see `scripts/gone.mjs`.\n', { test: 'x' }, fake), ['scripts/gone.mjs']);
  assert.deepEqual(missingFromReadme('> Set `QODO_DRY_RUN=1\r\n> npm test` and see `scripts/gone.mjs`.\r\n', { test: 'x' }, fake), ['scripts/gone.mjs']);
  // A quote still ends a block before it, a blank > line ends a span within it, and a list item or heading in it starts one
  assert.deepEqual(missingFromReadme('Some prose with a stray ` here\n> Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('> A stray ` here\n>\n> Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('> A stray ` here\n> - Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('> ## A stray ` here\n> Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
});

test('a numbered line starts a block only at 1 or as the next item of a list, as in CommonMark (blind review)', () => {
  assert.deepEqual(missingFromReadme('Set `QODO_DRY_RUN=1\n2) npm test` and see `scripts/gone.mjs`.\n', { test: 'x' }, fake), ['scripts/gone.mjs']);
  assert.deepEqual(missingFromReadme('Set `QODO_DRY_RUN=1\n14. npm test` and see `scripts/gone.mjs`.\n', { test: 'x' }, fake), ['scripts/gone.mjs']);
  // 1. still starts a list after prose, and each next item of a list starts its own block
  assert.deepEqual(missingFromReadme('Some prose with a stray ` here\n1. Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('1. One\n2. A stray ` here\n3. Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
  assert.deepEqual(missingFromReadme('- One\n- A stray ` here\n2. Then `web/gone.js` here\n', {}, fake), ['web/gone.js']);
});

test('a path with a .. part is not counted as an existing repo path, even when it exists on disk (blind review)', () => {
  assert.deepEqual(missingFromReadme('See `web/../../`.', {}, disk), ['web/../../']);
  assert.deepEqual(missingFromReadme('`docs/../AGENTS.md` `scripts/../web/*.js`', {}, disk), ['docs/../AGENTS.md', 'scripts/../web/*.js']);
});

test('paths inside fenced blocks are not read as inline spans', () => {
  const text = ['```mermaid', 'A[`scripts/gone.mjs`] --> B', '```', '```sh', 'cat `web/gone.js`', '```'].join('\n');
  assert.deepEqual(missingFromReadme(text, fakeScripts, fake), []);
});
