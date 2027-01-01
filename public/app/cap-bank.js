/* cap-bank.js — BANK on CB Accounts (Daily): a statement file is read, matched to the shop's bank ledger, and the lines the Ledger lacks are added.
 * OWNS the Bank page (a statement read in the browser, matched to the ledger, the band and the sign-off tabs; the lines list is cap-bank-rows.js) · CALLED BY accounts.html, cap-bank-rows.js, cap-bank-sheet.js, cap-bank-opening.js · FLOW DECISIONS.md "Bank reconciliation runs on the SHOP'S DEVICE": engine parses the file → matches the ledger → the owner confirms each missing line in ＋ Entry → POST /events
 * server, through the normal path (POST /events → MJ).
 *
 * ⭐ THE STATEMENT FILE IS NEVER UPLOADED. It is read with File.text(), parsed here, and held in memory. Nothing in this file passes its text, its name or any
 *   of its lines to api() or fetch — the only things that leave the device are the confirmed entries (a date, an amount, a note the owner saw in the preview).
 * ⭐ THE PAGE COMPUTES NO MONEY. Matching, suggestions and the BRS are the engine's; the books' balance is the API's ledger closing figure; every amount is shown
 *   through bkMoney / bkDrCr.
 * ⭐ NO DOUBLE POSTING (until the server keeps a match record): each entry carries client_ref = bank:<file hash>:<line no>, so posting the same line twice answers the
 *   first entry; and once an entry is saved the page fetches the ledger again, so the line is simply matched.
 * Never the word "accounting" on a screen.
 *
 * ⭐ BR1 · THE RAIL ALREADY TOLD US (2026-10-13). Each statement line is put against THREE things — the line ↔ the other party's payment chit ↔
 *   the ledger entry (CBBankRecon.explain, engines v1.44.0). GET /api/books/bank/rail brings the advices on my copies (M30) and the bank questions
 *   I asked — the only thing asked of the server is the statement's two dates. States: Settled (their chit + my books: ✓ Accept, one tap) ·
 *   Told (their chit, not in my books: Record — the pay sheet opens with their amount, reference and bills) · In books · Check · Asked ·
 *   Suggested · Needs you. A line nobody explained → ✉ Ask: a message chit to the party ("INR 4,200.00 on 12 Oct, ref R — which bill?"), only
 *   the date, the amount and the reference travel; their advice answers it, for both books. Better than Xero / QBO: they GUESS from amount and
 *   narration; we confirm from a sealed record both sides hold, and ask the payer when nobody did.
 * ⭐ THE MARKS: accept marks, notes and the rules learned (CBBankRecon.step / learn) stay in localStorage as the cache; the shared record (FIN-70, cap-bank-store.js) keeps the marks too and until it is set up says so. Undo takes an accept back and keeps the notes; a note never blocks accepting; a learned rule is only a suggestion, shown with where it came from. The count of lines that need a person rides to Accounts Home (bankTodoItem).
 * OWNS      the Bank view of CB Accounts (Daily › Bank): the statement read on the device (bankView · bankRun · bkbLoad), each line's state (bankRail · bankExplain · bankList),
 *           accept · undo · forget · note · record · ask (cap-bank-rows.js: bankAccept · bankUndo · bankForget · bankNote · bankRecord · bankAsk), the BRS and its CSV (bankBrsPaint · bankBrsCsv ·
 *           bankBrsDownload)
 * CALLED BY public/accounts.html (script tag; BK.views bank: bankView). Nothing else loads it: app.html has no ensureCap name for it (so it is a customer file, not app.html-only)
 * FLOW      pick a statement file → parsed in the browser (CBBankRecon) → the shop's bank ledger + GET /api/books/bank/rail → lines painted by state → accept · record (enOpen) · ask (bankAsk) → ledger read again
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
/* stmtAcct = the account the statement on screen was read FOR; stmtCur = the currency the person said the file is in (B5-05: never the account's by default) */
const BANK_PAGE = { acct: '', stmtAcct: '', stmtCur: '', preset: '', file: null, parsed: null, ledger: null, m: null, rows: [], tab: 'lines', bal: '', view: 'home' }; /* view: 'home' (the page the menu's Bank always opens on) | 'lines' (a statement's lines; cap-bank-home.js) */ /** the hub reads a file for its own tabs with the reader's paint held back (on) and lets it paint again (off) */ function bankHubQuiet(on) { BANK_PAGE.hubQuiet = on; } const bankSignNext = (fig) => !!fig && !!(fig.nil || fig.explained) && typeof bankStoreSignButton === 'function'; /* bankSignNext: ready to sign, and the box that draws the button is there */ function bankMayPaint(res) { return !!res && !(BANK_PAGE.hubHeld && BANK_PAGE.view !== 'lines'); } /** the one way another file reads it */ function bankPageNow() { return BANK_PAGE; }
const bkbE = (v) => esc(v);
/** W-20 (CUR-1): a figure on a bank screen ALWAYS names its currency (A$20,535.00): the ONE formatter, bkMoney. There is no bare mode (a bare amount reads as no money; guard: e2e/money-input-guard.cjs). A figure of another currency passes its code as c. */
function bkbFig(minor, c) {
  const code = String(c || bkCur() || '').toUpperCase();
  return bkMoney(minor, code || undefined);
}
const bkbEl = (id) => document.getElementById(id);
const bkbWords = {
  /* what the engine's proposal means, in the shop's words */
  'expense:bank_charges': 'Bank charge',
  'other_income:interest_received': 'Interest received',
  'contra:bank>cash': 'Cash drawn from the bank',
  'contra:cash>bank': 'Cash paid into the bank',
  payment_received: 'Payment received from a customer',
  payment_made: 'Payment made to a supplier',
  cheque_dishonoured: 'Returned cheque'
};
function bkbEventWord(bankEvent) {
  if (!bankEvent) return '';
  const wordKey = bankEvent.type === 'contra' ? 'contra:' + bankEvent.from + '>' + bankEvent.to : bankEvent.type === 'expense' || bankEvent.type === 'other_income' ? bankEvent.type + ':' + bankEvent.class : bankEvent.type;
  return tx(bkbWords[wordKey] || 'Another entry');
}
/* FIN-27 · THREE GROUPS, one count each: every engine state answers one question — is the pair in both, only in the bank, or only in your books?
   (the states stay on each row's chip; the head and the filter speak the three) */
const BKB_GROUPS = [
  { key: 'books', label: 'Not in your books', states: ['bank-only', 'check', 'suggested', 'told', 'asked'] },
  { key: 'matched', label: 'In your books', states: ['settled', 'matched', 'accepted'] },
  { key: 'bank', label: 'Not on the statement', states: ['missing', 'told-only'] }
];
/** the group a row's state belongs to; a state nobody listed lands in "Missing in your books", where a person looks at it */
const bkbGroupOf = (status) => (BKB_GROUPS.filter((item) => item.states.indexOf(status) >= 0)[0] || BKB_GROUPS[0]).key;
/* ── ON THIS DEVICE: the marks (accept · note · file) of a bank account, and the rules learned — keyed by the book worked in, never uploaded ── */
const bkbShop = () => {
  try {
    return (typeof CBBooksActing !== 'undefined' && CBBooksActing.isFirm() && 'for-' + CBBooksActing.current().store.id) || (typeof SESSION !== 'undefined' && SESSION && SESSION.entityId) || 'shop'; /* a firm seat's session id is the adviser's own for every client: the book worked in is the acting store (the one helper, books-acting.js) */
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('bank: the shop id was not readable', failure);
    return 'shop';
  }
};
const bkbKey = (what) => 'cb_bankrec:' + bkbShop() + ':' + what;
function bkbLoad(what, dflt) {
  return typeof cbStoreRead === 'function' ? cbStoreRead(bkbKey(what), dflt, { json: true, where: 'bank-rec' }) : dflt;
}
function bkbSave(what, v) {
  try {
    localStorage.setItem(bkbKey(what), JSON.stringify(v));
  } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('bank: storage blocked or full, the page works without it', failure); }
}
const bkbRec = () => (BANK_PAGE.rec = BANK_PAGE.rec || bkbLoad('marks:' + BANK_PAGE.acct, {}));
/** the one sentence for a bank ledger that could not be read */
const bkbLedgerUnread = () => tx('Could not read the bank ledger');
const bkbRules = () => (BANK_PAGE.rules = (BANK_PAGE.rules || bkbLoad('rules', [])).filter((one) => !(typeof bsuParkRule === 'function' && bsuParkRule(one, (BANK_PAGE.accts || []).filter((acct) => acct.role === 'suspense').map((acct) => acct.code))))); /* FW6-09 e: the ONE read of the rules drops a PARK rule, taught now, kept on the device or read from the book */
const bkbBy = () => {
  try {
    return (typeof SESSION !== 'undefined' && SESSION && SESSION.name) || null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('bank: the signed-in name was not readable', failure);
    return null;
  }
};
/** the shop's own country, upper-cased; '' when none is stated. The bank rules are the country pack's, so every engine call names it (CTRY-94: the engine never guesses one) */
function bkbCountry() {
  return String((typeof SESSION !== 'undefined' && SESSION && SESSION.country) || '').toUpperCase();
}
/** the engine's one sentence for a shop with no country (CBRegulation.status(null).why); '' when the shop has one. The bank rules are the pack's, so with none the page says this and never calls the engine (CTRY-94) */
function bkbNoCountryWords() {
  if (bkbCountry()) return '';
  const said = typeof CBRegulation !== 'undefined' && CBRegulation.status ? CBRegulation.status(null) : null;
  return (said && said.why) || tx('Set the shop country first (Country setup).');
}
/**
 * B5-07: every action on a statement (a mark, an entry, a payment, the sign-off) belongs to the account the statement was read for. True when the dropdown still names it; otherwise says so and refuses,
 * so nothing the person does on account A's lines can land on account B.
 */
