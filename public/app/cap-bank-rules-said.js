/* app/cap-bank-rules-said.js — WHAT THE RULES DID, said where the person is (the owner 31 Dec 2026: "posting has to be done and the confirmation has to be there as well … a kind of OK button to close it").
 * OWNS      bkrsCounts(done) + bkrsGroupOf / bkrsTally (every line in exactly one group) + bkrsShow(done, lines, counts) (the box that stands until OK) · bkaRun(kept) + bkaSaidHtml() + bkaOnHtml() (the last step of "Add a statement") · bnoRuleWait / bnoRuleMatch / bnoRuleBy / bnoByRules (the one-screen Bank page)
 * CALLED BY cap-bank-rules-post.js (after the rules ran) · bank-add-page.js (after Keep) · bank-one.js (a line, the list's head)
 * ⭐ IT COUNTS WHAT THE SERVER SAYS IT POSTED, never what was sent: POST /bank/rules/post answers posted[{ref, entry_id, entry_no, rule_id}] and waits[{ref, reason, why}].
 * FLOW      the calls answered ──▶ every line counted in one group ──▶ the box until OK ──▶ the words on each waiting line
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS029
 * OWNER     cb-finance
 * RISK      money (says what entered the books)
 */
'use strict';
const BKRS = { shown: 8, all: false, box: null };

/** a kept rule called by the names it looks for, in quotes; a rule that names none by its conditions */
const bkrsRuleName = (id) => {
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
  if (!rule) return tx('A deleted rule');
  const names = [].concat.apply([], [rule.when].concat(rule.when.any_of || []).map((set) => [].concat.apply([], (set.text || []).filter((test) => test.op !== 'not').map((test) => test.values || [test.value]))));
  if (!names.length) return bkwWhenWords(rule.when);
  const said = names.slice(0, 2).map((name) => '"' + name + '"').join(' ' + tx('or') + ' ');
  return names.length > 2 ? said + ' ' + txf('+ {count} more', { count: names.length - 2 }) : said; /* sum-ok: a count of names */
};
/** the groups a statement line can be in, in the order they are said; every line is in exactly one */
const BKRS_GROUPS = [['posted', '{n} posted by your rules'], ['books', '{n} already in your books'], ['ready', '{n} ready for you to confirm'], ['waits', '{n} waiting for you'], ['lock', '{n} in a locked month']];
/** the one group of one line. `standing` is the sheet's own word for it ('' where the sheet does not ask about it); `open` says the page found no entry for it */
function bkrsGroupOf({ byRules, inBooks, standing, open }) {
  if (byRules) return 'posted';
  if (inBooks || standing === 'in' || standing === 'posted') return 'books';
  if (standing === 'ready') return 'ready';
  if (standing === 'closed') return 'lock';
  return !standing && !open ? 'books' : 'waits';
}
/** the counts from the lines' groups: read is their number, so the parts always add up to it */
function bkrsTally(groups) {
  const counts = Object.fromEntries(BKRS_GROUPS.map(([group]) => [group, 0]));
  groups.forEach((group) => { counts[group] += 1; }); /* sum-ok: a count of lines */
  return Object.assign(counts, { read: groups.length, left: counts.ready + counts.waits + counts.lock }); /* sum-ok: a count of lines */
}
/** the counts of the statement that is open, after the rules ran: one pass over its lines */
async function bkrsCounts(done) {
  await BANK_PAGE.primed;
  const lines = (BANK_PAGE.parsed && BANK_PAGE.parsed.lines) || [], pairing = bkshPairing(lines), refs = pairing.line_refs || [];
  const view = bkshNow().ctl ? bkshNow().ctl.view() : { items: [], results: {} }, items = new Map((view.items || []).map((item) => [item.key, item]));
  const byRules = new Set(done.posted.map((posted) => posted.ref)), open = new Set(((BANK_PAGE.m || {}).unmatched_stmt || []).map((line) => line.i));
  return bkrsTally(lines.map((line, i) => {
    const item = items.get(refs[i]);
    return bkrsGroupOf({ byRules: byRules.has(refs[i]), inBooks: !!(pairing.posted || {})[refs[i]], standing: item ? CBBankPreview.standing(item, view.results[item.key]) : '', open: open.has(line.i === undefined ? i : line.i) });
  }));
}
/** the counts in one sentence; a count of nought is not said */
const bkrsSentence = (counts) => txn('{n} line read.', '{n} lines read.', counts.read, { n: counts.read }) + ' ' + BKRS_GROUPS.filter(([group]) => counts[group]).map(([group, words]) => txf(words, { n: counts[group] })).join(', ') + '.';
/** the lines of one posted entry, opened by its press */
function bkrsEntryHtml(entry) {
  const legs = (entry && entry.ledgers) || [];
  if (!legs.length) return '';
  return '<details data-testid="bkrs-entry" style="display:inline-block;margin-inline-end:12px;vertical-align:middle"><summary>' + esc(tx('See the entry')) + ' ' + esc(entry.entry_no || '') + '</summary><table>' +
    legs.map((leg) => '<tr><td>' + esc(bflNamed(leg.code, leg.name)) + '</td><td class="r">' + esc(leg.dr_minor ? bkMoney(leg.dr_minor, bkCur()) : '') + '</td><td class="r">' + esc(leg.cr_minor ? bkMoney(leg.cr_minor, bkCur()) : '') + '</td></tr>').join('') + '</table></details>';
}
/** one line a rule posted: day, the bank's words, amount, ledger and rule, the entry, Undo */
function bkrsRowHtml(posted, box) {
  const line = box.lines.filter((one) => one.ref === posted.ref)[0] || {}, entry = box.entries.filter((one) => one.ref === posted.ref)[0];
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === posted.rule_id)[0];
  const undo = posted.undone ? '<span class="pe-note">' + esc(tx('Undone')) + '</span>' : '<button type="button" data-cbsid="CMP005" class="act ghost" data-testid="bkrs-undo" data-ref="' + esc(posted.ref) + '" onclick="bkrsUndo(this.dataset.ref)">' + esc(tx('Undo')) + '</button>';
  return '<tr data-testid="bkrs-posted"><td class="nw">' + esc(line.date ? bkDate(line.date) : '') + '</td><td>' + esc(line.description || '') + '</td><td class="r nw">' + esc(line.amount_minor ? bkMoney(line.amount_minor, bkCur()) : '') + '</td><td>' + esc(rule ? bkwAnswerWords(rule) : '') +
    '<div class="pe-note">' + esc(txf('rule: {name}', { name: bkrsRuleName(posted.rule_id) })) + '</div></td><td>' + bkrsEntryHtml(entry) + '</td><td class="r">' + undo + '</td></tr>';
}
const BKRS_STYLE = '<style>.bkrs table.bkrs-t{width:100%;border-collapse:collapse;font-size:14px}.bkrs .bkrs-t th,.bkrs .bkrs-t td{padding:6px 8px;border-bottom:1px solid var(--line,#eee8db);text-align:start;vertical-align:top}.bkrs .bkrs-t .r{text-align:end}.bkrs .bkrs-t .nw{white-space:nowrap}.bkrs .bkrs-t .act{height:32px;padding:0 12px}.bkrs .bkrs-t details table td{padding:2px 6px;border:0}' +
  '@media(max-width:600px){.bkrs .bkrs-t thead{display:none}.bkrs .bkrs-t tr{display:flex;flex-wrap:wrap;column-gap:8px;border-bottom:1px solid var(--line,#eee8db);padding:4px 0}.bkrs .bkrs-t td{border:0;padding:2px 0}.bkrs .bkrs-t td:nth-child(2),.bkrs .bkrs-t td:nth-child(4),.bkrs .bkrs-t td:nth-child(5){flex-basis:100%}}</style>';
