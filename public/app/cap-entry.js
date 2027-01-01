/* cap-entry.js — ＋ ENTRY on the Day book: what happened → with whom / what → how much, when, on what paper → check and save.
 * Contract: docs/design/manual-entry/REQUIREMENT.md; the server's shapes: chitbridge-api routes/books.js (GET /events · POST /preview · POST /events · POST /entries/:id/reverse) and lib/books-manual.js. Loaded by accounts.html after cap-books.js and by finance.html; the Day book offers the ＋ only when
 * enOpen exists (cap-books.js bkDvHead), and offers Reverse on a row through CBList's own `actions`.
 *
 * ⭐ THE PAGE HOLDS NO RULES AND COMPUTES NO MONEY. The events, their words, icons, fields and save routes are GET /api/books/events;
 * the journal (lines, each line's type and the golden rule that placed it, the voucher, balanced or not, every refusal and warning with
 * its fix) is POST /api/books/preview. This file asks, shows what the server said, and enables Save only when the server said
 * `balanced` and refused nothing. A typed amount is parsed to minor units (bkToMinor) and sent; no figure is ever added up here.
 * ⭐ One tap, one record: the sheet carries ONE client_ref from the moment it opens (bkRef), the Save button is dead while its call is out
 * (bkOnce) — the same two halves cap-books.js uses for payments.
 * ⭐ Never "accounting" on a screen. Insert-only: a saved entry is never edited — Reverse adds the mirror.
 * Look: the chit sheet's own popup (a <dialog>, same tokens), the Day book's own line rows (CBList.nextRow). No new style of list.
 *
 * OWNS       the ＋ Entry sheet: the event tiles, the step fields, the journal preview, Save and Reverse (enOpen · enPick · enNext · enBack · enSet ·
 *             enPreview · enSave · enSaveWrite · enPaintSaved · enReverse · enClose). It owns no rule and no figure: the server's events and preview answer.
 * CALLED BY  public/accounts.html and public/finance.html (a <script> tag each; grep -n 'cap-entry' public/*.html) · cap-books.js (the Day book's ＋ Entry door, enOpen near line 2645) · cap-bank.js (enOpen from a bank line, near line 947) ·
 *            cap-finance-pay.js (a debit note is opened through enOpen with a preset, near line 413).
 * FLOW       enOpen(preset) → GET /api/books/events → tiles → enPick(event) → fields (enSet) → enNext → enPreview (POST /preview) → enSave →
 *            enSaveWrite (POST /events, one client_ref) → enPaintSaved → enReverse (POST /entries/:id/reverse) → enClose.
 * IDS        every control carries its register code (data-cbsid, UX-137): SCR022 (Inside a screen › Entry), whichever page opens the sheet; Back wears CMP006.
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
'use strict';
if (typeof EP !== 'undefined') {
  Object.assign(EP, {
    booksEvents: { m: 'GET', p: '/api/books/events' },
    booksPreview: { m: 'POST', p: '/api/books/preview' },
    booksEventsBatch: { m: 'POST', p: '/api/books/events/batch' } /* the bank Add's plain-entry lines, many to a call (each keeps its client_ref) */,
    booksEventPost: { m: 'POST', p: '/api/books/events' } /* ONE save door for every event (the server's own composition); `event` names which */,
    booksReverse: { m: 'POST', p: '/api/books/entries/:id/reverse' }, booksActionPrepare: { m: 'POST', p: '/api/books-actions', idem: 'attempt' } /* ACC-176b: an adviser PREPARES, or posts under adviser_posts */
  });
}
/* the server names a band, an icon and a pick; the page only gives them words and a glyph (display, never a rule) */
var EN_BAND = { paid: 'Paid', received: 'Received', owner: 'The owner', staff: 'Staff', money: 'Money moves', adjust: 'Your own journal', bought: 'Bought' };
var EN_ICON = { receipt: '🧾', 'receipt-minus': '🧾', coins: '🪙', 'wallet-in': '👛', 'wallet-out': '💸', 'person-out': '🧑', 'person-in': '🧑', swap: '🔁', pen: '✍️' };
/* R106: an event whose Save is a money promise asks first (CBAction.ask), naming the party and the server's ₹ — by the event's kind, the server's own code */
var EN_ASK = { debit_note: { title: 'Note {amt} against the bill?', body: 'A debit note posts against the bill. What you owe {who} falls by {amt}.', yes: 'Note it' } };
var EN_ITEM = { name: 'Item', qty: 'Qty', unit_price: 'Rate difference', gst_rate: 'Tax %' };
/* a payment mode in words: the pack's raw keys (eft, bpay, payid, eftpos…) never show as typed */
var EN_MODE = { cash: 'Cash', bank: 'Bank', upi: 'UPI', card: 'Card', eft: 'EFT', bpay: 'BPAY', payid: 'PayID', eftpos: 'EFTPOS', cheque: 'Cheque', transfer: 'Bank transfer', neft: 'NEFT', imps: 'IMPS', rtgs: 'RTGS', paynow: 'PayNow', nets: 'NETS', duitnow: 'DuitNow', fpx: 'FPX', paypay: 'PayPay', ic: 'IC card' };
/** F-10: a debit note's reasons in words (the api's own keys, books-manual DEBIT_REASONS) */
var EN_REASON = { rate: 'Rate difference', returned: 'Goods returned', other: 'Other difference' };
var EN_LABEL = {
  class: 'What for',
  paid_from: 'Paid from',
  into: 'Came into',
  from: 'Taken from',
  to: 'Put into',
  ledger: 'Which staff ledger',
  amount: 'How much',
  date: 'Date',
  narration: 'Note',
  supplier: 'Supplier',
  against_ref: 'Which bill',
  reason: 'Why',
  lines: 'What differs'
};
var ENTRY_SHEET = {
  step: 1,
  events: null,
  ev: null,
  v: {},
  lines: [],
  items: [] /* R106: the typed item lines of a non-journal event (a debit note: name · qty · rate difference · tax %) — sent as typed, taxed by the server */,
  after: null /* R106: what the opener wants done after a save (Payables rr again) */,
  pv: null,
  pvBusy: false,
  dateRef: null,
  ref: null,
  saved: null,
  err: null,
  denied: false,
  photo: null,
  rev: {},
  seq: 0
};
/* the four kinds of "who / what" field live on step 2; the rest are step 3 — a layout choice, never a rule of the books. A field may name its own step. */
var EN_STEP2 = { party: 1, ledger: 1, bank: 1, asset_class: 1, loan: 1, lines: 1, choice: 1 };
/** add the entry sheet's stylesheet to the page once */
function enCss() {
  if (document.getElementById('en_css')) return;
  var node = document.createElement('style');
  node.id = 'en_css';
  node.textContent =
    '#entrysheet{border:0;padding:0;margin:auto;width:min(620px,100vw);max-width:100vw;height:min(760px,94dvh);border-radius:14px;background:var(--card,#fff);color:var(--ink,#0F2E3D);box-shadow:var(--shadow,0 12px 34px rgba(15,46,61,.2));overflow:hidden}' +
    '#entrysheet[open]{display:flex;flex-direction:column}#entrysheet::backdrop{background:rgba(15,46,61,.45)}' +
    '#entrysheet .en-top{display:flex;align-items:center;gap:6px;padding:6px 6px 6px 14px;border-bottom:1px solid var(--line,#E7E2D8);font-size:var(--fs-3,14px);font-weight:700}#entrysheet .en-top span{flex:1}' +
    '#entrysheet .en-top button{cursor:pointer;min-width:44px;min-height:44px;border:0;background:none;font-size:var(--fs-4,16px);color:inherit}' +
    '#entrysheet .en-body{padding:12px 14px;overflow:auto;flex:1;min-height:0;overscroll-behavior:contain;font-size:var(--fs-2,12.5px)}' +
    '#entrysheet .en-dots{display:flex;gap:6px;padding:8px 14px 0}#entrysheet .en-dots i{flex:1;height:4px;border-radius:2px;background:var(--line,#E7E2D8)}#entrysheet .en-dots i.on{background:var(--ink,#0F2E3D)}' +
    '#entrysheet h3{margin:4px 0 10px;font-size:var(--fs-4,16px)}#entrysheet .en-sec{margin:12px 0 6px;font-size:var(--fs-1,11px);font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--grey,#494F56)}' +
    '#entrysheet .en-bands{display:flex;flex-wrap:wrap;gap:0 28px}#entrysheet .en-band{min-width:0}#entrysheet .en-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,112px));gap:8px}' +
    '#entrysheet .en-tile{cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:84px;padding:8px 6px;border:1px solid var(--line,#E7E2D8);border-radius:12px;background:var(--card,#fff);color:inherit;font:inherit;font-weight:600;text-align:center}' +
    '#entrysheet .en-tile .ic{font-size:26px;line-height:1}#entrysheet .en-tile:hover,#entrysheet .en-tile:focus-visible{background:var(--gold-soft,#F7F1E4)}' +
    '#entrysheet label.en-f{display:block;margin:0 0 12px;font-weight:600}#entrysheet label.en-f>span{display:block;margin-bottom:4px;color:var(--grey,#494F56);font-size:var(--fs-1,11px)}' +
    '#entrysheet .en-f input,#entrysheet .en-f select,#entrysheet .en-ln input,#entrysheet .en-ln select{width:100%;box-sizing:border-box;min-height:44px;padding:0 10px;border:1px solid var(--line,#E7E2D8);border-radius:9px;background:var(--card,#fff);color:inherit;font:inherit}' +
    '#entrysheet .en-ln{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,164px) minmax(0,164px) 44px;gap:6px;margin-bottom:8px}#entrysheet .en-ln:not(.en-item) .mi{padding:0 8px;gap:4px;min-width:0}#entrysheet .en-ln:not(.en-item) .mi input.mi-in{flex:1 1 auto;width:100%}#entrysheet .en-sides{display:contents}#entrysheet .en-head{margin-bottom:2px;font-size:var(--fs-1,13px)}@media (max-width:520px){#entrysheet .en-ln:not(.en-item){grid-template-columns:minmax(0,1fr) minmax(0,1fr) 44px}#entrysheet .en-ln:not(.en-item)>:first-child{grid-column:1/-1}}' +
    '#entrysheet .en-ln.en-noted{grid-template-columns:minmax(0,1fr) minmax(0,.8fr) minmax(0,132px) minmax(0,132px) 44px}@media (max-width:520px){#entrysheet .en-ln.en-noted{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 44px}#entrysheet .en-ln.en-noted>:first-child{grid-column:1/2}#entrysheet .en-ln.en-noted>.en-note{grid-column:2/-1}}' + '#entrysheet .en-ln.en-item{grid-template-columns:minmax(0,1.5fr) 64px minmax(0,104px) 64px 44px}@media (max-width:420px){#entrysheet .en-ln.en-item{grid-template-columns:minmax(0,1fr) 56px 84px 56px 44px}}' /* R106: item lines — item · qty · rate difference · tax % · remove */ +
    '#entrysheet .en-bad{margin:6px 0 12px;padding:8px 10px;border:1px solid var(--red-b,#E8B7A6);background:var(--red-t,#FBEDE8);color:var(--red-i,#8E3517);border-radius:8px}' +
    '#entrysheet .en-warn{margin:6px 0 12px;padding:8px 10px;border:1px solid var(--gold-line,#E8D9BC);background:var(--gold-soft,#F7F1E4);border-radius:8px}' +
    '#entrysheet .en-bad button,#entrysheet .en-warn button{cursor:pointer;display:block;margin-top:6px;min-height:44px;padding:0 14px;border:1px solid currentColor;border-radius:9px;background:none;color:inherit;font:inherit;font-weight:700}' +
    '#entrysheet .en-chip{display:inline-block;border:1px solid var(--line,#E7E2D8);border-radius:99px;padding:1px 8px;font-size:var(--fs-1,11px);font-weight:600}' +
    '#entrysheet .en-why{color:var(--grey,#494F56);font-size:var(--fs-1,11px);padding:0 0 8px;border-bottom:1px dashed var(--line,#E7E2D8)}' +
    '#entrysheet .en-ok{color:var(--ok,#27794c);font-weight:700}' +
    '#entrysheet .en-acts{display:flex;gap:8px;justify-content:space-between;padding:8px 14px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--line,#E7E2D8);background:var(--paper,#FAF8F4)}' +
    '#entrysheet .en-btn{cursor:pointer;min-height:44px;padding:0 18px;border:1px solid var(--line,#E7E2D8);border-radius:9px;background:transparent;color:inherit;font:inherit;font-weight:700}' +
    '#entrysheet .en-btn.pri{background:var(--green,#16693F);border-color:var(--green,#16693F);color:#fff}:root[data-themed] #entrysheet .en-btn.pri{background:var(--ok,var(--green,#16693F));border-color:var(--ok,var(--green,#16693F));color:var(--on-ok,#fff)}#entrysheet .en-btn:disabled{opacity:.45;cursor:default}';
  document.head.appendChild(node);
}
/** the entry sheet's <dialog>, created on first use */
function enDlg() {
  var node = document.getElementById('entrysheet');
  if (node) return node;
  enCss();
  node = document.createElement('dialog');
  node.setAttribute('data-pop', 'POP120');
  node.id = 'entrysheet';
  node.setAttribute('aria-label', tx('New entry'));
  node.innerHTML =
    '<div class="en-top"><span data-testid="en-title"></span><button data-cbsid="CMP005" type="button" data-testid="en-close" aria-label="' + esc(tx('Close')) +
    '" onclick="enClose()">✕</button></div><div class="en-dots" id="en_dots"></div><div class="en-body" id="en_body"></div><div class="en-acts" id="en_acts"></div>';
  node.addEventListener('close', function () {
    try {
      document.documentElement.style.overflow = '';
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('entry: the page scroll was not restored', failure); /* best effort: nothing the person sees changes */
    }
  });
  node.addEventListener('click', function (e) {
    if (e.target === node) enClose();
  });
  document.body.appendChild(node);
  return node;
}
function enClose() {
  var node = document.getElementById('entrysheet');
  if (node && node.open) node.close();
  try {
    document.documentElement.style.overflow = '';
  } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('entry: best effort: failing here changes nothing the user sees', failure); }
}
/* ── the one door ── */
/** enOpen() opens the sheet at "What happened?". enOpen({ kind, v, ref }) opens it with an entry already suggested (Bank → "Add missing"): kind = the event, v = its
 *  answers (date · amount · class · paid_from …), ref = the client_ref the entry will carry. A suggestion with a kind goes straight to the server's preview; the person
 *  still presses Save. One without a kind keeps what it knows (date, amount, note) and asks "What happened?". */