function bkbBound() {
  if (BANK_PAGE.parsed && BANK_PAGE.stmtAcct && BANK_PAGE.stmtAcct === BANK_PAGE.acct) return true;
  toast(tx('This statement was read for another bank account. Load the file again for this account.'));
  return false;
}
/** the dropdown moved to another account: the statement, its marks and its reconciliation belong to the old one, so they are cleared and the file is asked for again (B5-07) */
function bankAcctPick(code, loading) {
  const moved = BANK_PAGE.stmtAcct && BANK_PAGE.stmtAcct !== code;
  BANK_PAGE.acct = code;
  if (!moved) return;
  Object.assign(BANK_PAGE, { text: null, stmtAcct: '', stmtCur: '', file: null, parsed: null, ledger: null, ledgerRaw: null, gapLines: null, gapKey: '', m: null, brs: null, rec: null, rows: [], bal: '' });
  const file = bkbEl('bk_file'),
    res = bkbEl('bk_res'),
    out = bkbEl('bk_out');
  if (file) file.value = '';
  if (res) res.innerHTML = '';
  bankLayout(false, false);
  if (loading) return; /* the Statements box is about to read a kept file for this account: the device copy is not loaded over it */
  if (bankRestore()) return;
  if (out) out.innerHTML = '<div class="pe-note" data-testid="bank-acct-changed">' + bkbE(tx('You changed the bank account, so the statement on screen was cleared. Load the statement file for this account.')) + '</div>';
}
/** one step action: the engine's step, the device copy, then the shared record */
/** an acting adviser works the bank page for the client; the owner's own login too. Only the owner's grant decides whether the adviser may POST (the server stays the authority) */
const bkbActing = () => typeof CBBooksActing !== 'undefined' && CBBooksActing.isAdviser();
const bkbMayAct = () => (peOwner() || bkbActing() || (typeof bkIsBookkeeper === 'function' && bkIsBookkeeper())) && !globalThis.bkbSeatNo?.('write'); /* W26: owner, adviser, the shop's Bookkeeper. FIN-245: never a seat whose write the server refuses */
/** W15-71: the auditor's seat reads the bank (home, kept files, a month's lines, who matched, the sign-off) and writes nothing: no Add, Post, Match, Note, Sign off or Reopen is drawn, and the rail (party and bank details) is not asked */
const bkbReadOnly = () => typeof bkReadOnlySeat === 'function' && bkReadOnlySeat();
/** the sentence for an adviser whose grant does not post straight into these books ('' when the person may act) */
function bkbActRefusal() {
  return bkbActing() && !CBBooksActing.posts() ? CBBankWords.say('adviserCannotPost') : '';
}
/** BB-P1-2: the sentence for the Add press only: an adviser whose grant neither posts nor proposes ('' when the press may open the sheet). Under owner_approves the press OPENS: the lines are sent to the owner to approve, and the server decides */
function bkbAddRefusal() {
  return bkbActing() && !CBBooksActing.posts() && !CBBooksActing.proposes() ? bkbActRefusal() : '';
}
/** one gated action on the bank page: refused with the sentence when the account is not bound or the act is blocked, else carried out */
function bkbStep(action) {
  if (!bkbBound()) return false;
  if (bkbActRefusal()) {
    toast(bkbActRefusal());
    return false;
  }
  const next = CBBankRecon.step(bkbRec(), Object.assign({ at: new Date().toISOString(), by: bkbBy() }, action));
  if (next.why) {
    toast(tx(next.why));
    return false;
  }
  BANK_PAGE.rec = next;
  bkbSave('marks:' + BANK_PAGE.acct, next);
  bankStoreAppend(action); /* the shared record (cap-bank-store.js); the device copy above stays as the offline cache */
  return true;
}
/** a confirmed explanation → a suggestion rule (the newest wins for the same words) */
function bkbLearn(line, x) {
  if (bkbNoCountryWords()) return;
  const r = CBBankRecon.learn(line, x, { at: new Date().toISOString(), by: bkbBy(), country: bkbCountry() });
  if (r.ok) bkbKeepRule(r.rule);
}
/** keep one rule on this device (the newest wins for the same id): the one writer, whether the engine's learn() or the sheet's answer (resolve().taught) made it */
const bkbNoTeach = () => typeof BKSH !== 'undefined' && !!BKSH.noTeach; /* a post made without "Make it a rule" */
const bkbStamped = (rule) => Object.assign({}, rule, { source: Object.assign({}, rule.source, { at: (rule.source && rule.source.at) || new Date().toISOString(), by: (rule.source && rule.source.by) || bkbBy() }) });
function bkbKeepRule(rule) {
  if (!rule || !rule.id || bkbNoCountryWords() || bkbNoTeach()) return; /* noTeach: a post made without "Make it a rule" */
  const stamped = bkbStamped(rule);
  BANK_PAGE.rules = bkbRules().filter((y) => y.id !== stamped.id).concat([stamped]);
  bkbSave('rules', BANK_PAGE.rules); if (typeof bkrTeach === 'function') bkrTeach(stamped); /* the book keeps it too, so the next statement on any device proposes from it (cap-bank-rules.js) */
}
const bkbIsBank = (a, groupCode, role) => !a.is_group && (a.role === (role || 'bank') || (groupCode != null && a.parent_code === groupCode));
function bkbBanks(accts, role) { /* the bank ledgers; 'cash': the cash ones, by the same rule */
  const main = accts.filter((item) => item.role === (role || 'bank'))[0],
    g = main ? main.parent_code : null;
  return accts.filter((item) => bkbIsBank(item, g, role) && item.active !== false);
}
const bkbRoleOf = (a) => (a && /^(cash|bank|upi|card)$/.test(a.role || '') ? a.role : null); /* the role of a ledger when it is a cash, bank, upi or card one, else null */
function bkbPaymentEnd(list, a) { /* where a payment line of the statement settles: { mode, account } (account only for a bank ledger the owner added, role null), null for a ledger that is no active cash or bank ledger */
  const mode = bkbRoleOf(a), main = list.filter((x) => x.role === 'bank')[0];
  return !a || a.active === false || !(mode || bkbIsBank(a, main ? main.parent_code : null)) ? null : mode ? { mode } : { mode: 'bank', account: String(a.code) };
}
/** the payment mode of the ledger a statement belongs to (its own role: 1520 Card settlements is 'card'); null when the ledger has no mode, so nothing is posted to another account by guess. as 'payment' (BANK-SECOND-ACCOUNT-1) it is the ONE reader of where a payment line settles = bkbPaymentEnd */
function bkbModeOf(accts, code, as) {
  const list = accts || [], a = list.filter((x) => String(x.code) === String(code))[0];
  return as === 'payment' ? bkbPaymentEnd(list, a) : bkbRoleOf(a);
}
/* ── the file: read and hashed on this device ── */
async function bkbHash(text) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((item) => item.toString(16).padStart(2, '0'))
      .join('');
  } catch (_) {
    let hash = 5381;
    for (let index = 0; index < text.length; index++) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
    return ('00000000' + (hash >>> 0).toString(16)).slice(-8).repeat(8);
  }
}
/** the banks the shop's COUNTRY pack knows (pack.bank.presets), never another country's list (I6: an Australian shop was offered the Indian banks); none when no country is stated */
function bkbPresets() {
  const pack = typeof CBRegulation !== 'undefined' && bkbCountry() ? CBRegulation.resolve({ country: bkbCountry() }) : null;
  return (pack && pack.bank && pack.bank.presets) || {};
}
/** the two fields that load a statement: which bank (the country pack's presets) and the file; none for a seat that only reads */
function bankLoadFields(known) {
  if (bkbReadOnly()) return '';
  const presets = Object.keys(known);
  return (
    peField('bk_preset', 'Which bank', peSel('bk_preset', [['', 'Find out from the file']].concat(presets.map((item) => [item, known[item].bank])), BANK_PAGE.preset, ' onchange="BANK_PAGE.preset=this.value"')) +
    peField(
      'bk_file',
      CBBankWords.say('fileLabel'),
      '<input data-cbsid="BKS014-I01" class="inp" type="file" id="bk_file" data-testid="bank-file" accept=".csv,.json,.txt,.ofx,.qfx,.qif,text/csv,application/json" onchange="bankPick(this)">'
    )
  );
}
/** what stands alone on the Bank page, else '': no bank ledger · a firm seat whose grant shares no costs (nothing there may be shown, so no account to choose and nothing asked for) */
function bankAloneHtml(banks) {
  if (!banks.length) return '<div class="pe-note" data-testid="bank-none">' + bkbE(bkbNoBankWords()) + '</div>';
  if (typeof CBBooksActing !== 'undefined' && CBBooksActing.costsHidden()) return '<div class="pe-note" data-testid="bank-stmts">' + bkbE(bksCostBlindSay()) + '</div>';
  return '';
}
/** the Bank page: the bank ledgers are read, then the form (account, which bank, statement file) and the Statements box are drawn; a sentence when there is no bank ledger */
async function bankView(body) {
  let accts = []; bkstFrameStart(body); /* bank-redesign-1217 step 1: the frame (title-row button, skeleton cards and chart) is up before the accounts are read */
  try {
    const reply = await api('booksAccounts');
    accts = (reply && reply.accounts) || [];
  } catch (failure) {
    bkstFrameEnd(body, '<div class="pe-bad">' + bkErr(failure) + '</div>');
    return;
  }
  BANK_PAGE.accts = accts;
  const banks = bkbBanks(accts), alone = bankAloneHtml(banks);
  if (alone) {
    bkstFrameEnd(body, alone);
    return;
  }
  if (!banks.some((item) => item.code === BANK_PAGE.acct)) BANK_PAGE.acct = banks[0].code;
  const known = bkbPresets();
  body.innerHTML =
    '<div class="pe-bank bk-wait"><div class="pe-card" data-testid="bank-form"><div class="bk-line" id="bk_line" data-testid="bank-line"></div><div class="pe-form">' +
    peField(
      'bk_acct',
      'Bank account',
      peSel(
        'bk_acct',
        banks.map((item) => [item.code, item.name]),
        BANK_PAGE.acct,
        ' onchange="bankAcctPick(this.value)"'
      )
    ) +
    bankLoadFields(known) +
    '</div>' + (bkbReadOnly() ? '' : '<div class="pe-note" data-testid="bank-private">🔒 ' + bkbE(tx('The file is read on this device and is never uploaded. This device keeps the latest one.')) + '</div>') +
    '<div id="bk_out" class="pe-slot"></div></div>' +
    '<div class="pe-card bks" id="bk_stmts" data-testid="bank-stmts"></div>' /* the Statements box (cap-bank-statements.js) */ +
    '<div id="bk_res" data-testid="bank-res"></div></div>';
  BANK_PAGE.view = 'home'; /* W15-84: the menu's Bank ALWAYS lands on the home; the device's last statement never decides it (it is read again from a month's press) */
  bankLayout(false, false);
  if (typeof bankHomeClass === 'function') bankHomeClass();
  if (typeof bankStmtMount === 'function') bankStmtMount(banks);
}
/** the latest statement of the bank account on screen, kept on this device: picked again when the account is changed on the plain picker (never the landing page). Null-safe when nothing is kept. */
function bankRestore() {
  const kept = bkbLoad('stmt:' + BANK_PAGE.acct, null);
  if (!kept || !kept.text) return false;
  bankTake(kept.text, kept.name || '', true).catch((failure) => bkQuiet('bank-restore', failure));
  return true;
}
/** a statement file chosen: read as text, then handed to bankTake with its name */
async function bankPick(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  BANK_PAGE.pickedFile = file; /* W-07: the Statements box's Add statement keeps THIS file when its own field is empty: one pick, one file */
  bkbEl('bk_out').innerHTML = '';
  let text;
  try {
    text = await file.text();
  } catch (failure) {
    bkQuiet('bank-pick-read', failure); /* the person sees the unreadable-file words; the cause is logged */
    return peBad('bk_out', CBBankWords.say('unreadable'));
  }
  return bankTake(text, file.name, false);
}
/** R8 (AU R5 #1a): a KEPT statement's own period is its as-at on BOTH sides (statement and books), never its first and last line: the Nov cell opened a file whose lines end 25 Oct and set the books at 25 Oct while the sign-off read 28 Nov. Never narrows the lines' own span. */
function bkbKeptSpan() {
  if (!(BANK_PAGE.kept && BANK_PAGE.keptPeriod)) return;
  BANK_PAGE.from = bkbWiden(BANK_PAGE.from, BANK_PAGE.keptPeriod.from, true);
  BANK_PAGE.to = bkbWiden(BANK_PAGE.to, BANK_PAGE.keptPeriod.to, false);
}
function bkbWiden(have, kept, low) {
  const day = String(kept || '').slice(0, 10);
  if (!day || !have) return have || day;
  return (low ? day < have : day > have) ? day : have;
}
/** what the page keeps of a statement just read: the text (memory only, for the Add sheet, never sent), the file and its parse (W-06: the file as read, read through the saved opening later), the account it belongs to (B5-07), its currency (FW-37 a KEPT statement is never asked again; FIN-111 the file's own, else the one confirmed on this device, else asked) and the span of its dates */
function bankKeepRead(text, name, hash, parsed) {
  Object.assign(BANK_PAGE, { hubHeld: !!BANK_PAGE.hubQuiet, text, postedLocal: {}, openingOk: false, file: { name, hash: hash.slice(0, 16) }, parsedRaw: parsed, parsed, stmtAcct: BANK_PAGE.acct, fileId: BANK_PAGE.kept ? BANK_PAGE.keptId || null : null }); /* fileId: the kept file this text was read from (its posts carry it, api b942); a file from the device has none */ /* a new statement asks the opening-balance question afresh */
  if (typeof BKSH !== 'undefined') BKSH.ctl = null; /* a statement read again starts the sheet's answers afresh */
  BANK_PAGE.curKey = 'cur:' + BANK_PAGE.acct + ':' + BANK_PAGE.file.hash; if (typeof bankRightRestore === 'function') bankRightRestore(); /* the right-account answer kept on this device for this file */
  BANK_PAGE.stmtCur = bkbStatementCurrency(parsed.currency, bkbLoad(BANK_PAGE.curKey, '') || (BANK_PAGE.kept ? bkbAcctCur() : ''));
  const dates = parsed.lines.map((item) => item.date).sort();
  Object.assign(BANK_PAGE, { bal: '', from: parsed.from || dates[0], to: parsed.to || dates[dates.length - 1] }); bkbKeptSpan();
}
/** a statement's text on screen: read, remembered on this device (never uploaded), then the currency and the books. `remembered` = it came back from this device, not from the file picker */
async function bankTake(text, name, remembered) {
  const hash = await bkbHash(text);
  if (bkbNoCountryWords()) return peBad('bk_out', bkbNoCountryWords());
  const parsed = CBBankPreviewCheck.parse(CBBankRecon, text, { format: 'auto', preset: (typeof bankLayoutPreset === 'function' ? bankLayoutPreset() : BANK_PAGE.preset) || undefined, mapping: typeof bankLayoutMapping === 'function' ? bankLayoutMapping() : BANK_PAGE.mapping, country: bkbCountry() }); /* BANK_PAGE.mapping: the column map's answer, for this one read (cap-bank-map.js) */
  if (!parsed || !parsed.ok) return bankRefused(parsed, text, name, remembered);
  if (!remembered) bkbSave('stmt:' + BANK_PAGE.acct, { name, text }); /* the page opens on the latest statement of this account next time; only this device keeps it */
  bankKeepRead(text, name, hash, parsed); if (typeof bankOverlapApply === 'function') await bankOverlapApply(parsed, name); /* bank flow v2: a file whose lines are in an earlier statement lists only its new lines */
  if (!parsed.lines.length) return peBad('bk_out', tx('There are no transactions in that file.'));
  await bankCurrencyRun();
}
/** the digits of an account number or name, so a file's "062-000 1234" and a ledger's "Bank 062000 1234" meet */
const bkbDigits = (text) => String(text || '').replace(/\D/g, '');
/** B5-07: the account number the FILE prints against the ledger picked: when they differ (or the ledger names none) the person is told, never silently trusted */
const bkbSameNumber = (ours, said) => !!ours && (ours.includes(said) || said.includes(ours)); /* one account's number holds the other */
function bankFileAccountNote() {
  const said = bkbDigits(BANK_PAGE.parsed && BANK_PAGE.parsed.account),
    ledger = (BANK_PAGE.accts || []).filter((item) => String(item.code) === String(BANK_PAGE.acct))[0] || {},
    ours = bkbDigits(ledger.name), out = bkbEl('bk_out');
  if (!said || !out || bkbSameNumber(ours, said)) return;
  if (typeof bhdHeld === 'function' && bhdHeld(BANK_PAGE.acct) === said.slice(-4)) return; /* the account's own last four: nothing to check */
  out.innerHTML = '<div class="pe-warn" data-testid="bank-file-account">' + bkbE(txf('The file is for account {a}. Check it is the one you picked: {b}.', { a: '•• ' + said.slice(-4), b: ledger.name || BANK_PAGE.acct })) + '</div>';
}
/** RW2-01: the books' side of a statement is every ledger line dated in the statement's PERIOD, not only between its first and last line (Xero/MYOB list the period's book lines against the statement; a rent paid on the 3rd is "not on the statement", never absent).
 *  The period is the kept file's own (period_from..period_to) when the page knows it, else the whole calendar month(s) of the first and last line; it never narrows the lines' own span. Pure: days in ('YYYY-MM-DD'), { from, to } out. */
