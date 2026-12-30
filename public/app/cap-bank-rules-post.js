/* app/cap-bank-rules-post.js — RULES THAT POST BY THEMSELVES (requirement 7): the switch of one rule, and the calls made when a statement is opened.
 * OWNS      bkrpCell(row) · bkrpButton(row) (the Bank rules page) · bkrpAsk / bkrpOn / bkrpOff · bkrpRun() (after a statement is read)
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

/** does this rule's page offer the switch: this server posts, and the rule is the book's own, for money out */
const bkrpCan = (row) => !!BANK_RULES.posting && !row.general && row.side === 'out';
/** what the rule does, in words: recorded figures only */
function bkrpWords(row) {
  if (!row.on) return tx('Switched off');
  if (!row.posts) return tx('Suggests');
  return txf('Posts up to {amount}', { amount: bkMoney(row.posts.limit_minor, bkCur()) }); /* short: the column is narrow; how many it posted is under "Posted by rules" */
}
function bkrpButton(row) {
  if (!bkrpCan(row) || !row.on) return '';
  const id = esc(row.id);
  return ' ' + (row.posts
    ? '<button data-cbsid="BKS029-B72" type="button" class="btn" data-testid="bkp-post-off" data-id="' + id + '" onclick="bkrpOff(this.dataset.id)">' + esc(tx('Stop posting by itself')) + '</button>'
    : '<button data-cbsid="BKS029-B73" type="button" class="btn" data-testid="bkp-post-on" data-id="' + id + '" onclick="bkrpAsk(this.dataset.id)">' + esc(tx('Post by itself')) + '</button>');
}
function bkrpAsk(id) {
  ui.dialog({ pop: 'POP233',
    mount: 'BKS029-U01', titleText: tx('Post by itself up to what amount?'), testid: 'bkp-post-ask',
    body: '<div class="bkw"><p class="pe-note">' + esc(tx('A line this rule fits is posted when the statement is opened. Anything unsure waits for you.')) + '</p>' +
      '<input data-cbsid="BKS029-I01" id="bkrp_limit" inputmode="decimal" data-testid="bkp-post-limit"></div>',
    footerHtml: '<button data-cbsid="CMP003" type="button" class="btn" onclick="closeModal()">' + esc(tx('Cancel')) + '</button>' +
      '<button data-cbsid="BKS029-B74" type="button" class="btn pri" data-testid="bkp-post-yes" onclick="bkrpOn(\'' + escJs(id) + '\')">' + esc(tx('Post by itself')) + '</button>'
  });
}
async function bkrpOn(id) {
  const box = document.getElementById('bkrp_limit');
  const limit = box ? CBMoney.toMinor(box.value.replace(/,/g, ''), bkCur()) : null;
  if (!(limit > 0)) return toast(CBBankWords.say('mostOnePayment'));
  closeModal();
  await bkwSend({ act: 'post_on', id, limit_minor: limit });
}
const bkrpOff = (id) => bkwSend({ act: 'post_off', id });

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
    bankPaint();
  } catch (failure) {
    toast(cbRefusalSaid(failure, bkbLedgerUnread()));
  }
}
/** may anything post by itself here: not for the read-only seat, only where the book posts and one rule is switched on */
const bkrpAnyPosts = () => !bkbReadOnly() && !!BANK_RULES.posting && (BANK_RULES.conditions || []).some((rule) => rule.posts && rule.on);
/** the most lines one call may carry (the server refuses more) */
const BKRP_CALL = 200;
/** the lines to the server, a call at a time, until one is refused → { posted, waits, sent, refused } */
async function bkrpSend(lines, refs) {
  const done = { posted: [], waits: [], sent: 0, refused: null };
  for (let at = 0; at < lines.length; at += BKRP_CALL) {
    const part = lines.slice(at, at + BKRP_CALL);
    try {
      const reply = await api('booksBankRulesPost', { body: { account: bkshRefAccount(), currency: bkCur(), lines: part, statement_refs: refs } });
      done.posted.push(...reply.posted);
      done.waits.push(...reply.waits);
    } catch (failure) {
      done.refused = failure;
      if (!bkQuiet('bank-rules-post', failure)) toast(cbRefusalSaid(failure, (failure && failure.detail) || tx('Your rules could not post.')));
      break;
    }
    done.sent += part.length;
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
  if (done.posted.length) await bkrpReadAgain();
  bkrpSay(done, lines);
}

/* what the rules posted: one page of the server's record, under the figures of the rules page */
const BKRP_PAGE = 20;
/** one entry a rule posted: its day, figure, the rule in words, who switched it on, and Undo (the one Reverse) */
function bkrpRunRow(run, page) {
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === run.rule_id)[0];
  const undo = run.reversed ? esc(tx('Undone'))
    : typeof bkbReadOnly === 'function' && bkbReadOnly() ? ''
      : '<button data-cbsid="CMP005" type="button" class="btn" data-testid="bkrp-undo" data-id="' + esc(run.entry_id) + '" data-no="' + esc(run.entry_no || '') + '" data-page="' + page + '" onclick="bkrpUndo(this)">' + esc(tx('Undo')) + '</button>';
  return '<tr data-testid="bkrp-run"><td>' + esc(bkDate(run.date)) + '</td><td>' + esc(bkMoney(run.amount_minor, run.currency)) + '</td><td>' + esc(rule ? bkwWhenWords(rule.when) : tx('A deleted rule')) + '</td>' +
    '<td>' + esc(run.allowed_by_name || '') + '</td><td>' + undo + '</td></tr>';
}
/** the page of the list, with the way to the pages before and after it */
function bkrpListHtml(found) {
  if (!found.rows.length) return '<p data-testid="bkrp-none">' + esc(tx('No rule has posted yet.')) + '</p>';
  const move = (page, testid, words) => '<button data-cbsid="CMP005" type="button" class="btn" data-testid="' + testid + '" data-page="' + page + '" onclick="bkrpList(Number(this.dataset.page))">' + esc(words) + '</button>';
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
