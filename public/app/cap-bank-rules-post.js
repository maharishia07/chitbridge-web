/* app/cap-bank-rules-post.js — RULES THAT POST BY THEMSELVES (requirement 7): the switch of one rule, and the calls made when a statement is opened.
 * OWNS      the amount box of the rule form's "post it by itself, up to" (bkwLimitBox · bkwAuto · bkwFollow · bkwTidy · bkwNoLimit) · bkrpRun() (after a statement is read)
 * CALLED BY cap-bank-rules-page.js (the row) · cap-bank.js (bankRun, once the statement is painted)
 * FLOW      statement read ──▶ the lines not yet in the books, as facts ──▶ POST /bank/rules/post, 200 to a call, stopping at a refusal ──▶ the books decide ──▶ read again, say what posted and what waits
 *           and, on the rules page, bkrpList: what the rules posted, a page at a time (GET /bank/rules?posted=1), each with Undo (the one Reverse, enReverse)
 * ⭐ THE PAGE DECIDES NOTHING: which line posts, to what and whether it waits is the server's answer. Nothing runs unless a person has the statement open.
 * ID        BKS029
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (entries nobody pressed for, only for rules a person switched on)
 */
'use strict';

if (typeof EP !== 'undefined') Object.assign(EP, { booksBankRulesPost: { m: 'POST', p: '/api/books/bank/rules/post' } });

/** an amount condition's box: the one money input, the shop's sign in front, an example when it is empty */
const bkwMoneyBox = (id, value, words) => bkMoneyInput({ id, tid: id.replace('_', '-'), cur: bkCur(), text: value == null ? '' : String(value), ph: txf('for example {amount}', { amount: bkwMajorOf(50000) }), w: '13em', extra: 'maxlength="20" aria-label="' + esc(words) + '"' });
/** the one money input, filled with the kept limit */
function bkwLimitBox(minor) {
  return bkMoneyInput({ id: 'bkw_limit', tid: 'bkw-limit', cur: bkCur(), text: minor ? bkwMajorOf(minor) : '', ph: txf('for example {amount}', { amount: bkwMajorOf(50000) }), w: '14em', on: 'bkwFollow()', extra: 'onblur="bkwTidy(this)" aria-label="' + esc(tx('Limit')) + '"' });
}
/** the minor units of a typed amount, 0 when it is none (bkwMinorOf, cap-bank-rules-when) */
const bkwTyped = (text) => bkwMinorOf(text) || 0;
/** the highest amount the rule takes at all; 0 when one of its boxes sets none */
function bkwRuleUpTo() {
  const upTos = bkwBoxUpTos();
  return upTos.every((most) => most > 0) ? Math.max(...upTos) : 0;
}
/** the line under the choice follows what is typed */
function bkwFollow() {
  const line = document.getElementById('bkw_upline'), limit = bkwTyped(bkwField('bkw_limit'));
  if (line) line.textContent = bkwUpSaid(limit);
  bkwAboveSync();
  bkwOfferOut(limit);
  bkwOfferPaint();
}
/** "above that" stands only once a posting amount is there to be above */
function bkwAboveSync() {
  const above = document.getElementById('bkw_above');
  if (above) above.hidden = !(bkwTyped(bkwField('bkw_limit')) > 0 && bkwField('bkw_auto') === 'post');
}
/** leaving the box: a figure that reads is written grouped, with its places */
function bkwTidy(box) {
  const minor = bkwTyped(box.value);
  if (minor > 0) box.value = bkwMajorOf(minor);
}
/** the choice changed: the box and its line shown or not; an empty box takes the rule's own "up to" */
function bkwAuto() {
  const on = bkwField('bkw_auto') === 'post';
  ['bkw_upto', 'bkw_upline'].forEach((id) => { const node = document.getElementById(id); if (node) node.hidden = !on; });
  document.querySelectorAll('.bkw-boxto').forEach((node) => { node.hidden = !on; });
  if (!on && WRITTEN.conds.some((cond) => cond.stop)) bkwStepOut(); /* no posting amount, so no end at it */
  bkwFollow();
  bkwCount();
}
/** the two amounts a rule may not be saved with, said where they are typed: posting with no amount, an upper amount not above it */
function bkwAmountsRefused(when, post) {
  if (bkwLimitMissing(post)) return bkwNoLimit(), true;
  if (!bkwStepLow(when, post)) return false;
  bkwSay(txf('The next amount must be above {amount}', { amount: bkMoney(post.limit, bkCur()) }), 'bkw_value' + (bkwStepAt(when.match) + 1));
  return true;
}
/** asked to post by itself, and no amount to post up to */
const bkwLimitMissing = (post) => post.posting && !(post.limit > 0);
/** Save pressed with no amount: said on the line under the box, the cursor put in it */
function bkwNoLimit() {
  const line = document.getElementById('bkw_upline'), box = document.getElementById('bkw_limit');
  if (line) {
    line.setAttribute('role', 'alert');
    line.textContent = tx('Type the highest amount.');
  }
  if (!box) return;
  box.setAttribute('aria-invalid', 'true');
  box.focus();
}

