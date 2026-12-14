'use strict';
// @type: unit
/**
 * acc447-screen.test.cjs - ACC-447 screen half, no browser, no api: an adviser under owner_approves proposes, the owner accepts (reviewed or not).
 *
 * OWNS      (1) the owner is offered Accept on a row still waiting for review AND on a reviewed one, the firm never (books-actions-view.js OWNER_ACCEPTS) · ACTION_NOT_REVIEWED is gone and ACTION_SELF_REVIEW no longer says a colleague must review first
 *           (2) the ONE held sentence (bkshHeldWords) and the ONE writer (bkshSay): with no sheet open the press still says it, as a toast · a held line leaves the "to answer" count the same session · the line under a ready line says what Add does for a proposing adviser, the shared sentence for a posting one
 *           (3) a statement question still open (a line dated after today) is the Add's blocker, said before the press with the controller's own Confirm; none once ticked, none when nothing is pending
 * CALLED BY CI (offline guards) · by hand: node e2e/acc447-screen.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let failures = 0;
const check = (ok, msg) => { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) failures++; };
const fill = (s, h) => Object.keys(h || {}).reduce((t, k) => t.split('{' + k + '}').join(h[k]), s);
/** one top-level function's source, by name */
const fn = (src, name) => { const at = src.indexOf('\nfunction ' + name + '('); const end = src.indexOf('\n}\n', at); return at < 0 ? '' : src.slice(at, end + 3); };

