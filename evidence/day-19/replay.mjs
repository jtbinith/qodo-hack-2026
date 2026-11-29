// Replays one old qodo-gate decision: the same Qodo review of PR #116's head d264fe6, through the gate
// logic before #117 (1e92738) and on main. Pure functions only; nothing is posted.
import { readFileSync } from 'node:fs';
const inp = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const review = { ...inp.review, at: Date.parse(inp.review.at_iso) };
const old = await import('./old/runner-lib.mjs'), now = await import('./new/runner-lib.mjs');
const o = old.gateVerdict(inp.read, inp.head, { prHead: inp.head });
console.log(`before #117 (1e92738): ${old.gateStatus(o).state}. ${old.gateStatus(o).description}`);
let g = now.gateVerdict(inp.read, inp.head, { prHead: inp.head });
const a = g.state === 'incomplete' ? now.acceptLocalOnly({ read: inp.read, head: inp.head, review, ciOk: inp.ciOk }) : null;
if (a?.ok) g = a.g;
console.log(`main: acceptLocalOnly -> ok=${a?.ok} (${a?.why ?? 'accepted'})`);
console.log(`main: ${now.gateStatus(g).state}. ${now.gateStatus(g).description}`);
