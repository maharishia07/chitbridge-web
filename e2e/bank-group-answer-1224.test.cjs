'use strict';
// @type: unit
/**
 * bank-group-answer-1224.test.cjs - the group board's two boxes: every group opens with ITS OWN answer, the guess is said in words and put in the box, and the tax kind follows the account.
 *
 * OWNS      the proof, as a person meets it (the board's own HTML is read and its own onchange handlers are pressed; the real AU pack and the real engine readers answer), that
 *           (1) after group A is accepted as Motor vehicle expenses + Taxable, group B opens with B's suggestion or nothing, never A's choice (the fault of 24 Dec 2026: bank fees opened on Motor vehicle, Taxable, A$2.73 of GST one press away),
 *           (2) a row says its guess in the chart's words, never a raw key, and the same guess is in the What-was-it box, (3) a group nobody guessed opens with nothing chosen, says so, and says why Accept is off,
 *           (4) the tax kind follows an account the pack gives a kind (bank account fees: input-taxed), a person's own kind stays, and a kind that only followed is cleared by an account the pack says nothing about,
 *           (5) a taught answer stands, lines that disagree suggest nothing, (6) the confirm still carries the engine's per-line tax, added once.
 * HAND FIGURES  CAR WASH 4 x A$15.00: GST inside each line 15.00 / 11 = 1.3636, rounded per line 1.36, four lines 5.44 (the engine's per-line figure; 60.00 / 11 = 5.45 would be a second calculation).
 *               ACCOUNT KEEPING FEE 3 x A$10.00 = A$30.00, input-taxed, no GST; A's answer on it would have claimed 30.00 / 11 = A$2.73 that does not exist.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-group-answer-1224.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const pub = (name) => path.join(__dirname, '..', 'public', name), src = (name) => fs.readFileSync(pub(name), 'utf8');
const fill = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
let ran = 0, failed = 0;
/** one check: every check runs, so a red run names each fault it found */
const check = (name, passed, seen) => { ran++; if (passed) return console.log('ok  ' + name); failed++; console.log('XX  ' + name + (seen === undefined ? '' : '  (saw: ' + JSON.stringify(seen) + ')')); };

