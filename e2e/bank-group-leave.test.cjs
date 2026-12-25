'use strict';
// @type: unit
/**
 * bank-group-leave.test.cjs - the open group of the Bank board asks before a way out drops the person's answer (R18: public/app/bank-group-board.js::bgbOpenHtml was the one circle form that did not).
 *
 * OWNS      the proof that bgbOpenHtml registers ONE form with CBUnsaved (key bank-group) and that its dirty test says "moved" exactly when a person's own answer stands on an open group that is on screen:
 *           an account or a tax kind they chose, a line unticked, or where the unticked lines go. The group's own suggestion, a closed group, a finished run and a board that is not on screen are not work.
 *           The question itself (Discard / Stay on the side menu, Back, reload, a client switch) is CBUnsaved's, proven by its own tests; on a real screen: e2e/bank-group-answer-live.cjs (a SIT box).
 * HAND CASE ACCOUNT KEEPING FEE (3 lines, the pack guesses bank fees): opened = not moved. The person picks Motor vehicle expenses = moved. Closed = not moved. CAR WASH (no guess): opened = not moved; tax kind chosen = moved;
 *           one line unticked = moved; while the run adds the lines = not moved; accepted and run = not moved.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-group-leave.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const pub = (name) => path.join(__dirname, '..', 'public', name), src = (name) => fs.readFileSync(pub(name), 'utf8');
const fill = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
let ran = 0, failed = 0;
const check = (name, passed, seen) => { ran++; if (passed) return console.log('ok  ' + name); failed++; console.log('XX  ' + name + (seen === undefined ? '' : '  (saw: ' + JSON.stringify(seen) + ')')); };

/* the page as accounts.html loads it (the real engines and pack), with the unsaved helper's door and the screen stood in */
const forms = new Map(), screen = { html: '' };
const page = { console, setTimeout, Promise, CBUnsaved: { form: (registration) => forms.set(registration.key, registration) }, document: { querySelector: (selector) => (selector === '[data-testid="bank-group-window"]' && /data-testid="bank-group-window"/.test(screen.html) ? {} : null) } };
page.window = page;
vm.createContext(page);
['money', 'tax', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting-depreciation', 'posting', 'bank-entry', 'bank-json', 'bank-brs', 'bank-files', 'bank-recon-match', 'bank-recon'].forEach((name) => vm.runInContext(src('engine/' + name + '.js'), page));
const pack = page.CBRegulation.resolve({ country: 'AU' });
const line = (key, narration, minor, event) => ({ key, state: 'needs_you', event: event || null, tax: null, line: { date: '2026-10-2' + key.slice(-1), narration, debit_minor: minor, credit_minor: 0 } });
const lines = [line('w1', 'CAR WASH', 1500), line('w2', 'CAR WASH', 1500), line('f1', 'ACCOUNT KEEPING FEE', 1000, { type: 'expense', class: 'bank_charges' }), line('f2', 'ACCOUNT KEEPING FEE', 1000, { type: 'expense', class: 'bank_charges' }), line('f3', 'ACCOUNT KEEPING FEE', 1000, { type: 'expense', class: 'bank_charges' })];
const byKey = new Map(lines.map((one) => [one.key, one]));
let waiting = lines.map((one) => one.key);
const midRun = [];
Object.assign(page, {
  CBBankPreview: { stepOneWords: require(pub('app/bank-preview-line.js')).stepOneWords },
  tx: (text) => text, txf: fill, txn: (one, many, count, params) => fill(count === 1 ? one : many, Object.assign({ count }, params)),
  bkMoney: (minor) => 'A$' + (minor / 100).toFixed(2), bkCur: () => 'AUD', bkDate: (day) => day, bkstE: (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
  bkbCountry: () => 'AU', bankStmtPaint: () => {}, bkshPaint: () => {}, api: async () => ({ takes_drawings: false }), bkQuiet: () => {},
  CBUiMoney: { input: (field) => '<input data-testid="' + field.tid + '">' }
});
['app/bank-groups.js', 'app/bank-bulk.js', 'app/bank-bulk-filters.js', 'app/bank-group-board.js'].forEach((name) => vm.runInContext(src(name), page));
Object.assign(page, { /* after the files: the sheet, the chart and the run are the page's own doors, stood in */
  BKSH: { posting: false, ctl: { resolveMany: (keys, answer) => keys.forEach((key) => Object.assign(byKey.get(key), { event: { type: 'expense', class: answer.account, tax_kind: answer.tax_kind }, ready: true, tax: { tax_minor: 0 } })), forget: () => {}, checkpoint: () => () => {} } },
  bgrNeedKeys: () => waiting, bkshGuessItem: (key) => ({ item: byKey.get(key) || null }),
  bulkChart: () => ({ expense: pack.expense_classes, taxKinds: page.CBBankEntry.taxKinds(pack, '2026-12-24').map((one) => ({ id: one.id, name: one.name })) }),
  confirmAsk: (title, body, yesWords, yes) => yes(), bulkRun: async (keys) => { page.BKSH.posting = true; midRun.push(moved()); page.BKSH.posting = false; waiting = waiting.filter((key) => keys.indexOf(key) < 0); } /* the run as the page sees it: posting is on while lines are added, and what a way out would be asked then is noted */
});

/* a person's hands on the board: every press repaints the screen, as bankStmtPaint does */
const keyOf = (narration) => vm.runInContext('bgpWordsOf', page)({ line: { narration } });
const paint = () => { screen.html = page.bgbBoardHtml(waiting.map((key) => byKey.get(key))); return screen.html; };
const press = (act) => { act(); paint(); };
const boardNow = () => vm.runInContext('GROUP_BOARD', page); /* a const of the page's files is read in the page's own scope */
const moved = () => { const one = forms.get('bank-group'); return !!one && one.dirty(); };

(async () => {
  paint();
  check('a board with no group open registers nothing and asks nothing', forms.size === 0 && !moved());
  press(() => page.bgbToggle(keyOf('ACCOUNT KEEPING FEE')));
  check('bgbOpenHtml registers ONE form by its key (a repaint replaces it, never stacks)', forms.size === 1 && forms.has('bank-group') && typeof forms.get('bank-group').save === 'undefined', [...forms.keys()]);
  check('a group opened on its own guess is not work: nothing is asked', !moved() && boardNow().account !== '', boardNow().account);
  press(() => page.bgbAnswer('account', 'fuel'));
  check('the person picks another account: leaving asks', moved());
  screen.html = '';
  check('...but only while the group is on screen (another view holds no window, so Discard is not asked twice)', !moved());
  paint();
  press(() => page.bgbToggle(keyOf('ACCOUNT KEEPING FEE')));
  check('closing the group drops the answer (bgbFreshAnswer): nothing is asked', !moved());
  press(() => page.bgbToggle(keyOf('CAR WASH')));
  check('a group nobody guessed opens with nothing chosen: nothing is asked', !moved() && boardNow().account === '');
  press(() => page.bgbAnswer('kind', 'taxable'));
  check('a tax kind the person chose is work', moved());
  press(() => page.bgbAnswer('kind', ''));
  check('the choice taken back is not work', !moved());
  press(() => page.bgbPick('w2', true));
  check('a line unticked is work', moved());
  press(() => page.bgbPick('w2', false));
  press(() => page.bgbSet('move', 'later'));
  check('where the unticked lines go is work', moved());
  press(() => page.bgbSet('move', 'none'));
  press(() => page.bgbAnswer('account', 'fuel'));
  press(() => page.bgbAnswer('kind', 'taxable'));
  check('answered and not yet accepted: leaving asks', moved());
  await page.bgbAccept(keyOf('CAR WASH'));
  await new Promise((done) => setTimeout(done, 20));
  paint();
  check('while Accept is adding the lines nothing is asked: the answer is being sent, not lost (a menu or Back press mid-run)', midRun.length === 1 && midRun[0] === false, midRun);
  check('accepted and run: the lines are added, nothing is left to ask about', !moved() && waiting.indexOf('w1') < 0, waiting);
  console.log(ran - failed + ' of ' + ran + ' checks passed');
  process.exit(failed ? 1 : 0);
})().catch((failure) => { console.log('XX  the run stopped: ' + ((failure && failure.stack) || failure)); process.exit(1); });
