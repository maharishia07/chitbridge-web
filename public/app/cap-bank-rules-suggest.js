/* app/cap-bank-rules-suggest.js — while a rule's word is typed, the names this book's own bank lines carry (the owner, 31 Dec 2026: "when they type wes, can we bring Westgate Fuel?")
 * ID        BKS029
 * OWNS      bksgNames (pure: the books' answers + the statement's lines -> one row per name) · bksgFound (pure: what the typed letters find) · the list under the "another word" box of a rule
 * CALLED BY nothing calls it: it listens on the rule form's word boxes (.bkw-words) of the page that loads it
 * FLOW      letters in a word box -> names from what the Bank page has read (BANK_ANSWERS.rows: the books' answers; BANK_PAGE.parsed.lines: the open statement) -> a press or Enter makes the chip (bkwWordsCommit)
 * ⭐ NO READ OF ITS OWN: the one read is bkaLoad, which a seat that may not read the bank record is refused. A name is the engine's payee words (CBBankRecon.phrase); words in another script stand as the bank wrote them.
 * ⭐ NOTHING IS MATCHED OR KEPT HERE.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      ui (screen only)
 */
'use strict';
const BKSG = { least: 2, most: 6, at: -1, box: null };
const BKSG_STYLE = '.bkw-wordsof{position:relative}.bksg-list{position:absolute;z-index:40;box-sizing:border-box;width:max-content;max-width:min(380px,100%);max-height:320px;overflow:auto;background:var(--card,var(--paper));border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px color-mix(in srgb,var(--ink) 16%,transparent);padding:4px;text-align:start}' +
  '.bksg-row{display:block;min-height:44px;padding:5px 10px;border-radius:8px;cursor:pointer;overflow-wrap:anywhere}.bksg-row b{display:block}.bksg-row span{display:block;font-size:12px;color:var(--faint,var(--ink))}' +
  '.bksg-row:hover,.bksg-row[aria-selected=true]{background:color-mix(in srgb,var(--accent) 14%,transparent)}';