/* the page, as accounts.html loads it: the real engines (tax packs, bank entry, bank recon), then the three app files of the board */
const page = { console, setTimeout, Promise };
page.window = page;
vm.createContext(page);
['money', 'tax', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting-depreciation', 'posting', 'bank-entry', 'bank-json', 'bank-brs', 'bank-files', 'bank-recon-match', 'bank-recon'].forEach((name) => vm.runInContext(src('engine/' + name + '.js'), page)); /* the page's own order (accounts.html) */
const pack = page.CBRegulation.resolve({ country: 'AU' });
Object.assign(page, {
  CBBankPreview: { stepOneWords: require(pub('app/bank-preview-line.js')).stepOneWords },
  tx: (text) => text, txf: fill, txn: (one, many, count, params) => fill(count === 1 ? one : many, Object.assign({ count }, params)),
  bkMoney: (minor) => 'A$' + (minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }), bkCur: () => 'AUD', bkDate: (day) => day, bkstE: (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
  bkbCountry: () => 'AU', bankStmtPaint: () => {}, bkshPaint: () => {}, api: async () => ({ takes_drawings: false }), bkQuiet: () => {},
  CBUiMoney: { input: (field) => '<input data-testid="' + field.tid + '">' }
});
['app/bank-groups.js', 'app/bank-bulk.js', 'app/bank-bulk-filters.js', 'app/bank-group-board.js'].forEach((name) => vm.runInContext(src(name), page));

/* the statement: five payees. The tax an answered line carries is the ENGINE's figure, handed in here per line (136 on 1500), never worked by the board */
const line = (key, narration, minor, event) => ({ key, state: 'needs_you', event: event || null, tax: null, line: { date: '2026-10-2' + key.slice(-1), narration, debit_minor: minor, credit_minor: 0 } });
const lines = [
  line('w1', 'CAR WASH', 1500), line('w2', 'CAR WASH', 1500), line('w3', 'CAR WASH', 1500), line('w4', 'CAR WASH', 1500),
  line('f1', 'ACCOUNT KEEPING FEE', 1000, { type: 'expense', class: 'bank_charges' }), line('f2', 'ACCOUNT KEEPING FEE', 1000, { type: 'expense', class: 'bank_charges' }), line('f3', 'ACCOUNT KEEPING FEE', 1000, { type: 'expense', class: 'bank_charges' }),
  line('o1', 'OFFICE SUPPLY', 4400), line('o2', 'OFFICE SUPPLY', 4400),
  line('m1', 'MERCHANT FEE', 2200, { type: 'expense', class: 'bank_charges' }), line('m2', 'MERCHANT FEE', 2200, { type: 'expense', class: 'bank_charges' }),
  line('t1', 'SHELL COLES', 5500, { type: 'expense', class: 'fuel', tax_kind: 'gst_free' }), line('t2', 'SHELL COLES', 5500, { type: 'expense', class: 'fuel', tax_kind: 'gst_free' }),
  line('x1', 'MIXED PAYEE', 3000, { type: 'expense', class: 'fuel' }), line('x2', 'MIXED PAYEE', 3000, { type: 'expense', class: 'rent' }),
  line('v1', 'OVERDRAFT SERVICE FEE', 1000, { type: 'expense', class: 'bank_charges' }), line('v2', 'OVERDRAFT SERVICE FEE', 1000, { type: 'expense', class: 'bank_charges' }),
  line('i1', 'INTERNATIONAL SERVICE FEE', 1000, { type: 'expense', class: 'bank_charges' }), line('i2', 'INTERNATIONAL SERVICE FEE', 1000, { type: 'expense', class: 'bank_charges' }),
  Object.assign(line('r1', 'FLAGGED RULE', 3000, { type: 'expense', class: 'fuel', tax_kind: 'taxable' }), { blockers: ['rule_check'] }), Object.assign(line('r2', 'FLAGGED RULE', 3000, { type: 'expense', class: 'fuel', tax_kind: 'taxable' }), { blockers: ['rule_check'] })
];
const byKey = new Map(lines.map((one) => [one.key, one])), laid = [], posted = [], confirms = [];
let waiting = lines.map((one) => one.key);
const ENGINE_TAX = { taxable: (minor) => Math.round(minor / 11) }; /* stands in for the engine's own per-line tax (1500 -> 136); the board must only add these */
const controller = {
  resolveMany: (keys, answer) => { laid.push({ keys: keys.slice(), answer }); keys.forEach((key) => { const item = byKey.get(key); item.event = { type: 'expense', class: answer.account, tax_kind: answer.tax_kind }; item.ready = true; item.tax = { tax_minor: ENGINE_TAX[answer.tax_kind] ? ENGINE_TAX[answer.tax_kind](item.line.debit_minor) : 0 }; }); },
  forget: () => {},
  checkpoint: () => () => {}
};
Object.assign(page, {
  BKSH: { posting: false, ctl: controller }, bgrNeedKeys: () => waiting, bkshGuessItem: (key) => ({ item: byKey.get(key) || null }),
  bulkChart: () => ({ expense: pack.expense_classes, taxKinds: page.CBBankEntry.taxKinds(pack, '2026-12-24').map((one) => ({ id: one.id, name: one.name })) }),
  confirmAsk: (title, body, yesWords, yes) => { confirms.push(body); return yes(); },
  bulkRun: async (keys) => { posted.push(keys.slice()); waiting = waiting.filter((key) => keys.indexOf(key) < 0); }
});

/* a person's hands and eyes on the board */
const board = () => page.bgbBoardHtml(waiting.map((key) => byKey.get(key)));
const boxOf = (html, testid) => (new RegExp('<select[^>]*data-testid="' + testid + '"[^>]*>(.*?)</select>').exec(html) || [])[1] || '';
const chosen = (html, testid) => { const hit = /<option value="([^"]*)" selected>/.exec(boxOf(html, testid)); return hit ? hit[1] : '(none selected)'; };
const choose = (testid, value) => { const handler = new RegExp('data-testid="' + testid + '"[^>]*onchange="(\\w+)\\(\'(\\w+)\'').exec(board()); page[handler[1]](handler[2], value); };
const wordsOf = vm.runInContext('bgpWordsOf', page); /* a const of the page's files is read in the page's own scope */
const keyOf = (narration) => wordsOf({ line: { narration } });
const open = (narration) => { page.bgbToggle(keyOf(narration)); return board(); };
const rowOf = (html, narration) => (new RegExp('<div class="bgb-row"[^>]*data-group="' + keyOf(narration) + '">(.*?)</small>').exec(html) || [])[1] || '';
const acceptOff = (html) => /data-testid="bank-group-accept" disabled/.test(html);
const NAME = { fuel: 'Motor vehicle expenses', bank_account_fees: 'Bank account fees (input-taxed)', bank_charges: 'Bank and merchant fees' };

