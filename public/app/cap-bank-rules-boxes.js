/* app/cap-bank-rules-boxes.js — the brackets of a rule, shown: several words as chips ("or"), several sets of conditions as numbered boxes ("OR"), and the one short sentence of both (the owner, 31 Dec 2026)
 * ID        BKS029
 * OWNS      bkwSplitWords / bkwJoinWords · bkwWordsBox(number, cond) (the chips) · bkwBoxHtml(set, sets, rows) · bkwShort(set, match) + bkwOccasions(when) (every sentence's brackets) · bkwUpSaid(limit) (what happens above the amounts)
 * CALLED BY cap-bank-rules-when.js (words) · cap-bank-written-rules.js (the form) · cap-bank-rules-post.js (the sentence under Then) · cap-bank-rules-try.js
 * ⭐ NOTHING IS MATCHED HERE: which line fits is the engine's answer alone.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (says which lines a rule takes)
 */
'use strict';
/** the words typed, commas between several; a word in "double quotes" keeps its comma */
const bkwSplitWords = (text) => (String(text || '').match(/"[^"]*"|[^,]+/g) || []).map((one) => one.trim().replace(/^"(.*)"$/, '$1').trim()).filter(Boolean);
const bkwJoinWords = (words) => words.map((word) => (word.includes(',') ? '"' + word + '"' : word)).join(', ');

/** the chips of the committed words, "or" between them ("nor" for words the line must not have) */
function bkwChipsHtml(number, kept, how) {
  const joint = how === 'not' ? tx('nor') : tx('or');
  return bkwSplitWords(kept).map((word, at) => (at ? '<i class="bkw-joint">' + esc(joint) + '</i>' : '') + '<span class="bkw-chip" data-testid="bkw-chip' + number + '">' + esc(word) +
    '<button data-cbsid="CMP005" type="button" data-testid="bkw-chip-out' + number + '" data-number="' + number + '" data-at="' + at + '" aria-label="' + esc(txf('Remove {word}', { word })) + '" onclick="bkwChipOut(Number(this.dataset.number), Number(this.dataset.at))">×</button></span>').join('');
}
/** the words of a text condition: one word stands in its box; several stand as chips, with the box for the next one */
function bkwWordsBox(number, cond) {
  const words = bkwSplitWords(cond.v), many = words.length > 1, commit = 'bkwWordsCommit(' + number + ')';
  return '<span class="bkw-wordsof"><span id="bkw_chips' + number + '">' + (many ? bkwChipsHtml(number, cond.v, cond.how) : '') + '</span>' +
    '<input class="inp" hidden id="bkw_kept' + number + '" value="' + esc(many ? cond.v : '') + '">' +
    '<input data-cbsid="BKS017-I01" class="inp bkw-words" id="bkw_value' + number + '" data-testid="bkw-value' + number + '" maxlength="200" value="' + esc(many ? '' : bkwJoinWords(words)) + '" aria-label="' + esc(tx('Value')) + '"' +
    (many ? ' placeholder="' + esc(tx('another word')) + '"' : '') + ' oninput="bkwWordsTyped(this, ' + number + ')" onchange="' + commit + '" onkeydown="if (event.key === \'Enter\') { event.preventDefault(); ' + commit + '; }">' +
    '<button data-cbsid="CMP005" type="button" class="bkw-t" data-testid="bkw-word-add' + number + '" onclick="bkwWordMore(' + number + ')">' + esc(tx('+ or word')) + '</button></span>';
}
/** a comma typed outside quotes ends a word */
function bkwWordsTyped(box, number) {
  if (/,\s*$/.test(box.value) && box.value.split('"').length % 2) bkwWordsCommit(number);
}
/** the committed words and the box of one row, drawn again; the rows around it stay as they are */
function bkwWordsPaint(number, words) {
  const kept = document.getElementById('bkw_kept' + number), box = document.getElementById('bkw_value' + number), how = bkwField('bkw_how' + number);
  kept.value = bkwJoinWords(words);
  box.value = '';
  box.placeholder = tx('another word');
  document.getElementById('bkw_chips' + number).innerHTML = bkwChipsHtml(number, kept.value, how);
  bkwCount();
}
/** every word of one row: the chips and what stands in the box */
const bkwWordsOf = (number) => bkwSplitWords(bkwField('bkw_kept' + number)).concat(bkwSplitWords(bkwField('bkw_value' + number)));
/** what stands in the box joins the chips, once there is more than one word */
function bkwWordsCommit(number) {
  const words = bkwWordsOf(number);
  if (words.length > 1) bkwWordsPaint(number, words);
  else bkwCount();
}
/** "+ or word": what is in the box becomes a chip and the box waits for the next */
function bkwWordMore(number) {
  const words = bkwWordsOf(number);
  if (words.length) bkwWordsPaint(number, words);
  document.getElementById('bkw_value' + number).focus();
}
function bkwChipOut(number, at) {
  const words = bkwWordsOf(number);
  words.splice(at, 1);
  bkwWordsPaint(number, words);
}

/** one set of conditions as a numbered box; with one set there is no box */
function bkwBoxHtml(set, sets, rows) {
  if (sets < 2) return '<div class="bkw-set">' + rows + '</div>';
  return (set ? '<div class="bkw-between" data-testid="bkw-between">' + esc(tx('OR')) + '</div>' : '') + '<div class="bkw-set bkw-box" data-testid="bkw-box' + (set + 1) + '"><div class="bkw-boxhead"><b>' + esc(txf('{n} · all of these', { n: set + 1 })) + '</b>' +
    '<button data-cbsid="BKS029-B05" type="button" class="bkw-x" data-testid="bkw-drop' + (set + 1) + '" data-set="' + set + '" onclick="bkwDropSet(Number(this.dataset.set))" aria-label="' + esc(txf('Remove box {n}', { n: set + 1 })) + '">×</button></div>' + rows + '</div>';
}
function bkwDropSet(set) {
  bkwRead();
  WRITTEN.conds = WRITTEN.conds.filter((cond) => bkwIsGiven(cond) || (cond.set || 0) !== set);
  bkwDrawRows();
}

/** one text test in the fewest words, its own bracket around several */
function bkwShortText(test) {
  const words = test.values || [test.value], many = words.length > 1;
  if (test.op === 'not') return many ? txf('none of: {words}', { words: words.join(', ') }) : txf('not {words}', { words: words[0] });
  const said = many ? '(' + words.join(' ' + tx('or') + ' ') + ')' : words[0];
  const led = { is: 'exactly {words}', starts: 'starts with {words}' }[test.op];
  const how = led ? txf(led, { words: said }) : said;
  return test.field === 'reference' ? txf('reference {words}', { words: how }) : how;
}
/** an amount range in the fewest words; '' when the set names none */
function bkwShortAmount(set) {
  const money = (minor) => bkMoney(minor, bkCur()), low = set.amount_from, high = set.amount_to;
  if (low != null && low === high) return txf('exactly {amount}', { amount: money(low) });
  if (low != null && high != null) return txf('{from} to {to}', { from: money(low), to: money(high) });
  if (low != null) return txf('from {amount}', { amount: money(low) });
  return high != null ? txf('up to {amount}', { amount: money(high) }) : '';
}
/** one set in the fewest words */
function bkwShort(set, match) {
  const month = set.month_total_to_minor != null ? txf('month total up to {amount}', { amount: bkMoney(set.month_total_to_minor, bkCur()) }) : '';
  return (set.text || []).map(bkwShortText).concat(bkwShortAmount(set), month).filter(Boolean).join(' ' + (match === 'any' ? tx('or') : tx('and')) + ' ');
}
/** a rule has brackets to show: several boxes, or several words in one condition */
const bkwBracketed = (when) => !!(when.any_of || []).length || (when.text || []).some((test) => (test.values || []).length > 1);
/** the boxes of a rule, each in its brackets, "or" between them */
function bkwOccasions(when) {
  const sets = [when].concat(when.any_of || []);
  if (sets.length < 2) return bkwShort(when, when.match);
  return sets.map((set, at) => '(' + bkwShort(set, at ? 'all' : when.match) + ')').join(' ' + tx('or') + ' ');
}
/** what stands under Given for every box */
const bkwGivenSaid = (when) => [when.account ? bkwBankName(when.account) : '', when.day_from != null || when.day_to != null ? txf('day {from} to {to} of the month', { from: when.day_from || 1, to: when.day_to || 31 }) : ''].filter(Boolean).join(', ');
/** the line above "Then": on which occasions the rule takes a line, box by box, and what stands for all of them */
function bkwOccasionsPaint(draft) {
  const node = document.getElementById('bkw_occ');
  if (!node) return;
  const when = draft && draft.when;
  node.hidden = !when || !bkwBracketed(when);
  if (node.hidden) return;
  const posts = !WRITTEN.only && bkwField('bkw_auto') === 'post', sets = [when].concat(when.any_of || []), given = bkwGivenSaid(when);
  if (sets.length < 2) {
    node.textContent = txf(posts ? 'Posts when: {words}' : 'Takes a line when: {words}', { words: bkwShort(when, when.match) });
    return;
  }
  const boxes = sets.map((set, at) => '(' + (at + 1) + ') ' + bkwShort(set, at ? 'all' : when.match)).join(', ' + tx('or') + ' ');
  node.textContent = txf(posts ? 'Posts on {n} occasions: {boxes}' : 'Takes a line on {n} occasions: {boxes}', { n: sets.length, boxes }) + (given ? '. ' + txf('Given {given}, for all boxes.', { given }) : '');
}

/** the highest amount each box takes, as the screen has it: 0 where a box sets none */
function bkwBoxUpTos() {
  return Array.from({ length: bkwSets() }, (_, set) => {
    const at = WRITTEN.conds.findIndex((cond) => !bkwIsGiven(cond) && (cond.set || 0) === set && cond.what === 'amount' && ['to', 'between', 'exact'].includes(cond.how));
    if (at < 0) return 0;
    const cond = WRITTEN.conds[at], second = cond.how === 'between';
    return bkwTyped(bkwField((second ? 'bkw_upper' : 'bkw_value') + (at + 1)) || (second ? cond.w : cond.v) || '');
  });
}
/** what happens up to the limit and above it, true for the rule as it stands */
function bkwUpSaid(limit) {
  if (!(limit > 0)) return tx('Type the highest amount.');
  const upTos = bkwBoxUpTos(), money = (minor) => bkMoney(minor, bkCur()), first = txf('Up to {amount} it posts by itself.', { amount: money(limit) });
  if (upTos.length > 1) return [first].concat(upTos.map((most, at) => (most > 0 && most <= limit
    ? txf('Above {amount} box {n} leaves it.', { amount: money(most), n: at + 1 })
    : txf('Above {amount} box {n} waits for you.', { amount: money(limit), n: at + 1 })))).join(' ');
  if (upTos[0] > 0 && limit > upTos[0]) return txf('The rule only takes payments up to {amount}, so nothing above that reaches it.', { amount: money(upTos[0]) });
  if (upTos[0] === limit) return first + ' ' + tx('Above that the rule leaves it, because the same amount stands in When.');
  return txf('Up to {amount} it posts by itself. Above that, it waits for you.', { amount: money(limit) });
}
/** one set only, and When stops where posting stops: the press that takes the amount out, so a larger line is suggested */
function bkwOfferOut(limit) {
  const press = document.getElementById('bkw_amount_out');
  if (!press) return;
  const upTos = bkwBoxUpTos();
  press.hidden = !(bkwField('bkw_auto') === 'post' && upTos.length === 1 && limit > 0 && upTos[0] === limit);
}
function bkwAmountOut() {
  bkwRead();
  WRITTEN.conds = WRITTEN.conds.filter((cond) => cond.what !== 'amount');
  bkwDrawRows();
  bkwFollow();
}
