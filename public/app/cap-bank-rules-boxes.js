/* app/cap-bank-rules-boxes.js — the brackets of a rule, shown: several words as chips ("or"), several sets of conditions as numbered boxes ("OR"), and the one short sentence of both (the owner, 31 Dec 2026)
 * ID        BKS029
 * OWNS      bkwWordsBox(number, cond) (the chips) · bkwBoxHtml(set, sets, rows) · bkwShort(set, match) + bkwOccasions(when) (every sentence's brackets) · bkwUpSaid(limit) (what happens above the amounts)
 * CALLED BY cap-bank-rules-when.js (words) · cap-bank-written-rules.js (the form) · cap-bank-rules-post.js (the sentence under Then) · cap-bank-rules-try.js
 * ⭐ NOTHING IS MATCHED HERE: which line fits is the engine's answer alone.
 * FLOW      a condition typed ──▶ chips and boxes drawn ──▶ bkwRead reads them ──▶ the one bracketed sentence
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (says which lines a rule takes)
 */
'use strict';
/** how many names one condition holds (the server's own figure today, MOST_WORDS) and how many chips stand before "{n} more" */
const BKW_CHIPS = { most: 40, shown: 12, marked: 0, undo: {}, open: {} };
/** the chips of the committed words, "or" between them ("nor" for words the line must not have). The only word of a condition has no "×": taking it would widen the rule */
function bkwChipsHtml(number, kept, how) {
  const joint = how === 'not' ? tx('nor') : tx('or'), words = bkwSplitWords(kept), some = BKW_CHIPS.open[number] ? words.length : BKW_CHIPS.shown;
  const chip = (word, at) => '<span class="bkw-chip" data-testid="bkw-chip' + number + '" data-word="' + esc(word) + '">' +
    '<button data-cbsid="CMP005" type="button" class="bkw-chip-word" data-testid="bkw-chip-change' + number + '" data-number="' + number + '" data-at="' + at + '" aria-label="' + esc(txf('Change {word}', { word })) + '" onclick="bkwChipChange(Number(this.dataset.number), Number(this.dataset.at))">' + esc(word) + '</button>' +
    (words.length > 1 ? '<button data-cbsid="CMP008" type="button" data-testid="bkw-chip-out' + number + '" data-number="' + number + '" data-at="' + at + '" aria-label="' + esc(txf('Remove {word}', { word })) + '" title="' + esc(txf('Remove {word}', { word })) + '" onclick="bkwChipOut(Number(this.dataset.number), Number(this.dataset.at))">×</button>' : '') + '</span>';
  const find = words.length > BKW_CHIPS.shown ? '<input data-cbsid="CMP005" class="inp bkw-find" data-testid="bkw-chip-find' + number + '" placeholder="' + esc(tx('Find a name')) + '" aria-label="' + esc(tx('Find a name')) + '" data-number="' + number + '" oninput="bkwChipFind(Number(this.dataset.number), this.value)">' : '';
  return find + words.slice(0, some).map((word, at) => (at ? '<i class="bkw-joint">' + esc(joint) + '</i>' : '') + chip(word, at)).join('') + (words.length > some
    ? '<button data-cbsid="CMP005" type="button" class="bkw-t" data-testid="bkw-chip-more' + number + '" data-number="' + number + '" onclick="bkwChipsAll(Number(this.dataset.number))">' + esc(txf('+ {count} more', { count: words.length - some })) + '</button>' : '');
}
/** every chip of a row in view, not only the first dozen */
function bkwChipsAll(number) {
  BKW_CHIPS.open[number] = true;
  bkwWordsPaint(number, bkwWordsOf(number));
}
/** only the chips with what is typed stay in view; a name past the first dozen is brought out to be found */
function bkwChipFind(number, typed) {
  if (!BKW_CHIPS.open[number]) {
    bkwChipsAll(number);
    const box = document.querySelector('[data-testid="bkw-chip-find' + number + '"]');
    box.value = typed;
    box.focus();
  }
  const sought = typed.trim().toLowerCase();
  document.querySelectorAll('[data-testid="bkw-chip' + number + '"]').forEach((chip) => {
    const gone = !!sought && !chip.dataset.word.toLowerCase().includes(sought);
    chip.hidden = gone;
    if (chip.previousElementSibling && chip.previousElementSibling.tagName === 'I') chip.previousElementSibling.hidden = gone;
  });
}
/** the words of a text condition: each a chip of its own, with the box for the next one */
function bkwWordsBox(number, cond) {
  const words = bkwSplitWords(cond.v);
  return '<span class="bkw-wordsof"><span class="bkw-chips" id="bkw_chips' + number + '">' + bkwChipsHtml(number, cond.v, cond.how) + '</span>' +
    '<input data-cbsid="BKS017-I01" class="inp" hidden id="bkw_kept' + number + '" value="' + esc(bkwJoinWords(words)) + '">' +
    '<input data-cbsid="BKS017-I01" class="inp bkw-words" id="bkw_value' + number + '" data-testid="bkw-value' + number + '" maxlength="200" value="" aria-label="' + esc(tx('Value')) + '" placeholder="' + esc(words.length ? tx('another word') : tx('type a name')) + '"' +
    ' data-number="' + number + '" oninput="bkwWordsTyped(this, Number(this.dataset.number))" onchange="bkwWordsCommit(Number(this.dataset.number))" onkeydown="bkwWordsKey(event, Number(this.dataset.number))">' +
    '<button data-cbsid="CMP005" type="button" class="bkw-t" data-testid="bkw-word-add' + number + '" data-number="' + number + '" onclick="bkwWordMore(Number(this.dataset.number))">' + esc(tx('+ or word')) + '</button>' +
    '<span class="bkw-gone" role="status" data-testid="bkw-gone' + number + '" id="bkw_gone' + number + '"></span></span>';
}
/** Enter makes a chip; Backspace in the empty box marks the last chip first and takes it out only on the next press */
function bkwWordsKey(event, number) {
  if (event.key === 'Enter') {
    event.preventDefault();
    return bkwWordsCommit(number);
  }
  const words = bkwWordsOf(number);
  if (event.key !== 'Backspace' || event.target.value || words.length < 2) return bkwChipMark(number, 0);
  event.preventDefault();
  if (BKW_CHIPS.marked !== number) return bkwChipMark(number, number);
  bkwChipOut(number, words.length - 1);
}
/** the last chip of a row marked, or no mark (0); the mark is said */
function bkwChipMark(number, marked) {
  BKW_CHIPS.marked = marked;
  const chips = document.querySelectorAll('[data-testid="bkw-chip' + number + '"]'), last = chips[chips.length - 1];
  chips.forEach((chip) => chip.classList.toggle('marked', chip === last && marked === number));
  if (marked && last) document.getElementById('bkw_gone' + number).textContent = txf('Press Backspace again to remove {word}.', { word: last.dataset.word });
}
/** a comma typed outside quotes ends a word */
function bkwWordsTyped(box, number) {
  if (/,\s*$/.test(box.value) && box.value.split('"').length % 2) bkwWordsCommit(number);
}
/** every word of one row: the chips and what stands in the box */
const bkwWordsOf = (number) => bkwSplitWords(bkwField('bkw_kept' + number)).concat(bkwSplitWords(bkwField('bkw_value' + number)));
/** the chips and the box of one row, drawn again; the rows around it stay as they are */
function bkwWordsPaint(number, words) {
  const kept = document.getElementById('bkw_kept' + number), box = document.getElementById('bkw_value' + number), how = bkwField('bkw_how' + number);
  kept.value = bkwJoinWords(words);
  box.value = '';
  box.placeholder = words.length ? tx('another word') : tx('type a name');
  BKW_CHIPS.marked = 0;
  document.getElementById('bkw_chips' + number).innerHTML = bkwChipsHtml(number, kept.value, how);
  document.getElementById('bkw_gone' + number).textContent = '';
  bkwCount();
}
/** what stands in the box becomes a chip; more than one condition may hold is said, and stays in the box */
function bkwWordsCommit(number) {
  const words = Array.from(new Set(bkwWordsOf(number)));
  if (!bkwField('bkw_value' + number)) return bkwCount();
  if (words.length > BKW_CHIPS.most) {
    document.getElementById('bkw_gone' + number).textContent = txf('A rule holds at most {n} names in one condition. Use "+ or when" for another box.', { n: BKW_CHIPS.most });
    return bkwCount();
  }
  bkwWordsPaint(number, words);
}
/** "+ or word": what is in the box becomes a chip and the box waits for the next */
function bkwWordMore(number) {
  bkwWordsCommit(number);
  document.getElementById('bkw_value' + number).focus();
}
/** a chip pressed: its word back in the box to correct */
function bkwChipChange(number, at) {
  const words = bkwWordsOf(number), word = words.splice(at, 1)[0];
  bkwWordsPaint(number, words);
  const box = document.getElementById('bkw_value' + number);
  box.value = word;
  box.focus();
  bkwCount();
}
/** one name out: said at once what that changes, with the way back; nothing is kept before Save */
function bkwChipOut(number, at) {
  const words = bkwWordsOf(number), word = words.splice(at, 1)[0], before = bkwWordsOf(number);
  bkwWordsPaint(number, words);
  BKW_CHIPS.undo[number] = before;
  const others = words.length;
  document.getElementById('bkw_gone' + number).innerHTML = esc(txf(others === 1 ? '{word} lines will wait for you. The other name stays as it is.' : '{word} lines will wait for you. The other {n} names stay as they are.', { word, n: others })) +
    ' <button data-cbsid="CMP005" type="button" class="bkw-t" data-testid="bkw-word-back' + number + '" data-number="' + number + '" onclick="bkwChipBack(Number(this.dataset.number))">' + esc(tx('Undo')) + '</button>';
}