/** the facts of the lines of the open statement that are not in the books yet */
function bkrpLines(pairing) {
  const refs = pairing.line_refs || [];
  return (BANK_PAGE.m.unmatched_stmt || []).filter((line) => refs[line.i] && !(pairing.posted || {})[refs[line.i]]).map((line) => ({
    ref: refs[line.i], date: line.date, amount_minor: +line.debit_minor || +line.credit_minor || 0, side: +line.debit_minor ? 'out' : 'in',
    description: String(line.narration || '').slice(0, 500), reference: String(line.ref || '').slice(0, 140)
  })).filter((line) => line.side === 'out' && line.amount_minor > 0); /* sum-ok: picks the money-out lines to send; a zero test */
}
/** what the books answered, above the statement */
function bkrpSay(reply, lines) {
  const many = lines.length > BKRP_CALL; /* more than one call: how far it got is said, posted or not */
  const out = document.getElementById('bk_out');
  if (!out || !out.parentNode) return;
  const old = document.getElementById('bkrp_note');
  if (old) old.remove();
  if (!many && !reply.posted.length && !reply.waits.length) return;
  const byRef = new Map(lines.map((line) => [line.ref, line]));
  const note = document.createElement('div');
  note.id = 'bkrp_note';
  note.setAttribute('data-testid', 'bkp-note');
  const sum = many ? '<p data-testid="bkp-note-sent">' + esc(txf('Sent {sent} of {total} lines: {posted} posted, {waits} waiting', { sent: reply.sent, total: lines.length, posted: reply.posted.length, waits: reply.waits.length })) + '</p>' : '';
  note.innerHTML = sum + (reply.posted.length ? '<p>' + esc(txf('Posted by your rules: {n}', { n: reply.posted.length })) + '</p>' : '') +
    reply.waits.map((wait) => { const line = byRef.get(wait.ref) || {}; return '<p class="pe-note">' + esc([line.date ? bkDate(line.date) : '', line.description, tx(wait.why)].filter(Boolean).join(' · ')) + '</p>'; }).join('');
  out.parentNode.insertBefore(note, out);
}
/** after the rules posted: the books and the page read again; a failed read is said, the posted lines stand */
async function bkrpReadAgain() {
  try {
    BANK_PAGE.ledger = await bankLedger();
    BANK_PAGE.rec = await bankStoreLoad(BANK_PAGE);
    BANK_PAGE.rules = (await bkrLoad()) || null;
    bankExplain();
    bankBrs();
    await bkrpSheetAgain(); /* lines, tiles, tabs, picker and balance from one read again */
    return true;
  } catch (failure) {
    toast(cbRefusalSaid(failure, bkbLedgerUnread()));
    return false;
  }
}
/** the sheet's answers and the kept statements' counts read again after a post; answers a person had given go back on the lines that remain */
async function bkrpSheetAgain() {
  if (typeof BKSH !== 'undefined' && BKSH.ctl) {
    BKSH.carried = BKSH.ctl.carry ? BKSH.ctl.carry() : null;
    BKSH.ctl = null;
  }
  if (typeof bankStmtLoad === 'function') await bankStmtLoad();
  bankPaint();
  if (typeof bkshPrime !== 'function') return;
  BANK_PAGE.primed = bkshPrime().then(() => bankPaint());
  await BANK_PAGE.primed;
  if (typeof bhtPlace === 'function' && bhtPlace().acct) bankHomeShow(); /* the account's own page draws its tabs from these lines */
}
/** may anything post by itself here: not for the read-only seat, only where the book posts and one rule is switched on */
const bkrpAnyPosts = () => !bkbReadOnly() && !!BANK_RULES.posting && (BANK_RULES.conditions || []).some((rule) => rule.posts && rule.on);
/** the most lines one call may carry (the server refuses more) */
const BKRP_CALL = 25; /* small calls, so the step can count: "40 of 200" */
/** the lines to the server, a call at a time, until one is refused → { posted, waits, sent, refused } */
async function bkrpSend(lines, refs) {
  const done = { posted: [], waits: [], sent: 0, refused: null };
  BANK_PAGE.rulesSent = null;
  for (let at = 0; at < lines.length; at += BKRP_CALL) {
    const part = lines.slice(at, at + BKRP_CALL);
    try {
      const reply = await api('booksBankRulesPost', { body: { account: bkshRefAccount(), currency: bkCur(), lines: part, statement_refs: refs, statement_file_id: bkshBook().fileId || undefined /* a kept file: "Undo this statement" takes back what the rules posted */ } });
      done.posted.push(...reply.posted);
      done.waits.push(...reply.waits);
    } catch (failure) {
      done.refused = failure;
      if (!bkQuiet('bank-rules-post', failure)) toast(cbRefusalSaid(failure, (failure && failure.detail) || tx('Your rules could not post.')));
      break;
    }
    done.sent += part.length;
    BANK_PAGE.rulesSent = { done: done.sent, of: lines.length };
    if (typeof bkaSaidAgain === 'function') bkaSaidAgain();
  }
  return done;
}
/** after a statement is read: let the switched-on rules post; an auditor never asks */
async function bkrpRun() {
  if (!bkrpAnyPosts()) return;
  const pairing = typeof bkshPairing === 'function' ? bkshPairing(BANK_PAGE.parsed.lines) : {};
  const lines = bkrpLines(pairing);
  if (!lines.length) return;
  const done = await bkrpSend(lines, pairing.line_refs.filter(Boolean).slice(0, 2000));
  bkrpKeepRun(done);
  await bkrpShowRun(done, lines);
  return done;
}
/** what this statement's runs posted, kept for the names on the lines: a later run over the same statement posts nothing more */
function bkrpKeepRun(done) {
  const key = typeof bkshKey === 'function' ? bkshKey() : '', kept = BANK_PAGE.ruleRun;
  const earlier = kept && key && kept.key === key ? kept.posted : [];
  BANK_PAGE.ruleRun = { key, posted: earlier.concat(done.posted), waits: done.waits };
}
/** the one-screen page reads what was posted again */
function bkrpPageAgain() {
  if (typeof bnoAt === 'function' && bnoAt()) { BANK_ONE.postedKey = ''; bnoAgain(); }
}
/** after the calls: the page read again, the counts, the box */
async function bkrpShowRun(done, lines) {
  const fresh = done.posted.length ? await bkrpReadAgain() : true;
  done.unread = fresh ? '' : tx('Your rules posted, and the page could not be read again: reload it to see the lines and the balance as they are now.');
  const adding = typeof BANK_ADD !== 'undefined' && !!BANK_ADD.on, onPage = typeof bnoAt === 'function' && !!bnoAt();
  if (!adding && !onPage) bkrpSay(done, lines); /* the older page's own note; the one-screen page says it on each line, never where nobody sees it */
  done.counts = await bkrsCounts(done);
  bkrpPageAgain();
  if (done.posted.length || done.refused) await bkrsShow(done, lines, done.counts, adding ? bankAddDone : null);
}