/** SEAT RULE: a read-only seat is told why before any request (the grant would answer 403 and log it); true = the sheet now says it */
function enSeatDenied() {
  var why = typeof CBBooksActing !== 'undefined' ? CBBooksActing.seatRefusal() : '';
  if (!why) return false;
  ENTRY_SHEET.denied = true;
  ENTRY_SHEET.deniedWhy = why;
  enPaint();
  return true;
}
/** a fresh sheet: nothing chosen, nothing saved, no refusal yet (the opener's preset gives the reference, the first values and what to do after) */
function enReset(preset) {
  ENTRY_SHEET.step = 1;
  ENTRY_SHEET.ev = null;
  ENTRY_SHEET.v = {};
  ENTRY_SHEET.lines = [];
  ENTRY_SHEET.pv = null;
  ENTRY_SHEET.dateRef = null;
  ENTRY_SHEET.saved = null; ENTRY_SHEET.err = null;
  ENTRY_SHEET.denied = false; ENTRY_SHEET.deniedWhy = null;
  ENTRY_SHEET.photo = null;
  ENTRY_SHEET.ref = (preset && preset.ref) || bkRef();
  ENTRY_SHEET.pre = (preset && preset.v) || null;
  ENTRY_SHEET.after = enAfterOf(preset);
  ENTRY_SHEET.items = [];
}
/** show the entry sheet: the page stops scrolling behind it and the dialog opens (modal where the browser can) */
function enShowDialog(node) {
  try {
    document.documentElement.style.overflow = 'hidden';
  } catch (failure) { cbQuiet('entry: the page could not be stopped from scrolling behind the sheet, it opens anyway', failure); }
  if (!node.open) {
    if (node.showModal) { node.setAttribute('data-pop', 'POP120'); node.showModal(); }
    else node.setAttribute('open', '');
  }
}
/** open the entry sheet: reset, paint, show it, then read the events and accounts (a refusal is said, a preset kind starts straight away) */
async function enOpen(preset) {
  var node = enDlg();
  enReset(preset);
  enPaint();
  enShowDialog(node);
  if (enSeatDenied()) return;
  try {
    var reads = await Promise.all([
      api('booksEvents'),
      api('booksAccounts').catch(function (failure) { return enAccountsRefused(failure); }),
      typeof booksDuesLoad === 'function' ? booksDuesLoad(false).catch(enDuesQuiet) : null
    ]);
    enReadDenial(reads[0]);
    ENTRY_SHEET.picks = (reads[0] && reads[0].picks) || {};
    ENTRY_SHEET.accounts = (reads[1] && reads[1].accounts) || [];
    ENTRY_SHEET.events = enOfferedEvents(reads[0]);
    if (enPresetKnown(preset)) {
      enPresetStart(preset.kind);
      return;
    }
  } catch (e) {
    enOpenFailed(e);
  }
  enPaint();
}
/** the accounts read was refused: say so, and carry on with none */
function enAccountsRefused(failure) {
  toast(cbRefusalSaid(failure, enAccountsUnread()));
  return { accounts: [] };
}
/** the dues read failed: logged, and the sheet opens without them */
function enDuesQuiet(failure) {
  cbQuiet('entry: the dues were not read, the sheet opens without them', failure);
}
/** the events that POST /events can preview and save, as the page lays them out; the ones with a route of their own (asset, loan …) are not offered on this sheet */
function enOfferedEvents(first) {
  return ((first && first.events) || [])
    .filter(function (event) {
      return event.preview !== false && !event.route;
    })
    .map(enNorm);
}
/** true when the opener named a kind of entry the server offers */
function enPresetKnown(preset) {
  return !!(preset && preset.kind && ENTRY_SHEET.events.some(function (e) { return e.id === preset.kind; }));
}
/** the events read failed: a 403 says the seat may not post, anything else is said in words */
function enOpenFailed(failure) {
  if (failure && (failure.status === 403 || /not allowed|forbidden|403/i.test(String(failure.message)))) ENTRY_SHEET.denied = true;
  else ENTRY_SHEET.err = bkWhy(failure, tx('Could not be read'));
}
/** W25: the server says on the FIRST read whether this seat may post (may.post, the same test POST /events gates on); an acting adviser posts through the actions door, so is not stopped here */
function enReadDenial(first) {
  var post = first && first.may && first.may.post;
  ENTRY_SHEET.deniedWhy = post && post.ok === false && !enActingAdviser() ? post.why || '' : null;
  if (ENTRY_SHEET.deniedWhy !== null) ENTRY_SHEET.denied = true;
}
/** what the opener wants done after a save (R106: Payables rr again), or nothing */
function enAfterOf(preset) {
  return preset && typeof preset.after === 'function' ? preset.after : null;
}
/** a suggestion with a kind: picked, then (R106) the first step still to answer — a debit note's lines — or the server's preview when everything is answered */
function enPresetStart(kind) {
  enPick(kind);
  var gapStep = enSteps().filter(function (step) {
    return step > 1 && step < 4 && !enStepReady(step);
  })[0];
  ENTRY_SHEET.step = gapStep || 4;
  enPaint();
  if (!gapStep) enPreview();
}
/** the server's event → the page's: id = kind, label = words, group = its band's words, icon = a glyph for the server's icon name */
function enNorm(e) {
  return Object.assign({}, e, {
    id: e.kind,
    label: e.kind === 'journal' ? enJournalWords() : e.words || e.label || e.kind,
    group: EN_BAND[e.band] || e.group || '',
    icon: EN_ICON[e.icon] || e.icon || '＋',
    fields: e.fields || []
  });
}
/** a field's kind as the page lays it out: pick → ledger / mode / class by what the server says it picks */
function enKind(f) {
  return f.kind === 'pick' ? (f.pick === 'ledger' ? 'ledger' : 'pick') : f.kind;
}
/* ── paint ── */
function enSteps() {
  return ENTRY_SHEET.ev && enFields(2).length === 0 ? [1, 3, 4] : [1, 2, 3, 4];
}
function enFields(step) {
  if (!ENTRY_SHEET.ev) return [];
  var fields = (ENTRY_SHEET.ev.fields || []).map(function (item) { return typeof item === 'string' ? { key: item, kind: item } : item; });
  var stepOf = function (item) {
    return item.step ? Number(item.step) : EN_STEP2[enKind(item)] || (item.kind === 'pick' && item.pick !== 'mode') ? 2 : 3;
  };
  return (ENTRY_SHEET.ev.kind === 'journal' && typeof CBJournalSheet !== 'undefined' && CBJournalSheet.page(fields, step, stepOf)) || fields.filter(function (item) { return stepOf(item) === step; });
}
function enStepWord(n) {
  return {
    1: 'What happened?',
    2: ENTRY_SHEET.ev && ENTRY_SHEET.ev.kind === 'journal' ? 'Which lines?' : 'With whom / what?',
    3: ENTRY_SHEET.ev && ENTRY_SHEET.ev.kind === 'journal' ? 'When, on what paper?' : 'How much, when, on what paper?',
    4: 'Check and save'
  }[n];
}
/** the sheet's title: Saved, the picked event's words, or New entry */
function enPaintTitle() {
  var node = document.querySelector('#entrysheet [data-testid="en-title"]');
  if (node) node.textContent = ENTRY_SHEET.saved ? tx('Saved') : ENTRY_SHEET.ev ? tx(ENTRY_SHEET.ev.label) + enForWords(ENTRY_SHEET.ev) : tx('New entry');
}
/** the step dots: one per step, lit up to the current one; none once saved or when this seat may not add entries */
function enDotsHTML() {
  if (ENTRY_SHEET.saved || ENTRY_SHEET.denied) return '';
  return enSteps()
    .map(function (item) {
      return '<i class="' + (item <= ENTRY_SHEET.step ? 'on' : '') + '"></i>';
    })
    .join('');
}
/** the body of the sheet when it is not a step: this seat may not add entries, the read failed (with Try again), or it is still reading; '' when it is a step */
function enStateHTML() {
  if (ENTRY_SHEET.denied) {
    return (
      '<div class="en-warn" data-testid="en-denied">' +
      esc(ENTRY_SHEET.deniedWhy ? tx(ENTRY_SHEET.deniedWhy) : tx('Only the owner and co-assists the owner has allowed can add entries. You can read everything.')) + '</div>'
    );
  }
  if (ENTRY_SHEET.err) {
    return (
      '<div class="en-bad" data-testid="en-err">' + esc(ENTRY_SHEET.err) +
      '<button data-cbsid="CMP009" type="button" data-testid="en-retry" onclick="enOpen()">' + esc(tx('Try again')) + '</button></div>'
    );
  }
  if (!ENTRY_SHEET.events) return '<div class="loadwrap"><span class="spin"></span> ' + esc(tx('Reading…')) + '</div>';
  return '';
}
/** paint the sheet for the current step: title, body, step dots and buttons */
function enPaint() {
  var body = document.getElementById('en_body'),
    acts = document.getElementById('en_acts'),
    dots = document.getElementById('en_dots');
  if (!body) return;
  enPaintTitle();
  dots.innerHTML = enDotsHTML();
  var state = enStateHTML();
  if (state) {
    body.innerHTML = state;
    acts.innerHTML = ENTRY_SHEET.denied ? '<button data-cbsid="CMP005" class="en-btn" onclick="enClose()">' + esc(tx('Close')) + '</button>' : '';
    return;
  }
  if (ENTRY_SHEET.saved) return enPaintSaved(body, acts);
  var heading = '<h3 data-testid="en-step-' + ENTRY_SHEET.step + '">' + esc(tx(enIsJournal() && ENTRY_SHEET.step === 3 ? 'Lines, date and paper' : enStepWord(ENTRY_SHEET.step))) + '</h3>';
  if (ENTRY_SHEET.step === 1) {
    body.innerHTML = heading + enGridHTML();
    acts.innerHTML = '<button data-cbsid="CMP003" class="en-btn" onclick="enClose()">' + esc(tx('Cancel')) + '</button>';
    return;
  }
  body.innerHTML = heading + (ENTRY_SHEET.step === 4 ? enPreviewHTML() : enFormHTML(ENTRY_SHEET.step));
  enActs();
}
/** the button row: Back / Next, and Save only when enCanSave says the server allowed it (step 4) */
function enActs() {
  var acts = document.getElementById('en_acts'),
    last = ENTRY_SHEET.step === 4,
    canSave = enCanSave();
  acts.innerHTML =
    ((typeof CBJournalSheet !== 'undefined' && CBJournalSheet.back()) || '<button data-cbsid="CMP006" data-cbmount="SCR022-U106" class="en-btn" data-testid="en-back" onclick="enBack()">‹ ' + esc(tx('Back')) + '</button>') + (last
      ? '<button data-cbsid="CMP001" class="en-btn pri" data-testid="en-save" id="en_save" onclick="enSave(this)"' + (canSave ? '' : ' disabled') + '>' + esc(tx(enActingAdviser() ? (CBBooksActing.posts() ? 'Post' : 'Prepare') : 'Save')) + '</button>'
      : '<button data-cbsid="SCR022-B01" class="en-btn pri" data-testid="en-next" id="en_next" onclick="enNext()"' + (enStepReady(ENTRY_SHEET.step) ? '' : ' disabled') + '>' +
        esc(tx('Next')) + ' ›</button>');
}
/* Save is on only when the SERVER said the journal balances and refused nothing — the page never works that out itself */
function enCanSave() {
  var pv = ENTRY_SHEET.pv;
  return !!(pv && pv.balanced === true && !(pv.refusals || []).length && !ENTRY_SHEET.pvBusy && !ENTRY_SHEET.saving);
}
/** step 1: the events the server offers, grouped, as a grid of buttons */
function enGridHTML() {
  var model = enGridModel();
  return (
    '<div class="en-bands">' + model.groups
    .map(function (item, index) {
      var tiles = model.by[item].concat(index === model.groups.length - 1 && model.last ? [model.last] : []);
      return (
        '<div class="en-band"><div class="en-sec">' + esc(item ? tx(item) : tx('Your own journal')) + '</div>' + '<div class="en-grid">' + tiles.map(enTileHTML).join('') + '</div></div>'
      );
    })
    .join('') + '</div>'
  );
}
/** one event tile of the step 1 grid: its icon and words, a press picks it */
function enTileHTML(entry) {
  return (
    '<button data-cbsid="SCR022-B02" type="button" class="en-tile" data-testid="en-event-' + esc(entry.id) + '" onclick="enPick(\'' + escJs(entry.id) +
    '\')"><span class="ic" aria-hidden="true">' + esc(entry.icon || '＋') + '</span><span>' + esc(tx(entry.label)) + '</span></button>'
  );
}
/** the events grouped by band (in the server's order), the free journal added when the server has none, and the journal tile held back to go LAST wherever the server listed it */
function enGridModel() {
  var groups = [],
    by = {};
  var addTo = function (group, entry) {
    if (!by[group]) {
      by[group] = [];
      groups.push(group);
    }
    by[group].push(entry);
  };
  ENTRY_SHEET.events.forEach(function (item) {
    addTo(item.group || '', item);
  });
  if (!ENTRY_SHEET.events.some(function (e) { return e.kind === 'journal'; })) addTo('', enJournalEv());
  var last = null;
  groups.forEach(function (item) {
    by[item] = by[item].filter(function (e) {
      if (e.kind === 'journal') {
        last = e;
        return false;
      }
      return true;
    });
  });
  return { groups: groups, by: by, last: last };
}
/* the free journal is the one tile the page may supply itself when the server's list has none: its fields are the CA's own (lines, date, paper, note) */
function enJournalEv() {
  return {
    id: 'journal',
    kind: 'journal',
    icon: '✍️',
    label: enJournalWords(),
    fields: [
      { key: 'lines', kind: 'lines', required: true },
      { key: 'narration', kind: 'text', required: true },
      { key: 'date', kind: 'date' }
    ]
  };
}
/** choose an event (or the free journal) and start its first step */
function enPick(id) {
  var event = ENTRY_SHEET.events.filter(function (e) {
    return e.id === id;
  })[0];
  if (!event && id === 'journal') event = enJournalEv();
  if (!event) return;
  ENTRY_SHEET.ev = event;
  ENTRY_SHEET.v = Object.assign({ date: bkToday() }, ENTRY_SHEET.pre || {});
  ENTRY_SHEET.pv = null;
  ENTRY_SHEET.dateRef = null;
  ENTRY_SHEET.photo = null;
  if (event.kind === 'journal')
    ENTRY_SHEET.lines = [
      { code: '', side: 'dr', amt: '' },
      { code: '', side: 'cr', amt: '' }
    ];
  /* R106: an event with item lines (a debit note) starts with one empty line */
  ENTRY_SHEET.items = (event.fields || []).some(function (field) {
    return field && field.kind === 'lines' && event.kind !== 'journal';
  })
    ? [enItemNew()]
    : [];
  ENTRY_SHEET.step = enSteps()[1];
  enPaint();
}
function enBack() {
  var o = enSteps(),
    i = o.indexOf(ENTRY_SHEET.step);
  ENTRY_SHEET.step = i > 0 ? o[i - 1] : 1;
  ENTRY_SHEET.pv = null;
  enPaint();
}
function enNext() {
  var o = enSteps(),
    i = o.indexOf(ENTRY_SHEET.step);
  if (!enStepReady(ENTRY_SHEET.step) || i < 0) return;
  ENTRY_SHEET.step = o[i + 1];
  enPaint();
  if (ENTRY_SHEET.step === 4) enPreview();
}
/* ── the fields ── */
/** the choices of one field as [{ v, l }]: the server's own list, its named pick, or the parties; [] for a field that is typed */
function enOptions(field) {
  /* R106: the server's `pick: 'supplier'` / `'customer'` (books-manual debit_note) is the party list of that side — the one /dues read, as kind party */
  if (field.kind === 'pick' && (field.pick === 'supplier' || field.pick === 'customer')) return enOptions({ kind: 'party', side: field.pick });
  const sentList = field.options && field.options.length; /* the choices came with the field itself */
  if (field.kind === 'pick' && field.pick !== 'ledger' && !sentList)
    return enServerPicks(field.pick);
  if (sentList)
    return field.options
      .map(function (item) {
        return typeof item === 'object' ? item : { v: item, l: tx((field.key === 'reason' ? EN_REASON : EN_MODE)[item] || item) };
      })
      .map(function (item) {
        return { v: item.v != null ? item.v : item.code, l: item.l || item.label || item.name || item.v };
      });
  return field.kind === 'party' ? enPartyOptions(field.side) : [];
}
/** the choices the server sent for a named pick, each by its role (else its code) */
const enServerPicks = (pick) => ((ENTRY_SHEET.picks || {})[pick] || []).map((item) => ({ v: item.role || item.code, l: item.name }));
/** the parties of one side (both when none is asked): the one /dues read the whole page shares (cap-books.js booksDuesLoad → BK.dues, party_id → party) */
function enPartyOptions(side) {
  return Object.values(BK.dues || {})
    .filter(function (party) {
      return !side || party.side === side;
    })
    .map(function (party) {
      return { v: party.party_id, l: bkPartyLabel(party.party_id, party.name) };
    });
}
/** a ledger the shop added itself (the chart carries no role on it) — the server still refuses one outside Loans and advances, in words */
function enShopLedger(code) {
  var a = (ENTRY_SHEET.accounts || []).filter(function (x) {
    return String(x.code) === String(code);
  })[0];
  return !!a && !a.role;
}
/** a ledger-account select built from the books accounts, banded and optionally limited to one group; testid (optional) is drawn on the select itself */
function enLedgerSelect(id, selectedCode, onch, onlyGroup, testid) {
  var bands = bkLtModel(ENTRY_SHEET.accounts || []),
    optionsHtml = '<option value="">' + esc(tx('Choose…')) + '</option>';
  bands.forEach(function (item) {
    var list = item.groups.filter(function (entry) {
      return !onlyGroup || entry.title === onlyGroup;
    });
    var inner = '',
      ownOnly = onlyGroup === 'Stock & advances';
    list.forEach(function (entry) {
      entry.accts.forEach(function (element) {
        if (ownOnly && !enShopLedger(element.code)) return;
        inner +=
          '<option value="' + esc(element.code) + '"' + (element.code === selectedCode ? ' selected' : '') + '>' + esc(element.code + ' · ' + element.name) + '</option>';
      });
    });
    if (inner) optionsHtml += '<optgroup label="' + esc(tx(item.title)) + '">' + inner + '</optgroup>';
  });
  return '<select data-cbsid="SCR022-S01"' + (testid ? ' data-testid="' + testid + '"' : '') + ' id="' + id + '" onchange="' + onch + '">' + optionsHtml + '</select>';
}
/** the shop's OWN cash and bank ledgers (the ones money moves between): [{ v, l }], v the ledger's payment mode when it has one, else its code (the server's contra takes either) */
function enOwnOptions() {
  var all = (ENTRY_SHEET.accounts || []).filter(function (a) {
      return !a.is_group && a.active !== false;
    }),
    homes = {};
  all.forEach(function (a) {
    if (/^(cash|bank|upi|card)$/.test(a.role || '')) homes[a.parent_code] = true;
  });
  return all
    .filter(function (a) {
      return /^(cash|bank|upi|card)$/.test(a.role || '') || homes[a.parent_code];
    })
    .map(function (a) {
      return { v: /^(cash|bank|upi|card)$/.test(a.role || '') ? a.role : String(a.code), l: a.name };
    });
}
/** F-27: the staff ledger field's own inline door — the same POST /accounts, under the advances group (a person's ledger the shop adds as it adds a savings account) */
var EN_DOOR = {
  ledger: { hint: 'Name, e.g. Ravi (staff advance)', open: 'Add a staff ledger' },
  other: { hint: 'Name, e.g. Savings account', open: 'Add a savings account' }
};
/** the group the shop's staff ledgers go under: the one the pack files advances in (Loans and advances) */
function enStaffParent() {
  var group = (ENTRY_SHEET.accounts || []).filter(function (a) {
    return a.is_group && /advances/.test(a.tally_group || '');
  })[0];
  return group ? group.code : undefined;
}
/** Move money: "Taken from" / "Put into" name the business's own accounts, with the one inline door to add a savings account (the same POST /accounts the chart uses) */
function enOwnField(k, lab, tid, v, on, select) {
  var door = EN_DOOR[k] || EN_DOOR.other,
    opened = ENTRY_SHEET.addOwn === k,
    box = k !== 'ledger' && typeof bankNewOn === 'function' && typeof bankNewDoor === 'function' && bankNewOn() ? bankNewDoor(k) /* "Add a bank account": the one window of the Bank page, when that part is on */ : opened
      ? '<span class="en-addown" data-testid="en-addown"><input data-cbsid="SCR022-I09" data-testid="en-addown-name" id="en_addown_name" maxlength="60" placeholder="' + esc(tx(door.hint)) + '" value="' + esc(ENTRY_SHEET.addOwnName || '') + '" oninput="ENTRY_SHEET.addOwnName=this.value"> <button data-cbsid="CMP007" type="button" class="en-btn pri" data-testid="en-addown-go" onclick="enOwnAdd(this.dataset.k)" data-k="' + esc(k) + '">' + esc(tx('Add account')) + '</button> <button data-cbsid="CMP003" type="button" class="en-btn" onclick="ENTRY_SHEET.addOwn=null;enPaint()">' + esc(tx('Cancel')) + '</button></span>' + (ENTRY_SHEET.addOwnErr ? '<span class="en-bad" role="alert">' + esc(ENTRY_SHEET.addOwnErr) + '</span>' : '')
      : '<button data-cbsid="CMP007" type="button" class="en-btn" data-testid="en-addown-open" data-k="' + esc(k) + '" onclick="ENTRY_SHEET.addOwn=this.dataset.k;ENTRY_SHEET.addOwnErr=&quot;&quot;;enPaint()">+ ' + esc(tx(door.open)) + '</button>';
  return '<label class="en-f"><span>' + esc(lab) + '</span>' + (select || enSelect(tid, enOwnOptions(), v, on)) + '</label>' + box;
}
/** add the account under the shop's bank group, read the accounts again, and put it in the field that asked */
async function enOwnAdd(k) {
  var name = String(ENTRY_SHEET.addOwnName || '').trim(),
    parent = enOwnParent(k);
  if (!name) {
    ENTRY_SHEET.addOwnErr = tx('Type a name');
    return enPaint();
  }
  try {
    var made = await api('booksAccountAdd', { body: { name: name, parent_code: parent } });
    var again = await api('booksAccounts');
    ENTRY_SHEET.accounts = (again && again.accounts) || ENTRY_SHEET.accounts;
    ENTRY_SHEET.v[k] = String((made && made.account && made.account.code) || '');
    ENTRY_SHEET.pv = null;
    ENTRY_SHEET.addOwn = null;
    ENTRY_SHEET.addOwnName = '';
    ENTRY_SHEET.addOwnErr = '';
  } catch (e) {
    ENTRY_SHEET.addOwnErr = bkWhy(e, tx('Could not add it'));
  }
  enPaint();
}
/** the group a new own account goes under: the staff advances group for a staff ledger, else the shop's bank group */
function enOwnParent(k) {
  var main = (ENTRY_SHEET.accounts || []).filter(function (a) {
    return a.role === 'bank';
  })[0];
  return k === 'ledger' ? enStaffParent() : main ? main.parent_code : undefined;
}
/** F-10: the supplier's open bills — the ONE read the pay popup uses (booksPayPreview's proposal), kept per supplier */
async function enBillsLoad(partyId) {
  if (!partyId || (ENTRY_SHEET.bills || {})[partyId]) return enPaint();
  ENTRY_SHEET.bills = ENTRY_SHEET.bills || {};
  try {
    var reply = await api('booksPayPreview', { body: { party_id: partyId, direction: 'out', amount_minor: 1, currency: bkCur(), allocate: 'none' } });
    ENTRY_SHEET.bills[partyId] = (reply && reply.proposal) || [];
  } catch (e) {
    bkFailedRead('entry bills', e, tx("Could not read this supplier's open bills."), {});
    ENTRY_SHEET.bills[partyId] = [];
  }
  enPaint();
}
/** F-10: "Which bill" as that supplier's open bills (number, open amount); null while none are known, so the free text stays as the way in */
function enBillOptions(partyId) {
  var rows = ((ENTRY_SHEET.bills || {})[partyId] || []).filter(function (x) {
    return x.against_ref;
  });
  if (!rows.length) return null;
  return rows.map(function (x) {
    return { v: x.against_ref, l: bkBillNo(x.bill_no, x.against_ref, x.due_date) + ' · ' + txf('{amt} open', { amt: bkMoney(x.open_minor, bkCur()) }) };
  });
}
/** the paid-by choices when the form carries none: UPI only where the shop's pack has it (F-33) */
function enPaidByFallback() {
  return [{ v: 'cash', l: tx('Cash') }, { v: 'bank', l: tx('Bank') }].concat(payHasUpi() ? [{ v: 'upi', l: tx('UPI') }] : [], [{ v: 'cheque', l: tx('Cheque') }]);
}
/** the select-type fields: a ledger pick, a pick list, the supplier's bills (F-10), a ledger; '' for any other kind */
function enPickHTML(f, lab, tid, v, on) {
  var label = function (inner) {
    return '<label class="en-f"><span>' + esc(lab) + '</span>' + inner + '</label>';
  };
  if (f.kind === 'pick' && f.pick === 'ledger') return enOwnField(f.key, lab, tid, v, on, enLedgerSelect(tid, v, on, 'Stock & advances', tid));
  if (f.kind === 'pick') return label(enSelect(tid, enOptions(f), v, on));
  var bills = f.key === 'against_ref' && f.kind === 'text' && enBillOptions(ENTRY_SHEET.v.supplier);
  if (bills) return label(enSelect(tid, bills, v, on));
  return f.kind === 'ledger' ? label(enLedgerSelect(tid, v, on, undefined, tid)) : '';
}
/** the HTML of one field of the current step, by its kind (date, amount, party, ledger, lines, photo, narration…) */
function enFieldHTML(field) { /* unsaved-popup-in: public/app/cap-entry.js::enShowDialog (this field sits in the entry sheet, a native dialog[data-pop] whose Esc, X, Back and reload ask through sheet-dialog.js) */
  var key = field.key,
    value = enValueOf(key),
    label = enFieldLabel(field),
    testId = 'en-f-' + key;
  var wrap = function (inner) {
    return '<label class="en-f"><span>' + esc(label) + '</span>' + inner + '</label>';
  };
  var on = "enSet('" + escJs(key) + "',this.value)";
  if (ENTRY_SHEET.ev && ENTRY_SHEET.ev.kind === 'contra' && (key === 'from' || key === 'to')) return enOwnField(key, label, testId, value, on);
  var picked = enPickHTML(field, label, testId, value, on);
  if (picked) return picked;
  return enFieldChoiceHTML(field, testId, value, on, wrap) || enFieldOtherHTML(field, testId, value, on, wrap);
}
/** a party, asset class, loan or choice field: a select of the options, else a plain box */
function enChoiceFieldHTML(field, tid, value, on, wrap) {
  var choices = enOptions(field);
  return choices.length ? wrap(enSelect(tid, choices, value, on)) : wrap('<input data-cbsid="SCR022-I01" data-testid="' + tid + '" value="' + esc(value) + '" oninput="' + on + '">');
}
/** the bank field: the server's options as a select, else the books' own cash and bank ledgers */
function enBankFieldHTML(field, tid, value, on) {
  return (
    '<label class="en-f"><span>' + esc(enFieldLabel(field)) + '</span>' +
    (enOptions(field).length ? enSelect(tid, enOptions(field), value, on) : enLedgerSelect(tid, value, on, 'Cash & bank', tid)) +
    '</label>'
  );
}
/** the bank, party-like, amount, date and paid-by fields; '' for any other kind */
function enFieldChoiceHTML(field, tid, value, on, wrap) {
  if (field.kind === 'bank') return enBankFieldHTML(field, tid, value, on);
  if (field.kind === 'party' || field.kind === 'asset_class' || field.kind === 'loan' || field.kind === 'choice') return enChoiceFieldHTML(field, tid, value, on, wrap);
  if (field.kind === 'amount') return wrap(bkMoneyInput({ id: tid, text: value == null ? '' : String(value), on: on, extra: 'onchange="enCheckDate()"' }));
  if (field.kind === 'date') return wrap(enDateInputHTML(tid, value)) + '<div id="en_dateref">' + enRefusalHTML(ENTRY_SHEET.dateRef) + '</div>';
  if (field.kind === 'paid_by') return enPaidByField(field, tid, value, wrap);
  return '';
}
/** the date box of a form: its value, and a pick re-checks the date against the server (a locked month is refused) */
function enDateInputHTML(tid, value) { /* unsaved-blur-ok: books-entry-sheet */
  return '<input data-cbsid="SCR022-I02" data-testid="' + tid + '" type="date" data-cbdate value="' + esc(value) + '" onchange="enSet(\'date\',this.value);enCheckDate()">';
}
/** the typed, photo, lines and plain-text fields (the last is the default for any other kind) */
function enFieldOtherHTML(field, testid, value, on, wrap) {
  if (field.kind === 'paste' || field.kind === 'day') return enTypedField(field, testid, value, on, wrap);
  if (field.kind === 'photo') {
    return (
      wrap('<input data-cbsid="SCR022-I05" data-testid="' + testid + '" type="file" accept="image/*,application/pdf" onchange="enPhoto(this)">') +
      (ENTRY_SHEET.photo ? '<div class="en-why" data-testid="en-photo-name">📎 ' + esc(ENTRY_SHEET.photo.name) + '</div>' : '')
    );
  }
  if (field.kind === 'lines') return enLinesField();
  return wrap('<input data-cbsid="SCR022-I06" data-testid="' + testid + '" value="' + esc(value) + '" oninput="' + on + '">');
}
/** a plain select from a list of options with the current value chosen */
function enSelect(id, opts, chosen, onch) {
  return (
    '<select data-cbsid="SCR022-S02" data-testid="' +
    id +
    '" onchange="' +
    onch +
    '"><option value="">' +
    esc(tx('Choose…')) +
    '</option>' +
    opts
      .map(function (item) {
        return '<option value="' + esc(item.v) + '"' + (String(item.v) === String(chosen) ? ' selected' : '') + '>' + esc(item.l) + '</option>';
      })
      .join('') +
    '</select>'
  );
}
function enFormHTML(step) {
  var fields = enFields(step).map(enFieldHTML).join(''), around = typeof CBJournalSheet !== 'undefined' && CBJournalSheet.around;
  return (around ? around(fields) : fields) || '<div class="en-why">' + esc(tx('Nothing to ask here')) + '</div>';
}
function enSet(k, v) {
  ENTRY_SHEET.v[k] = v;
  ENTRY_SHEET.pv = null;
  if (k === 'supplier') {
    ENTRY_SHEET.v.against_ref = '';
    enBillsLoad(v);
  }
  var node = document.getElementById('en_next');
  if (node) node.disabled = !enStepReady(ENTRY_SHEET.step);
}
function enPaintKeep() {
  enPaint();
}
/** true when every required field of the step has a value */
function enStepReady(step) {
  return enFields(step).every(enFieldReady);
}
/** a field the step can be left without: not required, a photo, a narration, or a document number (a REQUIRED doc number still counts) */
function enFieldOptional(item) {
  return item.required === false || item.kind === 'photo' || item.kind === 'narration' || item.kind === 'doc_no';
}
/** true when one field of the step has what it needs (a date not refused, lines complete, an amount typed, paid-by with its cheque number…) */
function enFieldReady(item) {
  if (item.kind === 'date') return !!ENTRY_SHEET.v.date && !(ENTRY_SHEET.dateRef && ENTRY_SHEET.dateRef.length);
  if (enFieldOptional(item)) return !(item.kind === 'doc_no' && item.required);
  if (item.kind === 'lines') return enLinesReady();
  return enFieldValueReady(item);
}
/** an amount is typed, paid-by is picked (with its cheque number for a cheque), or any other value is not blank */
function enFieldValueReady(item) {
  if (item.kind === 'amount') return String(ENTRY_SHEET.v[item.key] || '').trim() !== '';
  if (item.kind === 'paid_by') return !!ENTRY_SHEET.v.paid_by && (ENTRY_SHEET.v.paid_by !== 'cheque' || !!ENTRY_SHEET.v.cheque_no);
  return String(ENTRY_SHEET.v[item.key] == null ? '' : ENTRY_SHEET.v[item.key]).trim() !== '';
}
/** read the chosen paper photo into ENTRY_SHEET.photo (or clear it) */
function enPhoto(input) {
  var file = input.files && input.files[0];
  if (!file) {
    ENTRY_SHEET.photo = null;
    return;
  }
  if (file.size > 6 * 1024 * 1024) {
    toast(file.name + ' ' + tx('is over 6MB — skipped.'));
    input.value = '';
    return;
  }
  var reader = new FileReader();
  reader.onload = function () {
    ENTRY_SHEET.photo = { name: file.name, type: file.type, data: String(reader.result) };
    enPaint();
  };
  reader.readAsDataURL(file);
}
/* ── R106: the ITEM lines of a non-journal event (a debit note: what differs, how many, the rate difference per unit, its tax %) — typed as data, taxed and
   composed by the server (books-manual debit_note → taxedInvoice); the page adds nothing up ── */