/** the box: the counts, a refused or half run said loudly with what stands, every posted line, the sum of them */
function bkrsHtml(box) {
  const posted = box.done.posted, shown = BKRS.all ? posted : posted.slice(0, BKRS.shown);
  const amounts = posted.map((one) => (box.lines.filter((line) => line.ref === one.ref)[0] || {}).amount_minor).filter(Boolean);
  return '<p role="status" data-testid="bkrs-counts"><b>' + esc(bkrsSentence(box.counts)) + '</b></p>' +
    (box.done.refused ? '<p class="pe-bad" role="alert" data-testid="bkrs-stopped">' + esc(cbRefusalSaid(box.done.refused, tx('Your rules could not post.'))) + ' ' + esc(txf('{n} posted and stand; the other lines were not posted.', { n: posted.length })) + '</p>' : '') +
    (box.lost ? '<p class="pe-bad" role="alert">' + esc(box.lost) + '</p>' : '') +
    (posted.length ? '<table class="bkrs-t"><thead><tr>' + [tx('Day'), tx('Bank words'), tx('Amount'), tx('Ledger'), tx('Entry'), ''].map((head, at) => '<th' + (at === 2 ? ' class="r"' : '') + '>' + esc(head) + '</th>').join('') + '</tr></thead><tbody>' + shown.map((one) => bkrsRowHtml(one, box)).join('') + '</tbody></table>' +
      (posted.length > shown.length ? '<button type="button" data-cbsid="CMP005" class="btn" data-testid="bkrs-more" onclick="BKRS.all = true; bkrsPaint()">' + esc(txf('{count} more', { count: posted.length - shown.length })) + '</button>' : '') +
      '<p data-testid="bkrs-total"><b>' + esc(txf('Posted by your rules: {amount}', { amount: bkMoney(CBMoney.sumMinor(amounts, bkCur()), bkCur()) })) + '</b></p>' : '') +
    (box.counts.left ? '' : '<p data-testid="bkrs-all-in">' + esc(tx('All lines are in your books.')) + '</p>');
}
function bkrsPaint() {
  const body = document.querySelector('#acc_sheet [data-testid="bkrs-box"]');
  if (body && BKRS.box) body.innerHTML = BKRS_STYLE + '<div class="bkrs">' + bkrsHtml(BKRS.box) + '</div>';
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
  ui.dialog({ pop: 'POP234', mount: 'BKS029-U02', titleText: tx('Your rules posted'), testid: 'bkrs-box', wide: true, body: BKRS_STYLE + '<div class="bkrs">' + bkrsHtml(box) + '</div>', footerHtml: '<button data-cbsid="CMP004" type="button" class="btn pri" data-testid="bkrs-ok" onclick="closeModal()">' + esc(tx('OK')) + '</button>' });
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
    Object.assign(said, { busy: false, counts: done.counts || (await bkrsCounts(done)) });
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
  if (said.busy) return '<p class="pe-note" role="status" data-testid="bank-add-posting">' + bkstE(tx('Your rules are posting…') + (BANK_PAGE.rulesSent && BANK_PAGE.rulesSent.of > BANK_PAGE.rulesSent.done ? ' ' + txf('{done} of {of}', BANK_PAGE.rulesSent) : '')) + '</p>';
  if (said.lost) return '<p class="pe-bad" role="alert" data-testid="bank-add-lost">' + bkstE(said.lost) + '</p>';
  return '<p role="status" data-testid="bank-add-counts"><b>' + bkstE(bkrsSentence(said.counts)) + '</b></p>';
}
/** the button at the foot of the step: to the new statement's lines; with none left, to the statement with all in */
function bkaOnHtml() {
  const said = BANK_ADD.said, all = !!said && !said.busy && !said.lost && !said.counts.left;
  return (all ? '<p data-testid="bank-add-all-in">' + bkstE(tx('All lines are in your books.')) + '</p>' : '') +
    '<div class="bka-acts"><button data-cbsid="BKS014-B86" type="button" class="bkp-pri" data-testid="bank-add-guesses" onclick="bankAddDone()"' + (said && said.busy ? ' disabled' : '') + '>' + bkstE(all ? tx('Open the statement') : tx('Answer the lines')) + '</button></div>';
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
  const bill = wait.reason === 'RULE_WAIT_OPEN_BILL' ? bkbOpenItems().filter((item) => item.open_minor === minor || item.amount_minor === minor)[0] : null; /* sum-ok: an equality of two carried figures */
  const number = bill && (bill.bill_no || bill.ref);
  return txf('waits: {why}', { why: number ? txf('fits your open bill {number} ({amount})', { number, amount: bkMoney(minor, bkCur()) }) : tx(wait.why) });
}
/** a held line that fits a bill carries a press that opens it, where the bill is offered */
const bnoRuleMatch = (row) => (((bkrsWaitOf(row) || {}).reason === 'RULE_WAIT_OPEN_BILL') ? '<div><button type="button" data-cbsid="CMP005" class="bno-mark" data-testid="bno-match">' + esc(tx('Match it with the bill')) + '</button></div>' : '');
/** which of the rule's names took the line: the engine's answer; '' when the rule has one name or the engine cannot say */
function bkrsTook(ruleId, row) {
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === ruleId)[0];
  if (!rule || bkwNames(rule.when).length < 2) return '';
  const line = bnoLineOf(row), account = bkwAccount();
  if (CBBankReconMatch.took) return CBBankReconMatch.took(rule, line, account) || '';
  return bkwNames(rule.when).filter((value) => CBBankReconMatch.explain({ match: 'all', text: [{ field: 'description', op: 'has', value }] }, line, account)[0].fits)[0] || '';
}
/** the rule's name on a posted line, when this visit posted it */
function bnoRuleBy(row) {
  const run = bkrsRun(), posted = run && BNO_TODO.indexOf(row.status) < 0 ? bnoPosted(row) : null;
  const mine = posted ? run.posted.filter((one) => one.entry_no === posted.entry_no)[0] : null;
  return mine ? '<div class="pe-note" data-testid="bno-rule-by">' + esc(txf('rule: {name}', { name: bkrsRuleName(mine.rule_id) }) + (bkrsTook(mine.rule_id, row) ? ' · ' + txf('took: {word}', { word: bkrsTook(mine.rule_id, row) }) : '')) + '</div>' : '';
}
/** how many of the posted lines a rule posted, said on the Posted tab itself */
function bnoByRules(rows) {
  const many = rows.filter((row) => (bnoPosted(row) || {}).by === 'rule').length; /* sum-ok: a count of lines */
  return many ? ' <span data-testid="bno-by-rules">' + esc(txf('({n} by rules)', { n: many })) + '</span>' : '';
}