function bkbLedgerWindow(from, to, kept) {
  const first = String(from || '').slice(0, 10), last = String(to || '').slice(0, 10);
  const monthStart = (day) => day.slice(0, 7) + '-01';
  const monthEnd = (day) => day.slice(0, 7) + '-' + String(new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0)).getUTCDate()).padStart(2, '0');
  const edge = (keptDay, ownDay, monthEdge) => (keptDay ? String(keptDay).slice(0, 10) : ownDay && monthEdge(ownDay)), /* the kept file's own day, else the calendar-month edge of the statement's own */
    widen = (ownDay, periodDay, lies) => (ownDay && periodDay && lies(periodDay, ownDay) ? periodDay : ownDay); /* the period's edge when it lies further out, else the statement's own day */
  return { from: widen(first, edge(kept && kept.from, first, monthStart), (day, own) => day < own), to: widen(last, edge(kept && kept.to, last, monthEnd), (day, own) => day > own) };
}
/** R7-01/02: the books' figures AS AT the statement's own days, read from the ledger's OWN running balance in the one reply (nothing is added here): { ok, opening_minor (the day before the statement starts), closing_minor (its last day) } or { ok:false, why }.
 *  Valid only for an unpaged, oldest-first reply whose lines all carry running_minor: anything else is refused in words, never guessed or read as the window's own figure. Cut on the line's DATE only. */