function enIsJournal() {
  return !!(ENTRY_SHEET.ev && ENTRY_SHEET.ev.kind === 'journal');
}
/** the lines field as this event lays it out: a journal's ledger lines, else item lines */
function enLinesField() {
  return enIsJournal() ? enLinesHTML() : enItemLinesHTML();
}
/** the lines are complete: a journal's two or more ledger lines with amounts; an item list with every line named, counted and rated */
function enLinesReady() {
  if (!enIsJournal()) return ENTRY_SHEET.items.length >= 1 && ENTRY_SHEET.items.every(enItemFilled);
  return (
    ENTRY_SHEET.lines.length >= 2 &&
    ENTRY_SHEET.lines.every(function (entry) {
      return entry.code && String(entry.amt).trim() !== '';
    })
  );
}
function enItemNew() {
  return { name: '', qty: '', unit_price: '', gst_rate: '' };
}
/** a typed item line is complete when it is named and its quantity and rate are numbers */
function enItemFilled(item) {
  return String(item.name || '').trim() !== '' && isFinite(Number(item.qty)) && String(item.qty).trim() !== '' && isFinite(Number(item.unit_price)) && String(item.unit_price).trim() !== '';
}
/** the item lines as a form: one row per line (item · qty · rate difference · tax %), Remove on each, Add a line below */
function enItemLinesHTML() { /* unsaved-popup-in: public/app/cap-entry.js::enShowDialog (these lines sit in the entry sheet, a native dialog[data-pop] whose Esc, X, Back and reload ask through sheet-dialog.js) */
  var cell = function (index, key, kind) {
    return '<input data-cbsid="SCR022-I07" data-testid="en-item-' + key + '-' + index + '" ' + kind + ' placeholder="' + esc(tx(EN_ITEM[key])) + '" value="' + esc(String(ENTRY_SHEET.items[index][key] == null ? '' : ENTRY_SHEET.items[index][key])) + '" oninput="enItem(' + index + ",'" + key + '\',this.value)">';
  };
  return (
    '<div class="en-sec">' +
    esc(tx('What differs')) +
    '</div>' +
    ENTRY_SHEET.items
      .map(function (item, index) {
        return (
          '<div class="en-ln en-item" data-testid="en-item-' + index + '">' +
          cell(index, 'name', 'type="text" autocomplete="off"') +
          cell(index, 'qty', 'type="text" inputmode="decimal" autocomplete="off"') +
          cell(index, 'unit_price', 'type="text" inputmode="decimal" autocomplete="off"') +
          cell(index, 'gst_rate', 'type="text" inputmode="decimal" autocomplete="off"') +
          '<button data-cbsid="CMP008" type="button" class="en-btn" style="padding:0" aria-label="' + esc(tx('Remove')) + '" data-testid="en-item-del-' + index + '" onclick="enItemDel(' + index + ')"' + (ENTRY_SHEET.items.length <= 1 ? ' disabled' : '') + '>✕</button></div>'
        );
      })
      .join('') +
    '<button data-cbsid="SCR022-B04" type="button" class="en-btn" data-testid="en-item-add" onclick="enItemAdd()">＋ ' +
    esc(tx('Add a line')) +
    '</button>'
  );
}
function enItem(index, key, value) {
  ENTRY_SHEET.items[index][key] = value;
  ENTRY_SHEET.pv = null;
  var node = document.getElementById('en_next');
  if (node) node.disabled = !enStepReady(ENTRY_SHEET.step);
}
function enItemAdd() {
  ENTRY_SHEET.items.push(enItemNew());
  enPaint();
}
function enItemDel(index) {
  if (ENTRY_SHEET.items.length > 1) ENTRY_SHEET.items.splice(index, 1);
  enPaint();
}
/** the item lines as the server takes them (books-manual debit_note: name · qty · unit_price · gst_rate, the chit line's own shape) */
function enItemsBody() {
  return ENTRY_SHEET.items.map(function (item) {
    return { name: String(item.name || '').trim(), qty: Number(item.qty), unit_price: Number(item.unit_price), gst_rate: String(item.gst_rate).trim() === '' ? 0 : Number(item.gst_rate) };
  });
}
/** one journal line of the preview: account, side, amount, and the rule that placed it */
function enLineHTML(line, currency) {
  var rate = line.rate != null && line.rate !== '' ? ' ' + esc(String(line.rate)) + '%' : '';
  return (
    '<div data-testid="en-pline-' +
    esc(line.code) +
    '">' +
    CBList.nextRow(
      [
        '<span class="mono">' + esc(line.code) + '</span> ' + esc(line.name) + rate + (line.party_name ? ' · ' + esc(line.party_name) : ''),
        line.dr_minor ? esc(bkMoney(line.dr_minor, currency)) : '',
        line.cr_minor ? esc(bkMoney(line.cr_minor, currency)) : ''
      ],
      [110, 110]
    ) +
    '<div class="en-why" data-testid="en-prule-' +
    esc(line.code) +
    '"><span class="en-chip" data-testid="en-ptype-' +
    esc(line.code) +
    '">' +
    esc(tx(line.type || '')) +
    '</span> ' +
    esc(line.rule || '') +
    '</div></div>'
  );
}
/* WX-R2R: a refused entry with no lines has no two sides — the refusal (with its fix) is the one thing said; "do not match" sent the owner to the amounts when the DATE was the fix */
/** the verdict beside the voucher: both sides match, nothing (a refusal says it), or the two sides do not match */
function enBalanceHTML(preview) {
  if (preview.balanced === true) return '<span class="en-ok" data-testid="en-balanced">✓ ' + esc(tx('Both sides match')) + '</span>';
  if ((preview.refusals || []).length && !(preview.lines || []).length) return '';
  return '<b data-testid="en-unbalanced" style="color:var(--red-i,#8E3517)">' + esc(tx('The two sides do not match')) + '</b>';
}
/** step 4: the server's journal preview, its voucher, balanced or not, and its warnings */
function enPreviewHTML() {
  var preview = ENTRY_SHEET.pv;
  if (!preview) return '<div class="loadwrap"><span class="spin"></span> ' + esc(tx('Checking…')) + '</div>';
  var currency = preview.currency,
    voucher = preview.voucher || {};
  var grey = 'color:var(--grey);font-size:var(--fs-1);text-transform:uppercase';
  return (
    '<div style="margin-bottom:8px"><span class="en-chip" data-testid="en-voucher">' +
    esc((voucher.series || 'MJ') + (voucher.kind ? ' · ' + tx(voucher.kind) : '')) +
    '</span> ' +
    enBalanceHTML(preview) +
    '</div>' +
    enRefusalHTML(preview.refusals, 'refusals') +
    enWarnHTML(preview.warnings) +
    '<div style="' +
    grey +
    '">' +
    CBList.nextRow([esc(tx('Code')) + ' · ' + esc(tx('Ledger')), esc(tx('Debit')), esc(tx('Credit'))], [110, 110]) +
    '</div>' +
    (preview.lines || [])
      .map(function (item) {
        return enLineHTML(item, currency);
      })
      .join('') +
    (preview.narration ? '<div class="en-why" style="border:0;margin-top:8px">' + esc(preview.narration) + '</div>' : '')
  );
}
/* ── save: one tap, one record ── */
async function enSave(btn) {
  if (!enCanSave() || !ENTRY_SHEET.ev) return;
  await bkOnce('entry-save', btn, async function () {
    var doubled = enDoubledAsk(); /* a supplier's number used twice is asked before it is saved; No leaves the sheet as it is */
    if (doubled && typeof CBAction !== 'undefined' && (await CBAction.ask(doubled)) !== true) return;
    /* R106: a money promise asks first, INSIDE the busy guard (a second press while the question is open is dropped — the R102b lesson) */
    var question = enAskWords() || (enActingAdviser() && CBBooksActing.posts() ? CBBooksActing.postAsk(ENTRY_SHEET.pv) : null);
    if (question && typeof CBAction !== 'undefined' && (await CBAction.ask(question)) !== true) return;
    await enSaveWrite();
  });
}
/** the one write: POST /events with the sheet's client_ref; then the Saved screen, the Day book and the opener are told — a refusal shows under the preview */
async function enSaveWrite() {
  ENTRY_SHEET.saving = true;
  var body = enBody(), paper = enIsJournal() && typeof CBJournalMore !== 'undefined' ? CBJournalMore.taken() : null;
  if (ENTRY_SHEET.photo) body.attachment = ENTRY_SHEET.photo;
  try {
    var reply = enActingAdviser() ? await CBBooksActing.prepareJournal(api, tx, body, bkToday().slice(0, 7)) : await api('booksEventPost', { body: body });
    ENTRY_SHEET.saved = reply || {}; ENTRY_SHEET.saving = false; ENTRY_SHEET.ref = null;
    enSavedFollowUp();
    if (paper) CBJournalMore.send(paper, ENTRY_SHEET.saved.entry_id);
    enPaint();
  } catch (e) {
    ENTRY_SHEET.saving = false;
    ENTRY_SHEET.pv = Object.assign({}, ENTRY_SHEET.pv, {
      refusals: [{ code: 'SAVE', message: bkWhy(e, tx('Could not save this entry')), fix: { label: tx('Try again'), retry: true } }]
    });
    enPaint2();
  }
}
/** SHOPBK-B: the owner asked to OK entries first: the server answered 202 with the held entry, nothing is in the books yet, so the Day book and the opener are not told of an entry; the to-do count is read again (best effort: the sheet says Sent to the owner either way) */
function enSavedHeld(saved) {
  saved.held = true;
  if (typeof bkHealthLoad === 'function') bkHealthLoad().catch(function (failure) { if (typeof cbQuiet === 'function') cbQuiet('entry held: the to-do count was not refreshed', failure); });
}
/** this sheet is open on a page acting for a store as the adviser: Save PREPARES, or POSTS under the grant's adviser_posts (CBBooksActing is loaded only by the pages that act) */
function enForWords(ev) { return ev.kind === 'journal' && typeof CBBooksActing !== 'undefined' && CBBooksActing.isFirm() ? ' · ' + CBBooksActing.booksName() : ''; } /* a firm writing in a client's books is told whose (books-acting's booksName) */
function enJournalWords() { return typeof CBBooksActing !== 'undefined' ? CBBooksActing.journalWords() : 'Write a journal'; }
function enActingAdviser() { return typeof CBBooksActing !== 'undefined' && CBBooksActing.isAdviser(); }
/** after a save: the to-do count is read again (a failure is logged) and an open Day book is read again */
function enSavedRefresh() {
  if (typeof bkHealthLoad === 'function') bkHealthLoad().catch(function (failure) { cbQuiet('entry saved: the to-do count was not refreshed', failure); });
  if (typeof BK !== 'undefined' && BK.tab === 'daybook' && typeof bkTab === 'function') bkTab('daybook', true);
}
/** after a save: the Day book, the Books to-do and the opener (R106: Payables) are told — a painter that fails is logged, the save stands */
function enSavedTell(saved) {
  try {
    if (typeof BK !== 'undefined' && BK.onEntrySaved) BK.onEntrySaved(saved);
    if (ENTRY_SHEET.after) ENTRY_SHEET.after(saved);
    enSavedRefresh();
  } catch (e) {
    if (typeof cblog === 'function') cblog('error', 'entry saved, a painter failed: ' + ((e && e.message) || e));
  }
}
/** SHOPBK-B: the screen after a Bookkeeper's Save while the owner OKs entries first: said plainly, with what was sent and its amount (the server's, in its currency); no entry number, because there is none yet */
function enPaintHeld(body, acts) {
  var saved = ENTRY_SHEET.saved;
  body.innerHTML =
    '<h3 data-testid="en-held"><span class="en-ok">✓</span> ' + esc(tx('Sent to the owner for OK')) + '</h3>' +
    (saved.total_minor != null ? '<div data-testid="en-held-total" class="en-chip">' + esc(bkMoney(saved.total_minor, saved.currency)) + '</div>' : '') +
    '<div class="en-why" style="border:0;margin-top:10px">' + esc(tx('Not in the books until the owner accepts.')) + '</div>';
  acts.innerHTML = '<button data-cbsid="CMP004" class="en-btn pri" data-testid="en-done" onclick="enClose()">' + esc(tx('Done')) + '</button>';
}
/** the "Saved" screen after a successful save, with its entry number and the next actions */
function enPaintSaved(body, acts) {
  if (ENTRY_SHEET.saved.held) return enPaintHeld(body, acts);
  if (ENTRY_SHEET.saved.prepared) return CBBooksActing.paintPrepared(body, acts, ENTRY_SHEET.saved, tx, esc);
  var saved = ENTRY_SHEET.saved,
    no = saved.entry_no || saved.no || '';
  body.innerHTML =
    '<h3 data-testid="en-saved"><span class="en-ok">✓</span> ' +
    esc(tx('Saved')) +
    '</h3><div data-testid="en-saved-no" class="en-chip">' +
    esc(no) +
    '</div>' + '<div class="en-why" style="border:0;margin-top:10px">' +
    esc(tx('It is now in the Day book, Ledgers and Trial balance.')) +
    '</div>' + (saved.note ? '<div class="en-why" data-testid="en-saved-note">' + esc(saved.note) + '</div>' : ''); /* what the server says about this posting, e.g. why a note took no tax off the supplier */
  acts.innerHTML =
    '<button data-cbsid="SCR022-B07" class="en-btn" data-testid="en-reverse-now" onclick="enReverse(\'' +
    escJs(saved.entry_id || saved.id || '') +
    "','" +
    escJs(no) +
    '\',true)">↩ ' +
    esc(tx('Reverse this entry')) +
    '</button>' + '<button data-cbsid="CMP004" class="en-btn pri" data-testid="en-done" onclick="enClose()">' +
    esc(tx('Done')) +
    '</button>';
}
/* ── Reverse this entry: a plain confirm, then the mirror entry (insert-only) ── */
/** SHOPBK-B: the owner asked to OK entries first, so a Bookkeeper's Reverse answers 202 with the held reversal: nothing is reversed yet, the sheet says it was sent and the Day book is not repainted. true = held (the caller stops) */
function enReverseHeld(reply, fromSheet) {
  if (!(reply && reply.state === 'waiting_accept' && reply.action_id && !reply.entry_no)) return false;
  toast(tx('Sent to the owner for OK'));
  if (fromSheet) enClose();
  if (typeof bkHealthLoad === 'function') bkHealthLoad().catch(function (failure) { if (typeof cbQuiet === 'function') cbQuiet('reversal held: the to-do count was not refreshed', failure); });
  return true;
}
/**
 * ⭐ THE ONE REVERSE (M29): the confirm asks the REASON (the API wants one with every reversal), posts the mirror entry and tells the caller
 * what came back — `done(r, why)` — so a statement row repaints itself (cap-books.js bkReverseLine) without a Day book read. The answer's
 * `words` name the bills reopened ("Reversed PY/… by MJ/…. Reopened 2 bills (…)"); they are the API's, never composed here.
 * The confirm sheet is removed before onOk runs; the confirm helper rr the sheet first and hands the typed reason to onOk(values) (cbDialogValues, key = the field id en_reason).
 */
