/* app/cap-bank-rules-said.js — WHAT THE RULES DID, said where the person is (the owner 31 Dec 2026: "posting has to be done and the confirmation has to be there as well … a kind of OK button to close it").
 * OWNS      bkrsCounts(done, lines) + bkrsShow(done, lines, counts) (the box that stands until OK) · bkaRun(kept) + bkaSaidHtml() + bkaOnHtml() (the last step of "Add a statement") · bnoRuleWait / bnoRuleMatch / bnoRuleBy / bnoByRules (the one-screen Bank page)
 * CALLED BY cap-bank-rules-post.js (after the rules ran) · bank-add-page.js (after Keep) · bank-one.js (a line, the list's head)
 * ⭐ IT COUNTS WHAT THE SERVER SAYS IT POSTED, never what was sent: POST /bank/rules/post answers posted[{ref, entry_id, entry_no, rule_id}] and waits[{ref, reason, why}].
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS029
 * OWNER     cb-finance
 * RISK      money (says what entered the books)
 */
'use strict';
const BKRS = { shown: 8, all: false, box: null };

/** the name of a kept rule, by its id */
const bkrsRuleName = (id) => {
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
  return rule ? bkwWhenWords(rule.when) : tx('A deleted rule');
};
/** the counts of the statement that is open, after the rules ran: what was read, what they posted, what has a suggestion, what waits for the person */
async function bkrsCounts(done, inBooksBefore) {
  await BANK_PAGE.primed;
  const lines = (BANK_PAGE.parsed && BANK_PAGE.parsed.lines) || [], items = (bkshNow().ctl && bkshNow().ctl.view().items) || [];
  const left = Math.max(0, lines.length - inBooksBefore - done.posted.length); /* sum-ok: counts of lines */
  const suggested = Math.min(left, items.filter((item) => item.state === 'proposed').length);
  return { read: lines.length, posted: done.posted.length, suggested, waits: left - suggested, left }; /* sum-ok: a count of lines */
}
/** the counts in one sentence */
const bkrsSentence = (counts) => txf('{read} lines read. {posted} posted by your rules, {suggested} suggested, {waits} waiting for you.', counts);
/** the lines of one posted entry, opened by its press */
function bkrsEntryHtml(entry) {
  const legs = (entry && entry.ledgers) || [];
  if (!legs.length) return '';
  return '<details data-testid="bkrs-entry"><summary>' + esc(tx('See the entry')) + ' ' + esc(entry.entry_no || '') + '</summary><table>' +
    legs.map((leg) => '<tr><td>' + esc(bflNamed(leg.code, leg.name)) + '</td><td class="r">' + esc(leg.dr_minor ? bkMoney(leg.dr_minor, bkCur()) : '') + '</td><td class="r">' + esc(leg.cr_minor ? bkMoney(leg.cr_minor, bkCur()) : '') + '</td></tr>').join('') + '</table></details>';
}
/** one line a rule posted: day, the bank's words, the amount, where it went, the rule, the entry and Undo */
function bkrsRowHtml(posted, box) {
  const line = box.lines.filter((one) => one.ref === posted.ref)[0] || {}, entry = box.entries.filter((one) => one.ref === posted.ref)[0];
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === posted.rule_id)[0];
  const undo = posted.undone ? '<span class="pe-note">' + esc(tx('Undone')) + '</span>' : '<button type="button" data-cbsid="CMP005" class="btn" data-testid="bkrs-undo" data-ref="' + esc(posted.ref) + '" onclick="bkrsUndo(this.dataset.ref)">' + esc(tx('Undo')) + '</button>';
  return '<li data-testid="bkrs-posted" style="margin:0 0 10px"><div><b>' + esc(line.date ? bkDate(line.date) : '') + '</b> ' + esc(line.description || '') + ' <b>' + esc(line.amount_minor ? bkMoney(line.amount_minor, bkCur()) : '') + '</b></div>' +
    '<div class="pe-note">→ ' + esc(rule ? bkwAnswerWords(rule) : '') + ' · ' + esc(txf('by the rule {name}', { name: bkrsRuleName(posted.rule_id) })) + '</div>' + bkrsEntryHtml(entry) + undo + '</li>';
}
/** the box: the counts, a refused or half run said loudly with what stands, every posted line, the sum of them */
function bkrsHtml(box) {
  const posted = box.done.posted, shown = BKRS.all ? posted : posted.slice(0, BKRS.shown);
  const amounts = posted.map((one) => (box.lines.filter((line) => line.ref === one.ref)[0] || {}).amount_minor).filter(Boolean);
  return '<p role="status" data-testid="bkrs-counts"><b>' + esc(bkrsSentence(box.counts)) + '</b></p>' +
    (box.done.refused ? '<p class="pe-bad" role="alert" data-testid="bkrs-stopped">' + esc(cbRefusalSaid(box.done.refused, tx('Your rules could not post.'))) + ' ' + esc(txf('{n} posted and stand; the other lines were not posted.', { n: posted.length })) + '</p>' : '') +
    (box.lost ? '<p class="pe-bad" role="alert">' + esc(box.lost) + '</p>' : '') +
    (posted.length ? '<ul style="padding-inline-start:0;list-style:none">' + shown.map((one) => bkrsRowHtml(one, box)).join('') + '</ul>' +
      (posted.length > shown.length ? '<button type="button" data-cbsid="CMP005" class="btn" data-testid="bkrs-more" onclick="BKRS.all = true; bkrsPaint()">' + esc(txf('{count} more', { count: posted.length - shown.length })) + '</button>' : '') +
      '<p data-testid="bkrs-total"><b>' + esc(txf('Posted by your rules: {amount}', { amount: bkMoney(CBMoney.sumMinor(amounts, bkCur()), bkCur()) })) + '</b></p>' : '') +
    (box.counts.left ? '' : '<p data-testid="bkrs-all-in">' + esc(tx('All lines are in your books.')) + '</p>');
}
function bkrsPaint() {
  const body = document.querySelector('#acc_sheet [data-testid="bkrs-box"]');
  if (body && BKRS.box) body.innerHTML = bkrsHtml(BKRS.box);
}
/** the entries of what was posted, read from the books; a failed read is said and the posted lines still stand */
async function bkrsEntries(box) {
  const days = box.lines.filter((line) => box.done.posted.some((one) => one.ref === line.ref)).map((line) => String(line.date).slice(0, 10)).sort();
  if (!days.length) return;
  try {
    const log = await api('booksBankLog', { query: { account: bkshStatementAccount().code, from: days[0], to: days[days.length - 1], detail: 1, marks_limit: 0 }, fresh: true });
    box.entries = (log && log.posted) || [];
  } catch (failure) {
    bkQuiet('bank-rules-entries', failure);
    box.lost = cbRefusalSaid(failure, tx('The entries could not be read. They are in your books.'));
  }
}
/** the box that stands until the person presses OK (Enter, Esc and x close it too), never on a timer; `after` is where OK leads */
async function bkrsShow(done, lines, counts, after) {
  const box = { done, lines, counts, entries: [], lost: done.unread || '' };
  BKRS.box = box;
  BKRS.all = false;
  await bkrsEntries(box);
  ui.dialog({ pop: 'POP234', mount: 'BKS029-U02', titleText: tx('Your rules posted'), testid: 'bkrs-box', wide: false, body: bkrsHtml(box), footerHtml: '<button data-cbsid="CMP005" type="button" class="btn pri" data-testid="bkrs-ok" onclick="closeModal()">' + esc(tx('OK')) + '</button>' });
  const sheet = document.getElementById('acc_sheet');
  const ok = sheet.querySelector('[data-testid="bkrs-ok"]');
  if (ok) ok.focus();
  if (after) sheet.addEventListener('close', after, { once: true });
}
/** Undo of one posted line: the one Reverse, then the box says it is undone */
function bkrsUndo(ref) {
  const box = BKRS.box, one = box.done.posted.filter((item) => item.ref === ref)[0];
  enReverse(one.entry_id, one.entry_no, false, () => { one.undone = true; bkrsPaint(); });
}