function bkbAsAt(reply, from, to) {
  const lines = (reply && reply.lines) || [];
  if (!reply || typeof reply.opening_minor !== 'number' || reply.next || lines.some((item) => typeof item.running_minor !== 'number')) return { ok: false, why: tx('The books figure for the statement dates could not be read. Open the Bank page again.') };
  const day = (item) => String(item.date).slice(0, 10),
    at = (list) => (list.length ? list[list.length - 1].running_minor : reply.opening_minor);
  return { ok: true, opening_minor: at(lines.filter((item) => day(item) < from)), closing_minor: at(lines.filter((item) => day(item) <= to)) };
}
/** the shop's own bank lines for the statement's period → the engine's ledger lines */
async function bankLedger() {
  const window = bkbLedgerWindow(BANK_PAGE.from, BANK_PAGE.to, BANK_PAGE.keptPeriod || (BANK_PAGE.fileId ? BANK_PAGE.keptSpan : null)); /* FW3-02 d: after the first read keptPeriod is let go; while the page shows a KEPT file (fileId) its own period stays the books window, so a re-read after Add reads the same days as a reopen */
  const ledger = (async () => ((BANK_PAGE.ledgerRaw = await bankSoLedger(BANK_PAGE.acct, window, String(BANK_PAGE.from || '').slice(0, 10), String(BANK_PAGE.to || '').slice(0, 10))), (BANK_PAGE.ledgerWindow = window), BANK_PAGE.ledgerRaw))(); /* cap-bank-brs.js: the window's lines and the open items the last sign-off listed */
  const reads = [ledger, bankNearRead(window, ledger), typeof bktMovesRead === 'function' ? bktMovesRead(api, window) : null, CBBankWaiting.load()]; /* each needs only the window, so they go side by side. ACC-447b: the lines the server holds for the owner (never kept on the device) */
  const [reply, near] = await Promise.all(reads);
  BANK_PAGE.near = near; /* FIN-195: asked about, never matched or added up unless the person says Yes */
  return bankLedgerLines(reply);
}
/** BR1: what the other parties already told us for the statement's dates — their advices and my questions. A failure is said, never a blank: the lines still match the books */
async function bankRail() {
  if (bkbReadOnly()) return { chits: [], parties: [], books: { parties: [], open_items: [] }, may: {}, me: null, currency: null }; /* the auditor never asks the rail: no failure notice either */
  try {
    const r = (await api('booksBankRail', { query: { from: BANK_PAGE.from, to: BANK_PAGE.to } })) || {};
    return { chits: r.rail_chits || [], parties: r.parties || [], books: r.books || { parties: [], open_items: [] }, may: r.may || {}, me: r.me || null, currency: r.currency || null };
  } catch (failure) {
    bkQuiet('bank-rail', failure);
    return { chits: [], parties: [], may: {}, failed: true, said: cbRefusalSaid(failure, tx('Could not read what parties told you. Lines are matched to your books only.')) }; /* said on the page (rail.said, with the api's code), logged here; the lines still match the books */
  }
}
/** the loans the shop owes and the BAS nets a lodged year carried, read once with the rail; a failure is a quiet empty list (the line then asks as before, nothing is guessed) */
async function bankLoansAndLodged() {
  if (bkbReadOnly()) return { loans: [], lodged: [] };
  const [loans, lodged] = await Promise.all([api('booksLoans').catch((failure) => bkQuiet('bank-loans', failure) || toast(cbRefusalSaid(failure, bkWhy(failure)))), api('booksGstLodged').catch((failure) => bkQuiet('bank-lodged', failure) || toast(cbRefusalSaid(failure, bkWhy(failure))))]);
  return { loans: (loans && loans.loans) || [], lodged: ((lodged && lodged.periods) || []).map((one) => ({ period: one.period, net_minor: one.net_minor })) };
}
/** the Read button: the loans and the GST lodged read for the rail, the statement matched to the ledger, the result painted */
async function bankRun() {
  BANK_PAGE.primed = null;
  if (!bkbBound()) return;
  const res = bkbEl('bk_res');
  if (res && !BANK_PAGE.hubQuiet) res.innerHTML = '<div class="loadwrap"><span class="spin"></span> ' + bkbE(tx('Reading…')) + '</div>';
  let rail, reads;
  try {
    [BANK_PAGE.ledger, rail, reads] = await Promise.all([bankLedger(), bankRail(), bankLoansAndLodged()]);
  } catch (failure) {
    if (res) res.innerHTML = '';
    return peBad('bk_out', failure, bkbLedgerUnread());
  }
  BANK_PAGE.rail = rail;
  BANK_PAGE.loans = reads.loans;
  BANK_PAGE.lodged = reads.lodged;
  const marks = bankStoreLoad(BANK_PAGE); /* the kept marks and the book's own rules are asked together: neither reads the other; bankStoreLoad never rejects */
  BANK_PAGE.rules = (await bkrLoad()) || null; BANK_PAGE.rec = await marks; /* rules null = the device's (cap-bank-rules.js) */
  bankExplain();
  bankBrs();
  bankPaint();
  /* ONE split per line: the rows read the controller the Add sheet runs (cap-bank-sheet.js), so the page, the sheet and the demo say the same of one file */
  if (typeof bkshPrime === 'function') BANK_PAGE.primed = bkshPrime().then(() => bankPaint()).catch((failure) => bkQuiet('bank-prime', failure));
  /* rules a person switched on post their lines, once the sheet's answers stand */
  if (typeof bkrpRun === 'function') BANK_PAGE.rulesRun = Promise.resolve(BANK_PAGE.primed).then(bkrpRun).catch((failure) => bkQuiet('bank-rules-post', failure));
}
/** every customer and supplier of the books (not only those on the rail) and every open invoice or bill, as the books sent them (GET /bank/rail books): the engine matches a line to them, the page matches nothing */
const bkbBookParties = () => ((BANK_PAGE.rail && BANK_PAGE.rail.books && BANK_PAGE.rail.books.parties) || []).slice();
const bkbOpenItems = () => ((BANK_PAGE.rail && BANK_PAGE.rail.books && BANK_PAGE.rail.books.open_items) || []).slice();
/** my own advice names its entry: the ledger line of that entry is the third leg (an id join, not a sum) → writes payment_id on those ledger lines */
function bkbJoinOwnAdvice(chits) {
  const own = {};
  chits.forEach((item) => {
    const advice = (item.business_json || {}).payment_advice;
    if (item.direction === 'sent' && advice && advice.adviser_entry_no && advice.adviser_payment_id) own[advice.adviser_entry_no] = advice.adviser_payment_id;
  });
  BANK_PAGE.ledger.forEach((item) => {
    if (own[item.entry_no]) item.payment_id = own[item.entry_no];
  });
}
/** the bank questions I asked (message chits to a party): { key, chit_id, party, at } each */
function bkbAsksOf(chits) {
  return chits
    .filter((item) => item.direction === 'sent' && (item.business_json || {}).kind === 'bank_query' && item.business_json.bank_query)
    .map((item) => ({ key: item.business_json.bank_query.key, chit_id: item.chit_id, party: item.party, at: item.created_at }));
}
/** a list of records as { id → record } */
function bkbById(list, idOf) {
  const map = {};
  list.forEach((item) => {
    map[idOf(item)] = item;
  });
  return map;
}
/** a statement line's own facts as a row of the page's list: its date, words, reference, side and amount */
function bkbLineFacts(line) {
  return {
    date: line.date,
    narration: line.narration,
    ref: line.ref || line.cheque_no || '',
    in: (+line.credit_minor || 0) > 0,
    amount_minor: +line.credit_minor || 0 || +line.debit_minor || 0
  };
}
/** the state the engine gave a line and what the page calls it: a settled or matched line the person accepted is 'accepted' */
function bkbStatusOf(found, marks) {
  const was = found.state === 'unexplained' ? 'bank-only' : found.state;
  return { was, status: marks[found.key] && (was === 'settled' || was === 'matched') ? 'accepted' : was };
}
/** one statement line, its state and what the engine found for it, as a row of the page's list */
function bkbStatementRow(found, parsed, marks, byChit, byLedger) {
  const line = parsed.lines[found.i],
    state = bkbStatusOf(found, marks);
  return Object.assign(bkbLineFacts(line), {
    id: 's' + found.i,
    i: found.i,
    key: found.key,
    stmt: line,
    status: state.status,
    was: state.was,
    how: found.how,
    x: found,
    chits: found.chits.map((id) => byChit[id]).filter(Boolean),
    party: found.party || (found.asked && found.asked.party) || null,
    books: (found.state === 'check' ? found.candidates || [] : found.ledger).map((id) => byLedger[id]).filter(Boolean),
    sugg: found.suggestion,
    asked: found.asked,
    accepted: state.status === 'accepted' ? marks[found.key] : null /* W15-71: who matched it and when, the shared record's own mark */
  });
}
/** a ledger line the statement does not have */
function bkbMissingRow(item) {
  return {
    id: 'l' + item.id,
    status: 'missing',
    date: item.date,
    narration: item.narration,
    ref: item.entry_no,
    in: (+item.dr_minor || 0) > 0,
    amount_minor: +item.dr_minor || 0 || +item.cr_minor || 0,
    books: [item]
  };
}
/** a payment the other side's chit told me about that is on neither the statement nor my books */
function bkbToldOnlyRow(item) {
  return {
    id: 'r' + item.chit_id,
    status: 'told-only',
    date: item.date,
    narration: item.words || '',
    ref: item.ref || '',
    in: item.side === 'in',
    amount_minor: item.amount_minor,
    chits: [item],
    party: item.party,
    books: []
  };
}
/** the engine puts every line against the party's chit and the books; the page only names the states (no money is computed here) → BANK_PAGE.rows, BANK_PAGE.counts and the Home count */
function bankExplain() {
  const parsed = BANK_PAGE.parsed,
    chits = (BANK_PAGE.rail.chits || []).map((item) => Object.assign({}, item, { party: item.party && item.party.id ? item.party : null }));
  bkbJoinOwnAdvice(chits);
  const pays = CBBankRecon.railPayments(chits),
    byChit = bkbById(pays, (item) => item.chit_id),
    asks = bkbAsksOf(chits);
  const pairing = typeof bkshPairing === 'function' ? bkshPairing(parsed.lines) : {};
  const kept = bankAnsweredPage(parsed.lines, pairing); /* FIN-195: the kept "Same payment" answers */
  const explained = CBBankRecon.explain(parsed.lines, kept.ledger, pays, { window_days: 3, asks, bank_account: bkwAccount(), line_refs: kept.line_refs, posted: kept.posted, parties: bkbBookParties(), open_items: bkbOpenItems(), learned: bkbRules(), bank: BANK_PAGE.preset || undefined, country: bkbCountry() });
  BANK_PAGE.m = bankAnsweredLists(explained, parsed.lines, kept.ledger, kept.answered, BANK_PAGE.to);
  const byLedger = bkbById(kept.ledger, (item) => item.id),
    marks = bkbRec().accepted || {};
  const rows = explained.rows.map((found) => bkbStatementRow(found, parsed, marks, byChit, byLedger));
  BANK_PAGE.m.unmatched_ledger.forEach((item) => rows.push(bkbMissingRow(item)));
  (explained.rail_only || []).forEach((item) => rows.push(bkbToldOnlyRow(item)));
  rows.forEach((item) => { item.waiting = item.i !== undefined && CBBankWaiting.holdsRef((pairing.line_refs || [])[item.i]); }); /* ACC-447b: sent to the owner, nothing posted yet */
  BANK_PAGE.rows = rows;
  if (typeof bnoAgain === 'function') queueMicrotask(bnoAgain); /* the one-screen page (bank-one.js) follows the lines */
  BANK_PAGE.counts = explained.counts;
}
/** the name of the ledger the statement is for, as the chart names it */
const bkbAcctName = () => ((BANK_PAGE.accts || []).filter((item) => String(item.code) === String(BANK_PAGE.stmtAcct || BANK_PAGE.acct))[0] || {}).name || '';
/** the books' and the bank's open lines up to the statement's last day; the other statements' lines are counted where they stand (cap-bank-others-open.js), or left out when `alone` */
function bankBrsSides(alone) {
  const upTo = String(BANK_PAGE.to || '').slice(0, 10), ledger = BANK_PAGE.m.unmatched_ledger || [], early = typeof bankBeforeStart === 'function' ? bankBeforeStart().at : {}, stmt = (BANK_PAGE.m.unmatched_stmt || []).filter((item) => !early[item.i]); /* a line before the books start is the opening's, never one the books still lack */
  if (typeof bankOthers !== 'function') return { unmatched_ledger: ledger.filter((item) => String(item.date).slice(0, 10) <= upTo), unmatched_stmt: stmt };
  return bankOthersSides(ledger, stmt, Object.assign({}, bankOthers(), alone ? { complete: false } : null), upTo);
}
/** the Bank Reconciliation Statement: the books' balance is the API's ledger closing figure; the bank's is the statement's (or typed); the engine states the difference */
function bankBrs() {
  const bank = bkbBankClosing(BANK_PAGE.parsed);
  BANK_PAGE.bankKnown = bank != null;
  if (bank == null) {
    BANK_PAGE.brs = null;
    return;
  }
  const asat = (BANK_PAGE.ledgerRaw || {}).asat;
  if (!asat || !asat.ok) {
    BANK_PAGE.brs = null;
    BANK_PAGE.asatWhy = asat ? asat.why : '';
    return;
  }
  BANK_PAGE.asatWhy = '';
  const said = (sides) => CBBankRecon.brs({
    asOf: BANK_PAGE.to,
    bookBalance_minor: asat.closing_minor,
    bankBalance_minor: bank,
    country: bkbCountry(),
    unmatched_ledger: sides.unmatched_ledger /* R7-01: nothing dated after the statement's last day is a reconciling item at that day */,
    unmatched_stmt: sides.unmatched_stmt
  });
  BANK_PAGE.brs = said(bankBrsSides()); BANK_PAGE.brsAlone = said(bankBrsSides(true)); /* without the other statements' lines: the figure that is on them */
}
/** the bank closing balance for the statement: the file own, else its last line, else the one typed, else the signed-off month record; null when none is known */
function bkbBankClosing(parsed) {
  const last = parsed.lines[parsed.lines.length - 1] || {};
  let bank = parsed.closing_minor != null ? parsed.closing_minor : last.balance_minor != null ? last.balance_minor : null;
  if (bank == null && BANK_PAGE.bal !== '') {
    const typedMinor = bkToMinor(BANK_PAGE.bal);
    if (!isNaN(typedMinor)) bank = typedMinor;
  }
  if (bank == null && typeof bankStoreSignedClosing === 'function') bank = bankStoreSignedClosing();
  return bank;
}
/** the page is "loaded" once a statement is on screen: the load form folds to one line and the lines fill the screen (body.bk-on, accounts.html); the Statement view scrolls as a page */
function bankLayout(loaded, fill) {
  const pane = document.querySelector('.pe-bank');
  if (pane) { pane.classList.toggle('bk-loaded', !!loaded); if (loaded) pane.classList.remove('bk-wait'); }
  if (pane && !loaded) pane.classList.remove('bk-open');
  document.body.classList.toggle('bk-on', !!(loaded && fill));
}
/** the one QUIET line the load form folds to: the file, and the way back to the form. The account, the period and the count are the band's (bank-band.js), said large once (W15-18) */
function bankLineHtml() {
  return ''; /* the way back to the form is the band's "Load another statement" (bankFinish): nothing is drawn here any more */
}
/** the load form opens again over the lines (a different file or account); the list is re-fitted to the room left */
function bankChange(btn) {
  const pane = document.querySelector('.pe-bank');
  if (!pane) return;
  const open = pane.classList.toggle('bk-open');
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = tx(open ? 'Hide the form' : 'Load another statement');
  window.dispatchEvent(new Event('resize'));
  /* the box is not ready: the plain picker is the only door */
  const file = bkbEl('bk_file');
  if (open && file) file.focus(); /* the form opens ABOVE the band that holds this button: the keyboard goes to its file box */
}
/** the one sentence for a file that does not state its closing balance (the band and the Statement tab say it the same way) */
const bkbNoClosingWords = () => tx("The file does not say the bank's closing balance. Type it from the statement.");
/** the group a row counts in: the engine's, except a line the books hold by its own client_ref (posted in a later month because its own was locked, W15-85): the controller says it is in the books */
const bkbBeforeBooks = (item, group) => group === 'books' && (item.status === 'bank-only' || item.status === 'suggested') && typeof bankBeforeStart === 'function' && !!bankBeforeStart().at[item.i]; /* a line still to answer that falls before the books start (the opening balance holds it) */
const bkbRowGroup = (item) => {
  const group = bkbGroupOf(item.status),
    one = group !== 'matched' && typeof bkshItemOf === 'function' ? bkshItemOf(item) : null;
  if (one && one.state === 'in_books') return 'matched';
  if (item.waiting && group === 'books') return 'waiting'; /* ACC-447b: held for the owner: not "to answer" */
  return bkbBeforeBooks(item, group) ? 'opening' : group; /* ACC-510: a line before the books start is in the opening balance, never "to go" */
};
const bkbCount = (key) => BANK_PAGE.rows.filter((item) => bkbRowGroup(item) === key).length;
const bkbToAnswer = () => bankLineCounts().toAnswer;
/** AD-F-02: the lines READY to add (the sheet controller's own count, the one the sheet's button reads): the Add button counts these, never the lines still to go; before the controller is there, the lines to go */
const bkbReadyCount = () => { const count = bankLineCounts(); return count.held ? count.ready : count.toAdd; }; /* what the press posts; the whole statement, also while one line is answered alone (W-12) */
/** a signed period at nil: "Sign off again" lives in More on a phone, where the band has no room for the button (the band shows it from 760 px up) */
function bankMoreSignAgain() {
  const fig = bankFigures();
  if (!fig || !fig.nil || typeof bankStoreSignedNow !== 'function' || !bankStoreSignedNow() || bankStoreState.mode !== 'server' || (typeof bankStoreSignedStale === 'function' && !bankStoreSignedStale())) return ''; /* R8 (AU R6 #12): only when the books moved */
  return '<button data-cbsid="BKS014-B26" type="button" role="menuitem" class="bk-mi bk-more-sign" data-testid="bank-signoff-more" onclick="bankMoreToggle(false);bankStoreSignOff(this)">' + bkbE(tx('Sign off again')) + '</button>';
}
/** the More menu: the Statement view and the file of the reconciliation; one button opens it, Esc and a press outside close it */
function bankMoreHtml(worked, withStore, details, dots) {
  const download =
    worked && worked.ok
      ? '<button data-cbsid="BKS014-B02" type="button" role="menuitem" class="bk-mi" data-testid="bank-brs-download" onclick="bankMoreToggle(false);bankBrsDownload()">' + bkbE(tx('Download the reconciliation')) + '</button>'
      : '';
  return (
    '<span class="bk-menu"><button data-cbsid="BKS014-B19" type="button" class="' + (dots ? 'bks-link bk-dots' : 'act') + '" id="bk_more" data-testid="bank-more" aria-label="' + bkbE(tx('More')) + '" aria-haspopup="menu" aria-expanded="false" onclick="bankMoreToggle()">' +
    (dots ? '…' : bkbE(tx('More')) + ' ▾') + '</button><div class="bk-pop" id="bk_pop" role="menu" data-testid="bank-more-menu" hidden>' +
    (details || '') + /* W-50: the currency said once · lines in the books · who shows more */
    (withStore && typeof bankStoreLine === 'function'
      ? '<div class="bk-note" id="bk_store_line" data-testid="bank-store-line" data-mode="' + bankStoreState.mode + '">' + bkbE(bankStoreLine()) + '</div>'
      : '') +
    '<button data-cbsid="BKS014-B01" type="button" role="menuitem" class="bk-mi" data-testid="bank-tab-brs" onclick="bankMoreToggle(false);BANK_PAGE.tab=\'brs\';bankPaint()">' + bkbE(tx('The statement and sign-off')) + '</button>' +
    download + bankMoreSignAgain() + '</div></span>'
  );
}
/** open or close the More menu (no argument: flip it), keeping aria-expanded true to what is shown */
function bankMoreToggle(want) {
  const pop = bkbEl('bk_pop'),
    btn = bkbEl('bk_more');
  if (!pop || !btn) return;
  const open = want === undefined ? pop.hidden : !!want;
  pop.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  if (open) (CBBankBand.keepInside(pop), pop.querySelector('button') || btn).focus(); /* S1-sheet390: the menu is slid inside the page box */
  else btn.focus();
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && bkbEl('bk_pop') && !bkbEl('bk_pop').hidden) {
    event.stopPropagation();
    bankMoreToggle(false);
  }
});
document.addEventListener('click', (event) => {
  const pop = bkbEl('bk_pop');
  if (pop && !pop.hidden && !event.target.closest('.bk-menu')) {
    pop.hidden = true;
    bkbEl('bk_more').setAttribute('aria-expanded', 'false');
  }
});
/** a read-only seat: the band watches the page so the owner's words read as the books' words */
function bankPaintWatch(res) {
  if (bkbReadOnly() && typeof CBBankBand !== 'undefined' && CBBankBand.watch) CBBankBand.watch(document.querySelector('.pe-bank') || res); /* R8-14: the auditor reads the owner's words as the books' words (bank-band.js seatWords) */
}
/** why the as-at figure could not be read, or nothing */
function bankAsatWhyHtml() {
  return BANK_PAGE.asatWhy ? '<div class="pe-bad" role="alert" data-testid="bank-asat-why">' + bkbE(BANK_PAGE.asatWhy) + '</div>' : '';
}
/** the Back / Print buttons, the sign-off panel and the BRS slot shown under the band on the sign-off tab */
function bankBrsShellHtml() {
  return '<div class="supacts"><button data-cbsid="BKS014-B22" type="button" class="act" data-testid="bank-tab-lines" onclick="BANK_PAGE.tab=\'lines\';bankPaint()">' +
    bkbE(tx('Close')) + '</button><button data-cbsid="BKS014-B25" type="button" class="act" data-testid="bank-brs-print" onclick="bankBrsPrint()">' + bkbE(tx('Print or save as PDF')) + '</button></div>' + bankStorePanel() + '<div id="bk_brs" data-testid="bank-brs"></div>';
}
/** the result of the last read: warnings, the opening check, the tabs and the lines or the BRS under them */
function bankPaint() {
  const res = BANK_PAGE.hubQuiet ? null : bkbEl('bk_res'); /* SPD-1223: the hub reads a file for ITS tabs and leaves the reader at once, so its list is not painted then */
  if (!bankMayPaint(res)) return; /* nor by a late answer of that read, over the account's page */
  bankPaintWatch(res);
  const parsed = BANK_PAGE.parsed;
  if (bankPaintInstead(res, parsed)) return;
  const warn = bankWarnHtml(parsed);
  const lines = BANK_PAGE.tab !== 'brs';
  res.innerHTML =
    warn +
    bankAsatWhyHtml() +
    bankOpeningHtml() +
    '<div id="bk_bandslot">' + bankFinish() + '</div>' +
    (lines
      ? '<div id="bkl_bank" data-testid="bank-list"></div>'
      : bankBrsShellHtml());
  const line = bkbEl('bk_line');
  if (line) line.innerHTML = bankLineHtml();
  if (typeof bankHomeEnter === 'function') bankHomeEnter(); /* the lines are on screen: the view is 'lines' and the browser's Back has the home to go to */
  bankLayout(true, lines);
  if (lines) bankList();
  else bankBrsPaint();
  if (typeof bankStmtPaint === 'function') bankStmtPaint(); /* a statement is on screen: the Statements box folds to its one line (it may have opened before the kept statement came back) */
}
/** the words of the band, ONE truth: the statement's figure and the books' figure (both carried: the engine's BRS reads them), the gap between them and what it is made of, and what nobody explained.
 *  Nothing is worked out twice: the gap is the two carried figures set side by side (as the Add sheet does), the unexplained is the BRS's own difference. */
