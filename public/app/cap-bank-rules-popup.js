/* app/cap-bank-rules-popup.js — BANK RULES: the popup a rule is changed, made or tried in, and the ledger opened over it (the owner 31 Dec 2026: "can we bring the change rule as a popup, right hand side seems to be very congested").
 * OWNS      bkpOpen / bkpTry / bkpClose / bkpShut (the one popup of the rules page) · bkpMoved (has the rule been changed) · bkwLedger (the chosen ledger's T account over the rule)
 * CALLED BY cap-bank-rules-page.js (bkpNew, bkpEdit, "Try me") · cap-bank-written-rules.js (bkwShut after a save; the "See the ledger" press)
 * FLOW      a press ──▶ ui.dialog (head and foot stand, the middle scrolls) ──▶ the same form a bank line opens ──▶ Save, Cancel, Esc, x, Back and a reload ask first when the rule was changed (sheet-dialog.js, one question for every popup)
 * ⭐ NOTHING SECOND: the form is bkwFieldsHtml, the T account is the Ledgers page's bkTPaint, the large view is CBLedgerWindow.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS029
 * OWNER     cb-finance
 * RISK      ui (the entry a rule posts is the server's)
 */
'use strict';

/** the rule in words stands under the title, on its own line */
const BKP_STYLE = '<style>#acc_sheet .mhd:has(~ .mbody[data-testid="bkp-pop"]){flex-wrap:wrap;row-gap:2px}#acc_sheet .mhd:has(~ .mbody[data-testid="bkp-pop"])>.t{flex:1 1 100%}' +
  '#acc_sheet .mfoot>#bkw_there{flex:1 1 100%;max-height:34vh;overflow:auto}#acc_sheet .mfoot>#bkw_there:empty{display:none}#bkw_ledger_pop.sheet.wide{width:min(900px,98vw);height:fit-content;max-height:94vh}#bkw_ledger_pop .mbody{display:block;overflow:auto}#bkw_ledger_pop .bkw-more{margin-top:10px;font-size:14px}#bkw_ledger_pop summary{cursor:pointer;font-weight:600;min-height:32px}#bkw_ledger_pop .lrt-row{cursor:default}' +
  '.bkw[data-try]{display:flex;flex-direction:column}.bkw[data-try]>#bkw_try{order:-1}.bkw[data-try] #bkw_try>h3{font-size:0}.bkw[data-try] #bkw_try>h3 .pe-note{font-size:12px}</style>';