/* (1) who is offered Accept */
const actions = read('books-actions-view.js'), grant = read('books-grant-api.js');
check(/var OWNER_ACCEPTS = \{ waiting_review: 1, waiting_accept: 1 \};/.test(actions), 'the owner may accept waiting_review (not reviewed) and waiting_accept (reviewed)');
const may = { r: null }; vm.createContext(may);
vm.runInContext(/var OWNER_ACCEPTS = [^\n]*\n[^\n]*\n\s*function mayAccept[^\n]*/.exec(actions)[0], may);
const mixed = [{ state: 'waiting_accept' }, { state: 'waiting_accept' }, { state: 'waiting_review' }, { state: 'accepted' }];
check(mixed.filter((r) => may.mayAccept(true, r)).length === 3 && mixed.filter((r) => may.mayAccept(false, r)).length === 0, 'mixed list (2 reviewed, 1 not, 1 closed): the owner may accept 3, a firm person none');
check(/when: function \(r\) \{ return mayAccept\(owner, r\); \}/.test(actions) && /picked\.filter\(function \(r\) \{ return mayAccept\(view\.o\.mode === 'owner', r\); \}\)/.test(actions), 'the row button and the bulk accept read the one mayAccept');
check(/return !owner && r\.state === 'waiting_review'/.test(actions), 'the firm gets Review, never Accept');
check(!/ACTION_NOT_REVIEWED/.test(grant) && /ACTION_SELF_REVIEW: 'You prepared this, so a colleague has to send it back\./.test(grant) && !/colleague has to review/.test(grant), 'no refusal tells the owner a colleague must review first');
check(/entryHtml\(rows\[0\], seen\)/.test(actions) && /reviewLine\(rows\)/.test(actions) && /are not reviewed/.test(actions) && /reviewWords\(rows\[0\]\)/.test(actions), 'the confirm shows the entry and the review words before the press');
check(/total_minor: row\.total_minor, currency: row\.currency/.test(actions), 'the accept still carries the total and currency of the ROW, never the preview');

/* (2) the held sentence, the one writer, the line under a ready line */
const sheet = read('cap-bank-sheet.js'), opening = read('cap-bank-opening.js'), toasts = [], nodes = {};
const box = { tx: (s) => s, txf: fill, txn: (one, other, n, v) => fill(n === 1 ? one : other, Object.assign({ count: n }, v)), toast: (w) => toasts.push(w), bkshEl: (id) => nodes[id] || null, CBBooksActing: { proposes: () => true } };
vm.createContext(box);
vm.runInContext([fn(sheet, 'bkshSay'), fn(opening, 'bankHeldWords'), fn(sheet, 'bkshAddedWords'), fn(opening, 'bankAddBelow')].join('\n'), box);
box.bkshSay('Sent to the owner to approve.', true);
check(toasts.length === 1 && /Sent to the owner/.test(toasts[0]), 'no sheet open (the one-line view): the press says it as a toast, never nothing');
nodes.bks_say = { textContent: '', className: '' }; toasts.length = 0;
box.bkshSay('Sent to the owner to approve.', true);
check(!toasts.length && /Sent to the owner/.test(nodes.bks_say.textContent), 'sheet open: the sheet says it, no toast on top');
const only = box.bkshAddedWords({ added: 0, failed: 0, held: 1 });
check(only === box.bankHeldWords(1) && !/0 added/.test(only), 'a press that only sent a line says the held sentence alone, never "0 added"');
check(/join your books when the owner accepts/.test(box.bankHeldWords(2)) && !/added to your books/.test(box.bankHeldWords(2)), 'the held sentence never says added');
check(/to the owner to approve/.test(box.bankAddBelow()) && !/put it in your books/.test(box.bankAddBelow()), 'a proposing adviser: the line under a ready line says it goes to the owner');
box.CBBooksActing.proposes = () => false;
check(box.bankAddBelow() === '', 'a posting seat: nothing of its own, so the one shared sentence stands');
const asks = read('bank-preview-ui-asks.js');
check(/\(ctx\.cfg\.addBelow && ctx\.cfg\.addBelow\(\)\) \|\| inWords\(ADD_BELOW\)/.test(asks) && [asks, sheet, opening, read('cap-bank.js')].map((s) => (s.match(/Press the Add button below/g) || []).length).join() === '1,0,0,0', 'the wizard asks the host first, and the shared sentence is written once, in one file');

/* (2b) a held line leaves "to answer" in the same session; any other stays */
const bank = read('cap-bank.js');
check(/bankRowOverride\(group, item\) \|\|/.test(bank) && /typeof bankIsHeld === 'function' && bankIsHeld\(item\) \? 'waiting' : null/.test(opening), 'the page counts a held line in no "to answer" list');
const held = { r: null };
const hb = { BKSH: { ctl: { view: () => ({ results: { 'bank:x-1': held.r } }) } }, bkshItemOf: () => ({ key: 'bank:x-1' }) };
vm.createContext(hb); vm.runInContext(fn(opening, 'bankIsHeld'), hb);
held.r = { ok: true, held: true }; check(hb.bankIsHeld({ i: 0 }) === true, 'a line sent to the owner is held');
held.r = { ok: true, entry_no: 'E1' }; check(hb.bankIsHeld({ i: 0 }) === false, 'an added line is not held');
held.r = { ok: false, why: 'x' }; check(hb.bankIsHeld({ i: 0 }) === false, 'a refused line is still to answer');
held.r = undefined; check(hb.bankIsHeld({ i: 0 }) === false, 'an untouched line is still to answer');

/* (3) the future-date blocker */
const ctxB = { tx: (s) => s, bankOpeningFacts: () => null, bkbCheck: () => null, bkbE: (s) => s, bankPaint: () => { ctxB.painted = true; } };
vm.createContext(ctxB);
vm.runInContext([fn(opening, 'bankCheckBlocker'), fn(opening, 'bankAddBlocker'), fn(opening, 'bankConfirmCheck')].join('\n'), ctxB);
ctxB.BKSH = { ctl: { confirmCheck: (c) => { ctxB.ticked = c; return true; } } };
check(ctxB.bankAddBlocker() === null, 'nothing pending: Add is not held');
const pending = { items: [{ code: 'future_dated_lines', level: 'confirm', why: '1 line is dated after today (14 Dec 2026), the first on 20 Dec 2026.' }], pending: ['future_dated_lines'] };
ctxB.bkbCheck = () => pending;
const blocked = ctxB.bankAddBlocker();
check(blocked && blocked.confirm === 'future_dated_lines' && /dated after today/.test(blocked.words) && /will not be added/.test(blocked.words) && /Confirm/.test(blocked.words), 'a line dated after today: the blocker says why, in the check\'s own words, before the press');
ctxB.bkbCheck = () => ({ items: [{ code: 'before_books_start', why: 'x' }], pending: ['before_books_start'] });
check(/Confirm it to go on/.test(ctxB.bankAddBlocker().words) && !/future/.test(ctxB.bankAddBlocker().words), 'another question keeps its own words, no future-date sentence');
ctxB.bkbCheck = () => pending;
ctxB.bankConfirmCheck(blocked.confirm);
check(/blocker\.confirm\) return '<p class="pe-note" data-testid="' \+ testid \+ '-why">' \+ bkbE\(blocker\.words\)/.test(opening), 'the button never stands alone: the words why come with it');
check(ctxB.ticked === 'future_dated_lines' && ctxB.painted === true, 'Confirm is the controller\'s own confirmCheck, then the page paints');
ctxB.bkbCheck = () => Object.assign({}, pending, { pending: [] });
check(ctxB.bankAddBlocker() === null, 'once ticked: Add is free');
ctxB.bankOpeningFacts = () => ({ offer: null });
ctxB.bkbCheck = () => pending;
check(/right bank account/.test(ctxB.bankAddBlocker().words), 'the opening question still comes first');
console.log(failures ? failures + ' failed' : 'acc-447 screen: all ok');
process.exit(failures ? 1 : 0);