function bankFigures() {
  const worked = BANK_PAGE.brs,
    figureWords = (minor) => bkbFig(minor, undefined); /* W-20: every summary figure names its currency (the one formatter, bkMoney); only the tables under a headed currency keep the figure alone */
  if (!worked || !worked.ok) return null;
  const plain = (minor) => (minor < 0 ? figureWords(-minor) + ' ' + tx('overdrawn') : figureWords(minor)),
    difference = worked.gap_minor, /* the engine's own gap (bank-brs v1.111.1): statement figure less books figure, before any listed item */
    notIn = bankLineCounts().open, notBank = bkbCount('bank');
  const opened = BANK_PAGE.parsed && BANK_PAGE.parsed.opening_minor; /* the statement's OWN opening, as the file states it (the same field the line checks of bank-band.js word): shown beside what it closes at */
  return {
    opening: Number.isSafeInteger(opened) ? plain(opened) : '',
    statement: plain(worked.bank_balance_minor),
    books: plain(worked.book_balance_minor),
    gap: figureWords(Math.abs(difference)),
    dir: CBBankBand.differenceWords(difference, figureWords(Math.abs(difference))) /* which side shows more: the two carried figures, set side by side, ONE helper with the demo */,
    parts: [
      notIn ? txn('{count} line not yet in your books', '{count} lines not yet in your books', notIn) : '',
      notBank ? txn('{count} line not yet on the statement', '{count} lines not yet on the statement', notBank) : ''
    ]
      .filter(Boolean)
      .join(' · '),
    unexplained: figureWords(Math.abs(worked.difference_minor)), toAdd: notIn /* lines not yet in the books: while any, the gap is still to explain (FW-03 c) */,
    nil: difference === 0 && worked.difference_minor === 0, explained: difference !== 0 && worked.difference_minor === 0 && !notIn /* FIN-261: apart only by named items: sign-off is offered */ /* sum-ok: zero tests of two differences already worked out, to say whether sign-off is offered */
  };
}
/** the books' balance the day before the STATEMENT starts, not the window (R7-02), or null when the books were not asked */
function bankBooksOpening() {
  return BANK_PAGE.ledgerRaw && BANK_PAGE.ledgerRaw.asat && BANK_PAGE.ledgerRaw.asat.ok ? BANK_PAGE.ledgerRaw.asat.opening_minor : null;
}
/** the statement's opening figure { minor, worked }: worked is true when the file only gives a closing and the lines, so the opening works out to it (AU4-01, OFX) */
function bankStatedOpening() {
  const parsed = BANK_PAGE.parsed;
  if (!parsed) return { minor: null, worked: false };
  const worked = parsed.opening_minor == null && parsed.opening_worked_minor != null;
  return { minor: worked ? parsed.opening_worked_minor : parsed.opening_minor, worked: worked };
}
/** the account is not in question: the person answered, or the statement opens where the last one closed */
const bankOpeningSettled = () => !!BANK_PAGE.openingOk || (typeof brFollowsPage === 'function' && brFollowsPage());
/** the opening-balance question, ON THE PAGE: the statement's own opening figure against the books' balance the day before it starts (two carried figures, compared). Unanswered, Add is held. Null when they agree or one is not stated. */
function bankOpeningFacts() {
  const stated = bankStatedOpening(),
    books = bankBooksOpening();
  if (bankOpeningSettled() || stated.minor == null || books == null || Number(stated.minor) === Number(books) || (typeof bankSoExplainsOpening === 'function' && bankSoExplainsOpening(Number(stated.minor) - Number(books)))) return null; /* sum-ok: the statement file's opening (read on this device) against the books' opening, to decide whether to ask; the server does not hold the file's figure */
  return Object.assign({ worked: stated.worked, statement: bkbFig(stated.minor, undefined), books: bkbFig(books, undefined), apart: bkbFig(brApart(stated.minor, books), undefined) }, typeof bankOpeningOffer === 'function' && !stated.worked ? bankOpeningOffer(stated.minor, books) : {}); /* a worked-out opening is never offered as the books' opening */
}
/** "Choose another account": the load form opens again over the lines */
function bankChangeOpen() {
  const button = document.querySelector('[data-testid="bank-change"]');
  if (button ? !document.querySelector('.pe-bank.bk-open') : typeof bankAddOpen === 'function') (button ? bankChange(button) : (bankHomeShow(), bankAddOpen())); /* FINDINGS row 34: the summary has no old load form, so "Not this account?" went nowhere; the Bank home, then the Add a statement page, is where the account is chosen */
}
/** the red check when the statement opens at a different balance than the books held the day before, else nothing */
function bankOpeningHtml() {
  const facts = bankOpeningFacts();
  if (!facts) return '';
  return (
    '<div class="pe-bad bk-wrong" role="alert" data-testid="bank-opening-check"><span>' +
    bkbE(txf(facts.worked ? 'This statement works out to open at {s}; your books show {b} the day before. Is it the right bank account?' : 'This statement opens at {s}; your books show {b} the day before. Is it the right bank account?', { s: facts.statement, b: facts.books })) + ' ' + bkbE(txf('The difference is {d}.', { d: facts.apart })) + (typeof bankSoRemainderWords === 'function' ? ' ' + bkbE(bankSoRemainderWords()) : '') +
    '</span><span class="bk-wrong-acts">' + (typeof bankOpeningAnswer === 'function' ? bankOpeningAnswer(facts) : '') + bkbWrongAccountButton('bank-opening-other', 'Choose another account') +
    '<button data-cbsid="BKS014-B24" type="button" class="act" data-testid="bank-opening-go" onclick="bankRightAnswer()">' +
    bkbE(tx('It is right, go on')) +
    '</button></span></div>'
  );
}
/** the ONE primary button: Sign off when the difference is nil, else Add to your books while lines are missing; nothing for a reader who may do neither */
function bankPrimaryHtml(fig) {
  if (bkbReadOnly()) return typeof bankStoreSignButton === 'function' ? bankStoreSignButton() : ''; /* the auditor: the sign-off is SAID whenever the month is signed, whatever the difference; no button */
  const canAdd = bankCanOpenSheet(), no = bankSeatRefusal(fig); /* app.html loads cap-bank.js without the Statements box */
  if (bankSignNext(fig)) return bankStoreSignButton();
  if (no || !canAdd || (fig && !bankLineCounts().toAdd)) return bankPrimaryGreyed(no) + bankStoreGreySign(fig); /* FIN-129: a seat the server refuses sees the button greyed, with why and who can */
  return bankAddReadyHtml(fig);
}
/** FIN-129: the greyed button with the server's sentence beside it, or nothing when the seat is not refused (no = '') */
function bankPrimaryGreyed(no) {
  if (!no) return '';
  return bankAddButton(' disabled aria-disabled="true" title="' + bkbE(no) + '"', tx('Add to your books')) + '<span class="pe-note" data-testid="bank-sheet-why">' + bkbE(no) + '</span>';
}
/** BKS014-B18, the ONE definition of the Add to your books button: live (an onclick) or, FIN-129, greyed (disabled, the why beside it) */
function bankAddButton(state, label) {
  return '<button data-cbsid="BKS014-B18" type="button" class="pri bk-primary" data-testid="bank-sheet-open"' + state + '>' + bkbE(label) + '</button>';
}
/** the statement signed off just before this one (the log's newest period that ended before this one starts): { to, by }, or null when there is none (continuity: the engine's check words a gap or an overlap) */
function bkbPreviousStatement() {
  const from = BANK_PAGE.parsed && BANK_PAGE.parsed.from,
    rows = (typeof bankStoreState !== 'undefined' && bankStoreState.statements) || [];
  const before = rows.filter((row) => row.period_to && from && row.period_to < from).sort(bkhSignOffOrder)[0]; /* the api's ONE order (period end, then seq): two sign-offs of one end no longer tie in list order */
  return before ? { to: before.period_to, by: (typeof bankStoreSignerFull === 'function' && bankStoreSignerFull(before)) || '' } : null;
}
/** the controller's statement check for this statement (the same one the Add sheet runs), or null before it has read the file */
const bkbCheck = () => (typeof BKSH !== 'undefined' && BKSH.ctl && BKSH.key === bkshKey() && BKSH.ctl.view().check) || null;
/** the "Wrong account? Change" button, ONE definition: the opening question and the band both use it. The load form opens again; nothing is saved, so nothing is harmed */
const bkbWrongAccountButton = (testid, label) =>
  '<button data-cbsid="BKS014-B23" type="button" class="act" data-testid="' + testid + '" onclick="bankChangeOpen()">' + bkbE(tx(label)) + '</button>';