/** what the rule's boxes hold; what is typed to try the rule is no change to it */
const bkpTyped = (sheet) => Array.from(sheet.querySelectorAll('.bkw input, .bkw select')).filter((box) => !box.closest('#bkw_try')).map((box) => (box.type === 'checkbox' || box.type === 'radio' ? box.checked : box.value)).join('|');
/** the popup, while it is the rules page's own that stands on the screen */
function bkpPop() {
  const sheet = document.getElementById('acc_sheet');
  return sheet && sheet.open && sheet.querySelector('[data-testid="bkp-pop"]') ? sheet : null;
}
function bkpMoved() {
  const sheet = bkpPop();
  return !!sheet && RULES_UI.was !== null && bkpTyped(sheet) !== RULES_UI.was;
}
/** the popup: title and the rule in words stand at the top, the presses at the foot */
function bkpPopup(shows, what, others, main) {
  const cancel = '<button data-cbsid="CMP003" type="button" class="btn" data-close data-testid="bkp-cancel" onclick="bkpShut()">' + esc(tx('Cancel')) + '</button>';
  ui.dialog({ pop: 'POP234', mount: 'BKS029-U02', titleText: what.title, subText: what.name || undefined, testid: 'bkp-pop', wide: true, body: BKP_STYLE + what.body, footerHtml: others + cancel + main });
  const sheet = document.getElementById('acc_sheet');
  RULES_UI.shows = shows;
  RULES_UI.was = bkpTyped(sheet);
  if (window.CBUnsaved) CBUnsaved.form({ key: 'bkp-pop', dirty: bkpMoved });
  sheet._cbMoved = bkpMoved; /* the dropdowns keep their choice in a hidden box, which only the form itself can judge */
  sheet.addEventListener('close', bkpGone);
  bkpThereBeside(sheet);
  const form = sheet.querySelector('.bkw'); /* every change in the popup says again what the typed line does */
  ['input', 'change'].forEach((kind) => form && form.addEventListener(kind, (event) => { if (!event.target.closest('#bkw_try')) bkwTryPaint(); }));
  bkwTryPaint();
  bkpMarkLine(shows);
}
/** what stands against the rule is said at the foot, beside Save, where it needs no scrolling */
function bkpThereBeside(sheet) {
  const there = sheet.querySelector('#bkw_there'), foot = sheet.querySelector('.mfoot');
  if (there && foot) foot.prepend(there);
}
/** the foot grew: the middle begins on a whole line, never half of one under the head */
function bkpWholeTop() {
  requestAnimationFrame(() => {
    const body = document.querySelector('#acc_sheet[open] [data-testid="bkp-pop"]');
    if (!body) return;
    const top = body.getBoundingClientRect().top;
    const cut = Array.from(body.querySelectorAll('h3, h4, tr, p, .bkw-row')).map((one) => one.getBoundingClientRect()).filter((box) => box.height && box.top < top && box.bottom > top)[0];
    if (cut) body.scrollTop -= top - cut.top; /* sum-ok: pixels, no money */
  });
}
/** the popup is gone, however it was closed */
function bkpGone() {
  const sheet = document.getElementById('acc_sheet');
  if (sheet.open) return; /* opened again meanwhile: this is the earlier one's late word */
  sheet.removeEventListener('close', bkpGone);
  delete sheet._cbMoved;
  RULES_UI.was = null;
  RULES_UI.shows = '';
}
/** make or change a rule: the same fields as the window a bank line opens */
function bkpOpen(title, line, kept) {
  if (bkpMoved() && window.CBUnsaved) return CBUnsaved.leave(() => { RULES_UI.was = null; bkpOpen(title, line, kept); }); /* "Open that rule" over typed words is asked about first */
  WRITTEN.line = line;
  const save = '<button data-cbsid="BKS029-B01" type="button" class="btn pri" data-testid="bkw-save" onclick="bkwSave()">' + esc(tx('Save the rule')) + '</button>';
  const trying = BKP_TRY.on;
  bkpPopup(kept ? kept.id : '', { title: trying ? tx('Try the rule') : title, name: kept ? bkwWhenWords(kept.when) : '', body: '<div class="bkw"' + (trying ? ' data-try' : '') + '>' + bkwFieldsHtml(line, kept) + '</div>' }, bkpFormPresses(kept), save);
  bkwShown();
}
const BKP_TRY = { on: false };
/** "Try me": the rule's popup with the try part in view and the cursor in "Your own line"; a line with no form of its own gets the try part alone */
function bkpTry(id) {
  const rule = bkpById(id);
  BKP_TRY.on = true; /* the same popup, titled and led by the try part */
  if (rule && !rule.general) bkpEdit(id);
  else bkpTryOnly(id);
  BKP_TRY.on = false;
  setTimeout(bkpTryFocus, 0);
}
function bkpTryFocus() {
  const block = document.getElementById('bkw_try'), words = document.getElementById('bkw_try_words');
  if (!block || !words) return;
  block.scrollIntoView({ block: 'nearest' });
  words.focus({ preventScroll: true });
}
/** a rule learned from answers, or one for all clients: its name, its sentence and the try part; nothing to save */
function bkpTryOnly(id) {
  const rule = bkpById(id), learned = BANK_RULES.rows.filter((row) => bkrEngineRule(row).id === id)[0], row = rule || learned;
  if (!row) return;
  const name = rule ? bkwWhenWords(rule.when) : learned.key;
  const when = rule ? rule.when : { match: 'all', text: [{ field: 'description', op: 'has', value: learned.key }] };
  const said = rule ? bkpHowSaid(rule) : tx('Learned from your own answers for this name: it suggests, you accept.');
  WRITTEN.line = { in: row.side === 'in', stmt: {} };
  WRITTEN.id = null;
  WRITTEN.only = { id, side: row.side, when, source: {} };
  bkpPopup(id, { title: tx('Try this rule'), name, body: '<div class="bkw"><p class="pe-note" data-testid="bkp-try-said">' + esc(tx('post to')) + ' ' + bkpLedger(row) + '; ' + esc(said) + '</p>' + bkwTryHtml() + '</div>' }, '', '');
  RULES_UI.was = null; /* there is nothing to save: what is typed here is only tried */
  bkwTryPaint();
}
/** the presses a kept rule of the business's own carries: Delete stands apart, never where Cancel is looked for */
function bkpFormPresses(kept) {
  if (!kept || kept.general) return '';
  return '<span class="bkp-away" style="margin-inline-end:auto">' + bkpButton('BKS029-B03', 'bkp-forget', tx('Delete'), 'ask', kept.id) + '</span>' + bkgButtons(kept);
}
/** Cancel: a changed rule has already been asked about (sheet-dialog.js); this shuts the popup */
function bkpShut() {
  if (!bkpPop()) return;
  closeModal();
  bkpGone();
}
const bkpClose = bkpShut;