/** the last step of "Add a statement": the kept statement is read, which runs the rules (their box stands over the step) */
async function bkaRun(kept) {
  const said = { busy: true };
  Object.assign(BANK_ADD, { said });
  Object.assign(BANK_PAGE, { rulesRun: null, hubQuiet: true }); /* read for this step only: the reader's own list is not painted */
  try {
    await bankStmtReadFile(kept.file.id);
    const done = (await BANK_PAGE.rulesRun) || { posted: [], waits: [], refused: null };
    Object.assign(said, { busy: false, counts: done.counts || (await bkrsCounts(done, 0)) });
  } catch (failure) {
    bkQuiet('bank-add-rules', failure);
    Object.assign(said, { busy: false, lost: cbRefusalSaid(failure, tx('What your rules posted could not be read.')) });
  } finally {
    BANK_PAGE.hubQuiet = false;
  }
  if (BANK_ADD.said === said && BANK_ADD.on) bkaPaint();
}
/** what the step says */
function bkaSaidHtml() {
  const said = BANK_ADD.said;
  if (!said) return '';
  if (said.busy) return '<p class="pe-note" role="status" data-testid="bank-add-posting">' + esc(tx('Your rules are posting…')) + '</p>';
  if (said.lost) return '<p class="pe-bad" role="alert" data-testid="bank-add-lost">' + esc(said.lost) + '</p>';
  return '<p role="status" data-testid="bank-add-counts"><b>' + esc(bkrsSentence(said.counts)) + '</b></p>';
}
/** the button at the foot of the step: to the new statement's lines; with none left, to the statement with all in */
function bkaOnHtml() {
  const said = BANK_ADD.said, all = !!said && !said.busy && !said.lost && !said.counts.left;
  return (all ? '<p data-testid="bank-add-all-in">' + esc(tx('All lines are in your books.')) + '</p>' : '') +
    '<div class="bka-acts"><button data-cbsid="BKS014-B86" type="button" class="bkp-pri" data-testid="bank-add-guesses" onclick="bankAddDone()"' + (said && said.busy ? ' disabled' : '') + '>' + esc(all ? tx('Open the statement') : tx('Answer the lines')) + '</button></div>';
}