/** W15-18, W15-20 to W15-23, W15-27 · the band over the lines (bank-band.js, the same one the public demo paints): the account large, the period, the currency said once, "Right account?", three slim tiles, the lines to go and the progress bar.
 *  Every figure is carried (bankFigures: the engine's BRS; the counts are the list's own rows). */
function bankFinish() {
  return bankBandCore() + (typeof bkshLockNotice === 'function' ? bkshLockNotice() : ''); /* W15-85: a locked month is said under the band, before any work */
}
/** W-50: the band's small print (currency · lines in the books · who shows more) for the More menu — the same facts the band's own painter words (CBBankBand.detailsHtml) */
function bankBandDetails(figures) {
  if (!figures || !BANK_PAGE.parsed) return '';
  return CBBankBand.detailsHtml({ currency: bkCur(), total: BANK_PAGE.parsed.lines.length, inBooks: bankLineCounts().inBooks, differenceWords: figures.dir, tid: 'bank-finish' });
}
/** walk row 32: how many rows of the list are entries only in the books (not on the statement): the heading says them in words next to the statement's own line count */
const bkbBooksOnlyCount = () => BANK_PAGE.rows.filter((found) => bkbGroupOf(found.status) === 'bank').length; /* sum-ok: a count of rows the list already holds, no figure */
/** the finishing band under the lines: the closing balance, what is left to do, and the actions that are allowed now */
function bankBandCore() {
  const figures = bankFigures();
  const acts = bankBandActsHtml(figures);
  if (!figures && !bkbMayAct())
    return '<div class="bk-band" data-testid="bank-finish-ask"><span>' + (BANK_PAGE.tab === 'brs' ? '' : bkbE(tx("This file does not say the bank's closing balance."))) + '</span>' + acts + '</div>'; /* l16 R5 R3-3: the sign-off view says it once, in the box under the record (bankBrsPaint); the band says it on the other tabs. l16 fable3 R3-3: a read-only seat is told, never asked to type */
  if (!figures) return bankBandTypeClosingHtml(acts);
  const parsed = BANK_PAGE.parsed,
    code = bkCur();
  return CBBankBand.html({
    tid: 'bank-finish', compact: true, skipOpening: !!bankOpeningFacts(),
    account: bkbAcctName() || BANK_PAGE.stmtAcct,
    from: parsed.from, to: parsed.to, count: parsed.lines.length, booksOnly: bkbBooksOnlyCount(), currency: code,
    change: bankBandChangeHtml(),
    rightAct: bankBandRightActHtml(),
    actions: acts,
    right: CBBankBand.rightAccount({
      skipOpening: !!bankOpeningFacts(), parsed: parsed, check: bkbCheck(), fmt: (minor) => bkbFig(minor), currency: code, statementCurrency: BANK_PAGE.stmtCur,
      booksOpening_minor: bankBooksOpeningMinor(), accountNumber: bkbHeldNumber(), previous: bkbPreviousStatement(), transferHints: typeof bankTransferHints === 'function' ? bankTransferHints(parsed) : []
    }),
    totalsLine: CBBankBand.totalsLine(parsed, bkbFig, tx, BANK_PAGE.stmtCur), /* FIG-r02/r03 */
    statement: figures.statement, books: figures.books, difference: figures.gap, differenceWords: figures.dir,
    toGo: bkbToAnswer(), ready: bkbAwaitingAdd(), beforeWords: bankBeforeStartWords(), inBooks: bankLineCounts().inBooks, total: parsed.lines.length,
    unexplained: figures.unexplained && /[1-9]/.test(figures.unexplained) ? figures.unexplained : '', nil: figures.nil
  });
}
/* R7-11: the two timing items are not only cheques (an EFT, a card or cash takings are in the books before the bank shows them), so they are named by what they are. ONE place for the words: the rows, the lists and the CSV read them here. */
const BKB_ISSUED = 'Payments in your books, not yet on the statement';
const BKB_DEPOSITED = 'Receipts in your books, not yet on the statement';
const BKB_BRS_WORDS = { 'Add: cheques issued but not presented': 'Add: ' + BKB_ISSUED, 'Less: cheques deposited but not credited': 'Less: ' + BKB_DEPOSITED }; /* the engine's row labels (bank-brs.js) → the words shown */
const bkbBrsWord = (label) => BKB_BRS_WORDS[label] || label;
const BKB_BRS_ITEMS = [
  [BKB_ISSUED, 'issued_not_presented'],
  [BKB_DEPOSITED, 'deposited_not_credited'],
  ['Credits by the bank not in your books', 'bank_credits_not_in_books'],
  ['Debits by the bank not in your books', 'bank_debits_not_in_books']
];
/** ＋ Entry with the engine's suggestion filled in; the owner confirms in its preview, and the entry is posted through the API. B5-07: an entry opened from a line belongs to the account the statement was read for */
function bankAddBound(row) {
  if (bkbBound()) bankAdd(row);
}
/** Add missing (on a line) and the Add button both open the one sheet: every line against the books, each with what it needs (FIN-117; the sheet is cap-bank-sheet.js) */
function bankAdd(row) {
  if (typeof bankSheetOpen !== 'function') return toast(CBBankWords.say('afterUpdate'));
  if (bkbAddRefusal()) return toast(bkbAddRefusal());
  bankSheetOpen(row).catch((failure) => bkQuiet('bank-add', failure));
}
/* a saved entry → fetch the bank ledger again, so the line is matched (the guard against posting it twice) */
if (typeof BK !== 'undefined')
  BK.onEntrySaved = () => {
    if (BK.tab === 'bank' && BANK_PAGE.parsed) {
      bankRun().catch((failure) => console.warn('the bank view could not repaint after a saved entry', failure));
    }
  };