/** "See the ledger": the Ledgers page's own T account of the chosen ledger, over the rule; closing it returns to the rule exactly as it was typed */
function bkwLedger() {
  const key = bkwField('bkw_post').split('|')[1] || '', code = bflNumber(key);
  const named = bkwChoices(!WRITTEN.line.in).filter((one) => one.keys.includes(key))[0];
  if (!code) return bkwSay(tx('Choose the ledger first.'), 'bkw_post');
  const pop = bkwLedgerSheet();
  pop.innerHTML = '<button type="button" data-cbsid="CMP005" class="mx" style="position:absolute;right:6px;top:6px" data-testid="bkw-ledger-close" aria-label="' + esc(tx('Close')) + '" title="' + esc(tx('Close')) + '">✕</button>' +
    '<div class="mhd"><div class="t">' + esc(named ? named.label : bflNamed(key, bkshAccountName(key) || key)) + '</div></div><div class="mbody" data-testid="bkw-ledger-box"><div class="tac-wrap"><div class="tac-one"></div></div><div id="bkw_wait"></div>' + bkwUsersHtml(code) + '</div>' +
    '<div class="mfoot"><button type="button" data-cbsid="CMP005" class="btn" data-testid="bkw-ledger-large">' + esc('⤢ ' + tx('Open large')) + '</button></div>';
  pop.querySelector('.mx').onclick = () => pop.close();
  pop.querySelector('[data-testid="bkw-ledger-large"]').onclick = (event) => bkwLedgerLarge(code, event.currentTarget);
  pop.showModal();
  bkTPaint(pop.querySelector('.tac-one'), code, null, 'bkw-ledger');
  bkwWaitPaint();
}
/** "Rules that post here", one line with its count that opens; nothing when there is none */
function bkwUsersHtml(code) {
  const users = (BANK_RULES.conditions || []).filter((row) => bflNumber(bkwAnswerKey(row)) === code);
  return users.length ? '<details class="bkw-more" data-testid="bkw-ledger-rules"><summary>' + esc(tx('Rules that post here')) + ' (' + users.length + ')</summary><ul>' + users.map((row) => '<li>' + esc(bkwWhenWords(row.when)) + '</li>').join('') + '</ul></details>' : '';
}
/** the ledger's own popup, over the rule's (the browser stacks a later window on top) */
function bkwLedgerSheet() {
  let pop = document.getElementById('bkw_ledger_pop');
  if (pop) return pop;
  pop = document.createElement('dialog');
  pop.id = 'bkw_ledger_pop';
  pop.className = 'sheet wide';
  pop.setAttribute('data-pop', 'POP224');
  pop.addEventListener('click', (event) => { if (event.target === pop) pop.close(); });
  pop.addEventListener('close', () => { if (!pop.open) pop.innerHTML = ''; });
  const rule = document.getElementById('acc_sheet');
  rule.parentNode.insertBefore(pop, rule); /* before the rule's: the Back button then shuts the ledger first */
  return pop;
}
/** the large view with its chart and calendar, the Ledgers page's own */
async function bkwLedgerLarge(code, opener) {
  const range = bkRange('lg');
  try {
    if (!window.CBLedgerWindow) await CBLate.file('books-ledger-window.js', 'CBLedgerWindow');
  } catch (failure) {
    bkQuiet('bank-rules-ledger-window', failure);
    return saySheet(tx('The window did not load. Press again.'));
  }
  window.CBLedgerWindow.open(code, range.from, range.to, opener);
}
