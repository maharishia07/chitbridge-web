'use strict';
// @type: unit
/**
 * acc527-step-names.test.cjs - ACC-527: the person on a step of an action is read from the api's own step shape.
 * GET /api/books-actions/:id answers steps[] { step, role, identity_id, name, firm, reason, at } (lib/books-actions-contract.js); the page read
 * actor_name / firm_name, which are not on the answer, so every step said a dash even when the person was named (found in the ACC-447 final run, 14 Dec 2026).
 *
 * OWNER     cb-accounting
 * RISK      auditor trail (who did a step)
 * OWNS      stepWords / byWords / reviewWords / standsWords through the ONE personWords helper in public/app/books-actions-view.js
 * CALLED BY CI (offline guards) · by hand: node e2e/acc527-step-names.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * FLOW      the api's real step shape -> stepWords -> the person's name (and firm), or "Name not recorded" when the answer carries none; a stamp that does not exist yet stays a dash (nobody has done that step)
 * FAILS WHEN  a named step reads a dash, a missing name reads "null" or a dash, or the page reads actor_name / firm_name again
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-actions-view.js'), 'utf8');
let failures = 0;
const check = (ok, msg) => { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) failures++; };
/** one nested function's source, by name (two-space indent inside the page's closure) */
const fn = (name) => { const at = src.indexOf('\n  function ' + name + '('); if (at < 0) return ''; const end = src.indexOf('\n  }\n', at); return src.slice(at, end + 5); };
const ctx = { esc: (v) => String(v), words: (v) => v, STATE: { prepared: 'Prepared', returned: 'Sent back' }, dayWords: () => '14 Dec' };
vm.createContext(ctx);
vm.runInContext(['personWords', 'stepWords', 'byWords'].map(fn).join('\n'), ctx);
const li = (step) => ctx.stepWords(step);

console.log('\n== ACC-527 · the person on a step ==\n');
const named = li({ step: 'prepared', role: 'preparer', identity_id: 'i1', name: 'Priya Nair', firm: 'Acme Books Pty Ltd', reason: null, at: '2026-12-14T06:11:00Z' });
check(/Priya Nair, Acme Books Pty Ltd/.test(named) && !/—/.test(named), 'the api\'s real step (name + firm): the person and the firm are said, no dash');
const firmOnly = li({ step: 'prepared', role: 'preparer', identity_id: 'i2', name: 'Acc447 Marsh Advisers (SIT)', firm: null, reason: null, at: '2026-12-14T06:11:00Z' });
check(/Acc447 Marsh Advisers \(SIT\)/.test(firmOnly) && !/—|null/.test(firmOnly), 'a step with a name and no firm: the name alone');
const noName = li({ step: 'returned', role: 'owner', identity_id: 'i3', name: null, firm: null, reason: 'Not ours', at: '2026-12-14T06:25:00Z' });
check(/Name not recorded/.test(noName) && !/null|<b>[^<]*<\/b> · —/.test(noName) && /Not ours/.test(noName), 'a step whose name is missing says so in words, and keeps the reason');
const noNameFirm = li({ step: 'prepared', role: 'preparer', identity_id: 'i4', name: null, firm: 'Acme Books Pty Ltd', reason: null, at: '2026-12-14T06:11:00Z' });
check(/Name not recorded, Acme Books Pty Ltd/.test(noNameFirm), 'no name but a firm: both facts are said');
check(ctx.byWords(null) === '—', 'no stamp yet (nobody has done the step): still a dash');
check(ctx.byWords({ name: 'Priya Nair', firm: 'Acme' }) === 'Priya Nair, Acme' && /Name not recorded/.test(ctx.byWords({ name: null, firm: null })), 'the row stamp reads through the same helper');
check(!/step\.actor_name|step\.firm_name/.test(src), 'the page no longer reads actor_name / firm_name off a step');
process.exitCode = failures ? 1 : 0;
console.log('\n' + (failures ? failures + ' FAILED' : 'passed'));