/** the name a narration stands for: the engine's payee words; a narration in another script than Latin stands as written (the engine's words are Latin letters only) */
function bksgName(narration, phrase) {
  const written = String(narration || '').replace(/^Bank statement [^:]*:\s*/i, '').replace(/\s+/g, ' ').trim();
  return /(?![\p{Script=Latin}])\p{Letter}/u.test(written) ? written.slice(0, 60) : phrase(written);
}
/** one row per name: { name, books, lines, ledger, day, amount_minor, seen } — books/ledger/day from the books' answers, lines/amount/seen from the statement */
function bksgNames(answers, lines, phrase) {
  const found = new Map();
  const of = (narration) => {
    const name = bksgName(narration, phrase), key = name.toLowerCase();
    if (!key) return null;
    if (!found.has(key)) found.set(key, { name, books: 0, lines: 0, ledger: '', day: '', amount_minor: null, seen: '' });
    return found.get(key);
  };
  (answers || []).forEach((answer) => {
    const row = of(answer.narration);
    if (!row) return;
    row.books += Number(answer.n) || 0; /* sum-ok: a count of entries, not money */
    if (String(answer.last_date) > row.day) Object.assign(row, { day: String(answer.last_date), ledger: answer.account_name || '' });
  });
  (lines || []).forEach((line) => {
    const row = of(line.narration);
    if (!row) return;
    row.lines += 1;
    if (String(line.date) >= row.seen) Object.assign(row, { seen: String(line.date), amount_minor: line.debit_minor || line.credit_minor || 0 });
  });
  /* a posted line stands in both reads, so the two counts are never added: the books' own count, else the statement's */
  return Array.from(found.values(), (row) => Object.assign(row, { count: row.books || row.lines }));
}
/** what the typed letters find: from two letters, the names that hold them, a word's beginning first, then the most lines; names already in the rule are left out */
function bksgFound(names, typed, taken) {
  const sought = String(typed || '').trim().toLowerCase(), held = new Set((taken || []).map((word) => word.toLowerCase()));
  if (sought.length < BKSG.least) return [];
  const begins = (row) => ((' ' + row.name.toLowerCase()).includes(' ' + sought) ? 0 : 1);
  return names.filter((row) => row.name.toLowerCase().includes(sought) && !held.has(row.name.toLowerCase()))
    .sort((a, b) => begins(a) - begins(b) || b.count - a.count || a.name.localeCompare(b.name)).slice(0, BKSG.most);
}
/** the other rule that already takes this name, or null: one whose word stands in it */
function bksgHolder(name, rules, self) {
  const low = name.toLowerCase();
  return (rules || []).find((rule) => rule.id !== self && rule.on !== false && rule.words.some((word) => word && low.includes(String(word).toLowerCase()))) || null;
}
/** the kept rules with their words: the written ones and the taught ones */
function bksgRules() {
  const written = (BANK_RULES.conditions || []).map((rule) => ({ id: rule.id, on: rule.on, words: bkwNames(rule.when), answer: rule }));
  return written.concat((BANK_RULES.rows || []).map((rule) => ({ id: rule.id, on: rule.on, words: [rule.has], answer: rule })));
}
/** one option: the name, how many lines, the ledger it last went to, the last amount; a name another rule holds says so */
function bksgRowHTML(row, index, holder) {
  const said = [row.count === 1 ? tx('1 line') : txf('{n} lines', { n: row.count }), row.ledger, row.amount_minor ? bkbFig(row.amount_minor, BANK_PAGE.stmtCur) : ''].filter(Boolean);
  if (holder) said.push(txf('in the rule {rule}', { rule: bkwAnswerWords(holder.answer) }));
  return '<div data-cbsid="CMP079-B03" role="option" id="bksg-o' + index + '" class="bksg-row" data-testid="bkw-suggest-row" data-name="' + esc(row.name) + '"><b>' + esc(row.name) + '</b><span>' + esc(said.join(' · ')) + '</span></div>';
}
/** the list of one box, made the first time it is needed */
function bksgList(box) {
  let list = box.parentNode.querySelector('.bksg-list');
  if (list) return list;
  if (!document.getElementById('bksg-style')) document.head.insertAdjacentHTML('beforeend', '<style id="bksg-style">' + BKSG_STYLE + '</style>');
  list = document.createElement('div');
  list.id = box.id + '_names';
  list.className = 'bksg-list';
  list.hidden = true;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', tx('Names in your bank lines'));
  list.setAttribute('data-testid', 'bkw-suggest');
  box.after(list);
  cbComboPresses(list, (row) => bksgTake(box, row));
  Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': list.id, autocomplete: 'off' }).forEach(([name, value]) => box.setAttribute(name, value));
  return list;
}
/** the bank whose answers name the rows: the open statement's, else the shop's first bank account (the rules page opened on its own) */
const bksgAccount = () => String(bkshStatementAccount().code || bkwAccount() || (bkbBanks(BANK_PAGE.accts || [])[0] || {}).code || '');
/** the names this page has read; asked only when the engine is here (bksgPaint) */
function bksgKnown() {
  const code = bksgAccount(), pack = typeof CBRegulation !== 'undefined' && bkbCountry() ? CBRegulation.resolve({ country: bkbCountry() }) : undefined;
  return bksgNames(BANK_ANSWERS.rows[code], BANK_PAGE.parsed && BANK_PAGE.parsed.lines, (narration) => CBBankRecon.phrase(narration, pack)); /* the book's own country words come off the front */
}
const bksgLost = () => '<p class="pe-warn" role="alert" data-testid="bkw-suggest-lost">' + esc(tx('The names from your bank lines could not load. Reload the page.')) + '</p>';
/** draw (or take away) the list of a box for what stands in it; no match, no list; an engine that did not load is said */
function bksgPaint(box) {
  const engine = bkwEngine('CBBankRecon', () => { if (document.activeElement === box) bksgPaint(box); });
  if (engine !== 'here') return cbComboPaint(box, bksgList(box), engine === 'lost' ? bksgLost() : '');
  const taken = Array.from(document.querySelectorAll('[id^="bkw_kept"]')).flatMap((kept) => bkwSplitWords(kept.value));
  const rows = bksgFound(bksgKnown(), box.value, taken), list = bksgList(box), rules = rows.length ? bksgRules() : [];
  cbComboPaint(box, list, rows.map((row, at) => bksgRowHTML(row, at, bksgHolder(row.name, rules, WRITTEN.id))).join(''));
  BKSG.at = cbComboMark(box, list, BKSG.at);
}
function bksgClose(box) {
  BKSG.at = -1;
  const list = box.parentNode && box.parentNode.querySelector('.bksg-list');
  if (list) cbComboPaint(box, list, '');
}
/** the pressed name becomes a chip, by the box's own way of making one */
function bksgTake(box, row) {
  if (!row) return false; /* nothing chosen: Enter keeps what was typed */
  const number = Number(box.id.replace('bkw_value', ''));
  box.value = bkwJoinWords([row.getAttribute('data-name')]);
  bksgClose(box);
  bkwWordsCommit(number);
  box.focus();
  return true;
}
function bksgKey(event, box) {
  const list = bksgList(box), open = !list.hidden;
  if (event.key === 'Enter' && BKSG.at < 0) return bksgClose(box);
  cbComboKey(event, open, {
    move: (step) => { if (!open) return bksgPaint(box); BKSG.at = Math.max(-1, BKSG.at + step); bksgPaint(box); },
    take: () => bksgTake(box, list.querySelectorAll('[role="option"]')[BKSG.at]),
    close: () => bksgClose(box)
  });
}
/** the rule form draws its boxes again and again: the page is listened to once, and only its word boxes are answered */
function bksgListen(page) {
  const on = (name, does) => page.addEventListener(name, (event) => { const box = event.target; if (box && box.classList && box.classList.contains('bkw-words')) does(event, box); }, true);
  on('input', (event, box) => { BKSG.at = -1; bksgPaint(box); });
  on('keydown', (event, box) => bksgKey(event, box));
  on('focusout', (event, box) => bksgClose(box));
  on('focusin', async (event, box) => { BKSG.at = -1; await bkaLoad(bksgAccount()); if (box.value && document.activeElement === box) bksgPaint(box); }); /* the books' answers, read once per account; a rules page opened on its own has not asked yet */
}
if (typeof document !== 'undefined' && document.addEventListener) bksgListen(document);
if (typeof module !== 'undefined') module.exports = { bksgName, bksgNames, bksgFound, bksgHolder };