/** the last run of the rules over the statement that is open; null when it was over another */
const bkrsRun = () => (BANK_PAGE.ruleRun && BANK_PAGE.ruleRun.key === bkshKey() ? BANK_PAGE.ruleRun : null);
/** what the rules said of a one-screen row still to do; undefined when nothing */
function bkrsWaitOf(row) {
  const run = bkrsRun();
  if (!run || BNO_TODO.indexOf(row.status) < 0) return undefined;
  const line = bnoLineOf(row), at = line.i !== undefined ? line.i : (row.raw || {}).i, ref = (bkshNow().refs || [])[at];
  return run.waits.filter((one) => one.ref === ref)[0];
}
/** why the rules left this line, in the server's words; a line held for an open bill names it */
function bnoRuleWait(row) {
  const wait = bkrsWaitOf(row);
  if (!wait) return '';
  const line = bnoLineOf(row), minor = +line.debit_minor || +line.credit_minor;
  const bill = wait.reason === 'RULE_WAIT_OPEN_BILL' ? bkbOpenItems().filter((item) => item.open_minor === minor || item.amount_minor === minor)[0] : null;
  const number = bill && (bill.bill_no || bill.ref);
  return txf('waits: {why}', { why: number ? txf('fits your open bill {number} ({amount})', { number, amount: bkMoney(minor, bkCur()) }) : tx(wait.why) });
}
/** a held line that fits a bill carries a press that opens it, where the bill is offered */
const bnoRuleMatch = (row) => (((bkrsWaitOf(row) || {}).reason === 'RULE_WAIT_OPEN_BILL') ? '<div><button type="button" data-cbsid="CMP005" class="bno-mark" data-testid="bno-match">' + esc(tx('Match it with the bill')) + '</button></div>' : '');
/** the rule's name on a posted line, when this visit posted it */
function bnoRuleBy(row) {
  const run = bkrsRun(), posted = run && BNO_TODO.indexOf(row.status) < 0 ? bnoPosted(row) : null;
  const mine = posted ? run.posted.filter((one) => one.entry_no === posted.entry_no)[0] : null;
  return mine ? txf('by the rule {name}', { name: bkrsRuleName(mine.rule_id) }) : '';
}
/** how many of the posted lines a rule posted, beside "Posted" */
function bnoByRules(rows) {
  const many = rows.filter((row) => (bnoPosted(row) || {}).by === 'rule').length; /* sum-ok: a count of lines */
  return many ? '<span class="pe-note" data-testid="bno-by-rules">' + esc(txf('{n} posted by your rules', { n: many })) + '</span>' : '';
}