/* what the rules posted: one page of the server's record, under the figures of the rules page */
const BKRP_PAGE = 20;
/** one entry a rule posted: its day, figure, the rule in words, who switched it on, and Undo (the one Reverse) */
function bkrpRunRow(run, page) {
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === run.rule_id)[0];
  const undo = run.reversed ? esc(tx('Undone'))
    : typeof bkbReadOnly === 'function' && bkbReadOnly() ? ''
      : bkrBtn('bkrp-undo', tx('Undo'), (b) => bkrpUndo(b), { verb: 'REMOVE', data: { id: run.entry_id, no: run.entry_no || '', page } });
  return '<tr data-testid="bkrp-run"><td>' + esc(bkDate(run.date)) + '</td><td>' + esc(bkMoney(run.amount_minor, run.currency)) + '</td><td>' + esc(rule ? bkwWhenWords(rule.when) : tx('A deleted rule')) + '</td>' +
    '<td>' + esc(run.allowed_by_name || '') + '</td><td>' + undo + '</td></tr>';
}
/** the page of the list, with the way to the pages before and after it */
function bkrpListHtml(found) {
  if (!found.rows.length) return '<p data-testid="bkrp-none">' + esc(tx('No rule has posted yet.')) + '</p>';
  const move = (page, testid, words) => bkrBtn(testid, words, (b) => bkrpList(Number(b.dataset.page)), { data: { page } });
  const heads = [tx('Date'), tx('Amount'), tx('Rule'), tx('Switched on by'), ''];
  return '<div style="overflow:auto"><table class="bkw-list"><tr>' + heads.map((head) => '<th>' + esc(head) + '</th>').join('') + '</tr>' + found.rows.map((run) => bkrpRunRow(run, found.page)).join('') + '</table></div>' +
    '<p>' + (found.page > 1 ? move(found.page - 1, 'bkrp-newer', tx('Newer')) + ' ' : '') + (found.page * found.limit < found.total ? move(found.page + 1, 'bkrp-older', tx('Older')) : '') + '</p>';
}
/** read one page and draw it; a failed read is said, never an empty list */
async function bkrpList(page) {
  const box = document.getElementById('bkrp_list');
  if (!box) return;
  try {
    const answer = await api('booksBankRules', { query: { posted: 1, page: page || 1, limit: BKRP_PAGE } });
    if (!answer.posted_runs) throw new Error('no list in the answer');
    box.innerHTML = bkrpListHtml(answer.posted_runs);
  } catch (failure) {
    bkQuiet('bank-rules-posted', failure);
    box.innerHTML = '<p class="pe-warn" role="status" data-testid="bkrp-failed">' + esc(cbRefusalSaid(failure, tx('What the rules posted could not be read.'))) + '</p>';
  }
}
function bkrpUndo(button) {
  const page = Number(button.dataset.page);
  enReverse(button.dataset.id, button.dataset.no, false, () => bkrpList(page));
}