/** the statement's own rows of the reconciliation, one line each (the engine's labels and figures) */
function bkbBrsRows(statement) {
  return statement.rows
    .map(
      (line, index) =>
        '<div class="pe-row" data-testid="brs-row-' +
        index +
        '"><span>' +
        bkbE(tx(line.label === 'Difference' ? 'Unexplained' : bkbBrsWord(line.label))) + /* C-F-04: the engine's remainder after the timing items is the UNEXPLAINED figure; "Difference" is not used for two figures */
        '</span><span class="mono">' +
        bkbE(bkbFig(Math.abs(line.minor), undefined) + (line.minor < 0 && line.sign === '' ? ' ' + tx('overdrawn') : '')) +
        '</span></div>'
    )
    .join('');
}
/** R8-01: what the sheet says instead of "nothing is unexplained": a sign-off made before rule 4 says it in the ONE legacy words (bkhLegacyWords, from the api's legacy_difference_minor), or the lines that still need you; '' when neither */
function bkbSheetGap(record, open) {
  if (record && record.legacy_difference_minor) return bkhLegacyWords({ legacy_minor: record.legacy_difference_minor, currency: record.currency });
  return open ? txf(open === 1 ? '{n} statement line still needs you: it is not explained.' : '{n} statement lines still need you: they are not explained.', { n: open }) : ''; /* 14 Dec: a month nobody signed (no record) with a line still open is not "nothing unexplained" either: the same open-lines answer the sign-off gate reads */
}
/** the line under the rows: tied (✓) or the engine's note on why not (⚠) */
/** the Bank page's own count of open lines; null = not known (lines not read on this page, or no counting function) */
const bkbOpenNow = () => (typeof bankStoreOpenLines === 'function' && !(typeof bankStoreLinesUnread === 'function' && bankStoreLinesUnread()) ? bankStoreOpenLines() : null);
function bkbBrsVerdict(reconciliation) {
  if (!reconciliation.tied) return '<div class="pe-warn" data-testid="brs-untied">⚠ ' + bkbE(reconciliation.note || '') + '</div>';
  const open = bkbOpenNow();
  const gapWords = bkbSheetGap(typeof bankStoreSignedNow === 'function' ? bankStoreSignedNow() : null, open); /* ONE word for unexplained: the record the Bank page and the trial balance read, never a 0.00 from the sheet alone; a legacy sign-off is known without counting */
  if (gapWords || open === null) return '<div class="pe-warn" data-testid="brs-untied">⚠ ' + bkbE(gapWords || tx('The statement lines are not read yet, so this sheet cannot say whether anything is unexplained.')) + '</div>';
  return '<div class="pe-ok" data-testid="brs-tied">✓ ' + bkbE(bankFigures() && !bankFigures().nil ? tx('Nothing is unexplained: every difference is a named line below.') : tx('The books reconcile to the bank: every difference is a named item.')) + '</div>';
}
/** the page when there is no reconciliation to show: no closing balance on the file (read only: nothing to type; else a box to type it in) or the engine's refusal; '' when there is one */
function bkbBrsGate(statement) {
  if (!statement && !bkbMayAct()) {
    return '<div class="pe-card" data-testid="bank-bal-ask"><div class="pe-note">' + bkbE(tx("This file does not say the bank's closing balance.")) + '</div></div>'; /* l16 fable3 R3-3: read only, no box to type in */
  }
  if (!statement) {
    return (
      '<div class="pe-card" data-testid="bank-bal-ask"><div class="pe-note">' +
      bkbE(bkbNoClosingWords()) +
      '</div><div class="pe-form">' +
      peField('bk_bal', 'Balance as per the statement', bankBalBox('bk_bal')) +
      '</div><div class="supacts">' +
      peBtn('bank-bal-go', 'Show the statement', "bankBalShow('bk_bal')") +
      '</div></div>'
    );
  }
  return statement.ok ? '' : '<div class="pe-bad" data-testid="bank-brs-bad">' + bkbE(statement.why) + '</div>';
}
/** the Bank Reconciliation Statement tab: its gate sentence, or the statement drawn from the engine */
function bankBrsPaint() {
  const host = bkbEl('bk_brs');
  if (!host) return;
  const gate = bkbBrsGate(BANK_PAGE.brs);
  if (gate) {
    host.innerHTML = gate;
    return;
  }
  const statement = BANK_PAGE.brs;
  host.innerHTML =
    '<div class="pe-card" id="bk_brs_print" data-testid="bank-brs-card"><h2 class="brs-title" data-testid="bank-brs-title">' +
    bkbE(txf('Bank reconciliation · {account} · {d}', { account: bkbAcctName(), d: bkDate(statement.asOf) })) +
    '</h2>' +
    (typeof bankStoreSignedWords === 'function' && bankStoreSignedWords() ? '<div class="pe-ok brs-signed" data-testid="bank-brs-signed">✓ ' + bkbE(bankStoreSignedWords()) + '</div>' + bankStoreCaveatHtml() : '') +
    '<div class="pe-sub">' +
    bkbE(txf('Bank statement as at {d}', { d: bkDate(statement.asOf) })) +
    '</div><div class="pe-rows">' +
    bkbBrsRows(statement) +
    '</div>' +
    bkbBrsVerdict(statement) +
    bkbBrsList(BKB_ISSUED, statement.issued_not_presented || [], 'brs-issued') +
    bkbBrsList(BKB_DEPOSITED, statement.deposited_not_credited || [], 'brs-deposited') +
    bkbBrsList('Credits by the bank not in your books', statement.bank_credits_not_in_books || [], 'brs-bankcr') +
    bkbBrsList('Debits by the bank not in your books', statement.bank_debits_not_in_books || [], 'brs-bankdr') +
    '</div>';
}