(async () => {
  /* 1. group A (CAR WASH): nobody guessed it, the person answers Motor vehicle expenses + Taxable and accepts */
  let html = open('CAR WASH');
  check('no line has a guess: the row says "no guess yet", never "mixed" (FIN-248)', / · no guess yet$/.test(rowOf(html, 'CAR WASH')), rowOf(html, 'CAR WASH'));
  /* one guess among lines with none is no disagreement; two different guesses are */
  const disagree = (...classes) => vm.runInContext('bgpDisagree', page)(classes.map((found) => ({ line: { narration: 'ZZ' }, event: found ? { class: found } : {} })), null, null);
  check('"mixed" only for two different guesses', disagree('fuel', 'rent') && !disagree('fuel', '') && !disagree('fuel', 'fuel') && !disagree('', ''));
  check('A opens with nothing chosen (no guess on CAR WASH)',chosen(html, 'bank-group-account') === '' && chosen(html, 'bank-group-kind') === '', [chosen(html, 'bank-group-account'), chosen(html, 'bank-group-kind')]);
  choose('bank-group-account', 'fuel');
  choose('bank-group-kind', 'taxable');
  page.bgbAccept(keyOf('CAR WASH'));
  await new Promise((resume) => setTimeout(resume, 0));
  check('A is laid with the two boxes and posted in one run', laid.length === 1 && laid[0].answer.account === 'fuel' && laid[0].answer.tax_kind === 'taxable' && posted.length === 1 && posted[0].length === 4, { laid, posted });
  check('the confirm is the review line with the per-line tax added once: 4 x A$15.00, tax A$5.44 (not 60.00 / 11 = 5.45)', /4 to Motor vehicle expenses, A\$60\.00, tax A\$5\.44\./.test(confirms[0] || ''), confirms[0]);

  /* 2. group B (ACCOUNT KEEPING FEE) opens next: B's own suggestion, never A's choice */
  html = open('ACCOUNT KEEPING FEE');
  const accountB = chosen(html, 'bank-group-account'), kindB = chosen(html, 'bank-group-kind');
  check('B never opens with A\'s account (Motor vehicle expenses)', accountB !== 'fuel', accountB);
  check('B never opens with A\'s tax kind carried over onto another account (Taxable on a bank account fee)', !(kindB === 'taxable'), kindB);
  check('B opens with its own guess in the box: Bank account fees (input-taxed), the pack\'s charge class of the words', accountB === 'bank_account_fees', accountB);
  check('B\'s tax kind is the pack\'s for that fee: input-taxed, so no GST is claimed', kindB === 'input_taxed', kindB);
  check('the row says the guess in the chart\'s words, never a raw key', rowOf(html, 'ACCOUNT KEEPING FEE').indexOf('guess ' + NAME.bank_account_fees) >= 0 && !/bank_charges|bank_account_fees/.test(rowOf(html, 'ACCOUNT KEEPING FEE').replace(/data-[a-z]+="[^"]*"/g, '')), rowOf(html, 'ACCOUNT KEEPING FEE'));
  check('the guess is named under the boxes and the person is told to check it', /data-testid="bank-group-hint">Our guess: Bank account fees \(input-taxed\)\..*Check it before you accept\./.test(html));
  check('with the guess in both boxes the review line shows and Accept is on: the person confirms, nothing is posted by opening', /data-testid="bank-group-review">3 to Bank account fees \(input-taxed\), A\$30\.00</.test(html) && !acceptOff(html) && posted.length === 1);

  /* 3. a group nobody guessed, opened after B: nothing chosen, said in the single line's words, and why Accept is off */
  html = open('OFFICE SUPPLY');
  check('a group with no guess opens with nothing chosen, never the group before it', chosen(html, 'bank-group-account') === '' && chosen(html, 'bank-group-kind') === '', [chosen(html, 'bank-group-account'), chosen(html, 'bank-group-kind')]);
  check('it says so in the single line\'s own words', html.indexOf('Pick one. Nothing is chosen for you.') >= 0);
  check('Accept is off and says why: the account first', acceptOff(html) && />Choose the account first\.</.test(html));

  /* 4. the tax kind follows the account */
  choose('bank-group-account', 'bank_account_fees');
  html = board();
  check('choosing Bank account fees (input-taxed) sets the tax kind to input-taxed', chosen(html, 'bank-group-kind') === 'input_taxed', chosen(html, 'bank-group-kind'));
  choose('bank-group-account', 'fuel');
  html = board();
  check('a kind that only followed is cleared by an account the pack says nothing about, and Accept says what is missing', chosen(html, 'bank-group-kind') === '' && acceptOff(html) && />Now choose the tax kind\.</.test(html), chosen(html, 'bank-group-kind'));
  choose('bank-group-kind', 'gst_free');
  choose('bank-group-account', 'rent');
  html = board();
  check('a kind the person chose stays when the account changes to one with no kind of its own', chosen(html, 'bank-group-kind') === 'gst_free', chosen(html, 'bank-group-kind'));
  choose('bank-group-account', 'bank_account_fees');
  choose('bank-group-kind', 'taxable');
  html = board();
  check('the person can still change a followed kind', chosen(html, 'bank-group-account') === 'bank_account_fees' && chosen(html, 'bank-group-kind') === 'taxable', chosen(html, 'bank-group-kind'));

  /* 5. the other suggestions: the pack's merchant fee, a taught answer, lines that disagree */
  html = open('MERCHANT FEE');
  check('a merchant fee opens on Bank and merchant fees + Taxable (the pack\'s charge table), not on the box left behind', chosen(html, 'bank-group-account') === 'bank_charges' && chosen(html, 'bank-group-kind') === 'taxable', [chosen(html, 'bank-group-account'), chosen(html, 'bank-group-kind')]);
  html = open('SHELL COLES');
  check('an answer the books already taught stands as it is (fuel, GST-free)', chosen(html, 'bank-group-account') === 'fuel' && chosen(html, 'bank-group-kind') === 'gst_free', [chosen(html, 'bank-group-account'), chosen(html, 'bank-group-kind')]);
  html = open('MIXED PAYEE');
  check('lines that do not agree suggest nothing and the row says mixed', chosen(html, 'bank-group-account') === '' && chosen(html, 'bank-group-kind') === '' && / · mixed$/.test(rowOf(html, 'MIXED PAYEE')), rowOf(html, 'MIXED PAYEE'));
  page.bgbToggle(keyOf('MIXED PAYEE'));
  html = open('ACCOUNT KEEPING FEE');
  check('closing and opening again gives the group its own suggestion again', chosen(html, 'bank-group-account') === 'bank_account_fees' && chosen(html, 'bank-group-kind') === 'input_taxed');

  /* 5b. the critic's cases (24 Dec): a fee the pack deliberately asks about, a rule that does not fit, a person's own kind, another country's books in the same page, the Our guess view */
  for (const words of ['OVERDRAFT SERVICE FEE', 'INTERNATIONAL SERVICE FEE']) {
    html = open(words);
    check(words + ': the account is guessed but the tax kind is ASKED, never pre-filled Taxable from the account', chosen(html, 'bank-group-account') === 'bank_charges' && chosen(html, 'bank-group-kind') === '' && acceptOff(html) && />Now choose the tax kind\.</.test(html), [chosen(html, 'bank-group-account'), chosen(html, 'bank-group-kind')]);
  }
  html = open('FLAGGED RULE');
  check('a line whose taught rule does not fully fit (rule_check) suggests nothing', chosen(html, 'bank-group-account') === '' && chosen(html, 'bank-group-kind') === '' && acceptOff(html), [chosen(html, 'bank-group-account'), chosen(html, 'bank-group-kind')]);
  html = open('ACCOUNT KEEPING FEE');
  choose('bank-group-account', 'bank_charges');
  html = board();
  check('on lines the pack calls input-taxed, picking Bank and merchant fees does not follow to Taxable: the kind is asked', chosen(html, 'bank-group-kind') === '' && acceptOff(html), chosen(html, 'bank-group-kind'));
  choose('bank-group-kind', 'gst_free');
  choose('bank-group-account', 'bank_account_fees');
  html = board();
  check('a kind the person chose is never overwritten by an account pick, and the line says the account\'s usual kind', chosen(html, 'bank-group-kind') === 'gst_free' && /This account is usually Input-taxed supply\. Check the tax kind\./.test(html), chosen(html, 'bank-group-kind'));
  html = open('OFFICE SUPPLY');
  choose('bank-group-account', 'bank_account_fees');
  check('a kind that followed the account says so', /The tax kind follows the account: Input-taxed supply\./.test(board()));
  page.bgbToggle(keyOf('OFFICE SUPPLY'));
  const suggest = vm.runInContext('bgpSuggest', page), other = page.CBRegulation.resolve({ country: 'NZ' }), fee = [byKey.get('m1'), byKey.get('m2')];
  const chartOf = (one) => ({ expense: one.expense_classes, taxKinds: page.CBBankEntry.taxKinds(one, '2026-12-24') });
  const alone = page.CBBankEntry.chargeClass(other, 'MERCHANT FEE') || page.CBBankEntry.suggestTaxKind(other, 'MERCHANT FEE') || { kind: '', why: '' }, ours = suggest(fee, chartOf(pack), pack, page.CBBankEntry);
  const after = suggest(fee, chartOf(other), other, page.CBBankEntry);
  check('another country\'s books in the same page never read this pack\'s answer (AU then NZ: NZ says what the engine says of the NZ pack alone)', ours.kind === 'taxable' && (after.kind === '' || after.kind === alone.kind) && (after.why || '') === (after.kind ? alone.why || '' : ''), { alone, after });
  page.bgbView('account');
  html = board();
  check('the Our guess view names its groups in the chart\'s words, never a raw key', !/<b>(bank_charges|fuel|rent|bank_account_fees)<\/b>/.test(html) && html.indexOf('<b>Motor vehicle expenses</b>') >= 0, (html.match(/<b>[^<]*<\/b>/g) || []).join(' '));
  page.bgbView('payee');

  /* 6. nothing here works out tax or posts by itself */
  const boardSource = src('app/bank-group-board.js'), groupsSource = src('app/bank-groups.js');
  check('one place resets the two boxes; no second post path and no tax worked in either file', (boardSource.match(/function bgbFreshAnswer/g) || []).length === 1 && !/postReady|api\('booksEntry|bkshPostLine/.test(boardSource) && !/\/ ?11|\* ?0\.1|rate \*/.test(boardSource + groupsSource));
  console.log(ran - failed + ' of ' + ran + ' checks passed');
  process.exit(failed ? 1 : 0);
})().catch((failure) => { console.log('XX  the run stopped: ' + (failure && failure.stack || failure)); process.exit(1); });