/** the Reverse question's body: what happens to the entry, and the Reason box (the confirm hands the typed reason to onOk as values.en_reason) */
function enReverseBody(no) {
  const note = esc(txf('{no} stays as it is. A new entry that cancels it is added, on the same date or, if that month is locked, on the next open day.', { no: no || '' })), label = esc(tx('Reason'));
  return note + '<input data-cbsid="SCR022-I08" class="inp" id="en_reason" data-testid="en-reason" placeholder="' + label + '" aria-label="' + label + '" maxlength="120" style="margin-top:8px">';
}
/** the Day book repainted after a reversal (M175): its two rows from the answer; a whole-book read only when it cannot */
function enDaybookRepaint(id, reply) {
  if (typeof BK === 'undefined' || BK.tab !== 'daybook') return;
  if (typeof bkDvReversed === 'function' && bkDvReversed(id, reply)) return;
  bkTab('daybook', true);
}
/** the words after a reversal went through (the API's own, else the new entry's number), the sheet closed, the caller told, the Day book repainted */
function enReversed(id, reply, why, fromSheet, done) {
  toast((reply && reply.words) || txf('Reversed — new entry {no}', { no: (reply && (reply.entry_no || reply.no)) || '' }));
  if (fromSheet) enClose();
  if (typeof done === 'function') done(reply, why);
  if (typeof bankEntryFreed === 'function') bankEntryFreed(id, reply); /* ONE logic: a reversal pressed anywhere frees its bank line the way the bank row's Undo does (cap-bank-line-undo.js) */
  enDaybookRepaint(id, reply);
}
/** the reversal sent with the reason the person typed (once per press: bkOnce) */
function enReverseSend(id, reason, fromSheet, done) {
  bkOnce('rev-' + id, null, async function () {
    ENTRY_SHEET.rev[id] = ENTRY_SHEET.rev[id] || bkRef();
    try {
      var reply = await api('booksReverse', { params: { id: id }, body: { client_ref: ENTRY_SHEET.rev[id], reason: reason } });
      delete ENTRY_SHEET.rev[id];
      if (enReverseHeld(reply, fromSheet)) return;
      enReversed(id, reply, reason, fromSheet, done);
    } catch (failure) {
      toast(bkWhy(failure, tx('Could not reverse this entry')));
    }
  });
}
/** the Reverse press: the question with its Reason box; a blank reason is refused in words and the question opens again, a typed one is sent (enReverseSend) */
function enReverse(id, no, fromSheet, done) { /* unsaved-popup-in: public/app/cb-words.js::CBConfirm (CBAction.run({confirm}) asks through it on these pages; the reason sits in the Reverse confirm, a dialog[data-pop]; sheet-dialog.js holds its Esc, X, backdrop, Back and reload while the reason is typed) */
  if (!id) return;
  confirmAsk(tx('Reverse this entry?'), enReverseBody(no), tx('Reverse'), function (values) {
    var why = String(values.en_reason || '').trim();
    if (!why) { toast(tx('Say why you are reversing it: a reversal needs a reason.')); return enReverse(id, no, fromSheet, done); } /* BANK-UNDO-1: the page never fills in a reason nobody typed (the server refuses an empty one) */
    enReverseSend(id, why, fromSheet, done);
  }, true);
}