/** Undo: the names as they were before the last one was taken out */
function bkwChipBack(number) {
  bkwWordsPaint(number, BKW_CHIPS.undo[number]);
}

/** one set of conditions as a numbered box; with one set there is no box */
function bkwBoxHtml(set, sets, rows) {
  if (sets < 2) return '<div class="bkw-set">' + rows + '</div>';
  return (set ? '<div class="bkw-between" data-testid="bkw-between">' + esc(tx('OR')) + '</div>' : '') + '<div class="bkw-set bkw-box" data-testid="bkw-box' + (set + 1) + '"><div class="bkw-boxhead"><b>' + esc(txf('{n} · all of these', { n: set + 1 })) + '</b>' +
    '<button data-cbsid="BKS029-B05" type="button" class="bkw-x" data-testid="bkw-drop' + (set + 1) + '" data-set="' + set + '" onclick="bkwDropSet(Number(this.dataset.set))" aria-label="' + esc(txf('Remove box {n}', { n: set + 1 })) + '" title="' + esc(txf('Remove box {n}', { n: set + 1 })) + '">×</button></div>' + rows + '</div>';
}
/** a box's own "posts up to", lower than the rule's: shown where there are boxes, or where the kept rule already has one, while the rule posts */
function bkwBoxToHtml(set, sets, conds) {
  const typed = (conds.find((cond) => cond.post) || {}).post || '';
  if (sets < 2 && !typed) return '';
  return '<div class="bkw-row bkw-boxto" data-testid="bkw-boxto' + (set + 1) + '"' + (bkwField('bkw_auto') === 'post' || typed ? '' : ' hidden') + '><span>' + esc(tx('This box posts by itself only up to (optional)')) + '</span> ' +
    bkMoneyInput({ id: 'bkw_boxto' + set, tid: 'bkw-boxto-in' + (set + 1), cur: bkCur(), text: typed, ph: '', w: '10em', on: 'bkwFollow()', extra: 'onblur="bkwTidy(this)" aria-label="' + esc(tx('This box posts by itself only up to (optional)')) + '"' }) + '</div>';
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
  const said = (minor) => bkMoney(minor, bkCur()), low = set.amount_from, high = set.amount_to;
  if (low != null && low === high) return txf('exactly {amount}', { amount: said(low) });
  if (low != null && high != null) return txf('{from} to {to}', { from: said(low), to: said(high) });
  if (low != null) return txf('from {amount}', { amount: said(low) });
  return high != null ? txf('up to {amount}', { amount: said(high) }) : '';
}
/** one set in the fewest words */
function bkwShort(set, match) {
  const month = set.month_total_to_minor != null ? txf('month total up to {amount}', { amount: bkMoney(set.month_total_to_minor, bkCur()) }) : '';
  const cap = set.post_to_minor != null ? ' (' + txf('posts only up to {amount}', { amount: bkMoney(set.post_to_minor, bkCur()) }) + ')' : '';
  return (set.text || []).map(bkwShortText).concat(bkwShortAmount(set), month).filter(Boolean).join(' ' + (match === 'any' ? tx('or') : tx('and')) + ' ') + cap;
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
  node.textContent = bkwOccasionsSaid(when);
}
/** that line's words */
function bkwOccasionsSaid(when) {
  const posts = !WRITTEN.only && bkwField('bkw_auto') === 'post', sets = [when].concat(when.any_of || []), given = bkwGivenSaid(when);
  if (sets.length < 2) return txf(posts ? 'Posts when: {words}' : 'Takes a line when: {words}', { words: bkwShort(when, when.match) });
  const boxes = sets.map((set, at) => '(' + (at + 1) + ') ' + bkwShort(set, at ? 'all' : when.match)).join(', ' + tx('or') + ' ');
  return txf(posts ? 'Posts on {n} occasions: {boxes}' : 'Takes a line on {n} occasions: {boxes}', { n: sets.length, boxes }) + (given ? '. ' + txf('Given {given}, for all boxes.', { given }) : '');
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
/** the box's own lower "posts up to" as typed; 0 where there is none */
const bkwBoxCap = (set) => bkwTyped(bkwField('bkw_boxto' + set)) || 0;
/** what happens up to the limit and above it, true for the rule as it stands */
function bkwUpSaid(limit) {
  if (!(limit > 0)) return tx('Type the highest amount.');
  const upTos = bkwBoxUpTos(), money = (minor) => bkMoney(minor, bkCur()), first = txf('Up to {amount} it posts by itself.', { amount: money(limit) });
  if (upTos.length > 1) return [first].concat(upTos.map((most, at) => bkwBoxSaid(most, at, limit))).join(' ');
  if (upTos[0] > 0 && limit > upTos[0]) return txf('The rule only takes payments up to {amount}, so nothing above that reaches it.', { amount: money(upTos[0]) });
  if (upTos[0] === limit) return first + ' ' + tx('Above that the rule leaves it, because the same amount stands in When.');
  return txf('Up to {amount} it posts by itself. Above that, it waits for you.', { amount: money(limit) });
}
/** one box of several: where it leaves a line, or where it holds one for a yes (its own lower figure first) */
function bkwBoxSaid(most, at, limit) {
  const cap = bkwBoxCap(at), stops = cap > 0 && cap < limit ? cap : limit, money = (minor) => bkMoney(minor, bkCur());
  if (most > 0 && most <= stops) return txf('Above {amount} box {n} leaves it.', { amount: money(most), n: at + 1 });
  return txf('Above {amount} box {n} waits for you.', { amount: money(stops), n: at + 1 });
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
