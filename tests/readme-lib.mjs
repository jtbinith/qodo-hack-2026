// What the README names that doesn't exist (#252). Pure: it takes the README's text, package.json's scripts and
// { exists(path), list(dir) } (list returns a folder's entry names, or null when there is no such folder), and
// returns each missing command ("npm run <name>", "npm test") and path, in the order the README names them
const FOLDERS = /^(scripts|web|docs|tests)\//;
const TOP_LEVEL = /^[\w.-]+(\/|\.[A-Za-z0-9]+)$/; // AGENTS.md, .github/: one name ending in / or with an extension
const VALUE_FLAGS = ['--prefix', '-C', '--workspace', '-w']; // npm run flags whose value can be the next word
const VALUE_FLAG = `(?:${VALUE_FLAGS.join('|')})(?![^\\s\`])`;
// One piece of a shell word: a plain character, or a whole "…" or '…' part, spaces and all. A quote that never
// closes on its line ends the word, and a word never runs past a backtick
const WORD = `(?:[^\\s\`"']|"[^"\`\\n]*"|'[^'\`\\n]*')`;
// A command ends with its line: the gaps inside it are spaces or tabs, never a line break
const FLAG = `(?:${VALUE_FLAG}[ \\t]+${WORD}+|(?!${VALUE_FLAG})-${WORD}*)[ \\t]+`;
const COMMAND = new RegExp(`\\bnpm[ \\t]+(test\\b|run[ \\t]+(?:${FLAG})*([\\w@](?:[\\w:.@/-]*[\\w@/-])?))`, 'g');

export function missingFromReadme(text, scripts, { exists, list }) {
  const missing = [];
  const add = (what) => { if (!missing.includes(what)) missing.push(what); };

  // Commands, anywhere in the file, fenced blocks included (D-64). A name doesn't start with - or end in . or :, so
  // a full stop after a command in prose isn't read as part of it. Flags before the name (--, -s, --silent,
  // --prefix=web) are skipped, a VALUE_FLAGS flag with the word after it. A flag ends at a backtick, so a span's
  // closing backtick and the prose after it are never read as a name
  for (const m of text.matchAll(COMMAND)) {
    const name = m[2] ?? 'test';
    if (!Object.hasOwn(scripts, name)) add(m[2] ? `npm run ${name}` : 'npm test');
  }

  // Paths, only from inline single-backtick spans outside fenced blocks (D-66)
  const inline = text.replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, '');
  // Spans are paired left to right, then a span with a space in it is skipped. Matching only space-free spans would
  // pair one span's closing backtick with the next one's opening backtick. As in Markdown, a run of N backticks
  // opens a span that closes at the next run of exactly N (``a`b``), and a run that never closes is plain text.
  // A span may wrap onto the next line but ends with its block (see blocks), so a stray backtick never pairs with
  // one in the next block
  for (const block of blocks(inline)) {
    for (const [, , token] of block.matchAll(/(?<!`)(`+)(?!`)([\s\S]*?[^`\n])\1(?!`)/g)) {
      if (/\s/.test(token)) continue;
      if (!FOLDERS.test(token) && !TOP_LEVEL.test(token)) continue;
      if (!pathExists(token, exists, list)) add(token);
    }
  }
  return missing;
}

// A line that starts a new block: a heading, a list item (- * + or 1. 1)), a quote or a table row
const BLOCK_START = /^[ \t]*(?:#{1,6}(?:[ \t]|\r?$)|[-*+][ \t]|\d+[.)][ \t]|>|\|)/;
// A heading or a table row is one line, so a block never runs on past it
const ONE_LINE = /^[ \t]*(?:#{1,6}(?:[ \t]|\r?$)|\|)/;

// The text's Markdown blocks, as in a paragraph a span can wrap within. A blank line (\n or \r\n) ends a block, a
// BLOCK_START line starts one and a ONE_LINE line is one on its own
function blocks(text) {
  const out = [];
  let lines = [];
  const end = () => { if (lines.length) out.push(lines.join('\n')); lines = []; };
  for (const line of text.split('\n')) {
    if (/^[ \t]*\r?$/.test(line)) { end(); continue; }
    if (BLOCK_START.test(line)) end();
    lines.push(line);
    if (ONE_LINE.test(line)) end();
  }
  end();
  return out;
}

// A * is expanded in the last part only (D-62): the path passes when at least one entry in its folder matches
// A .. part counts as missing: it can climb out of the repo and name something that exists only on this machine
function pathExists(path, exists, list) {
  if (path.split('/').includes('..')) return false;
  if (!path.includes('*')) return exists(path);
  const slash = path.replace(/\/$/, '').lastIndexOf('/');
  const dir = path.slice(0, slash + 1);
  const last = path.slice(slash + 1).replace(/\/$/, '');
  if (dir.includes('*')) return false;
  const pattern = new RegExp('^' + last.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  return (list(dir) ?? []).some((name) => pattern.test(name));
}
