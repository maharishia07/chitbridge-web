/* app/cap-bank-rules-try.js — "Try this rule": while a rule is written, made-up lines at its edges and one line of the person's own, each with what the rule would do and why (the owner, 30 Dec 2026)
 * ID        BKS029
 * OWNS      bkwTryHtml() (the block of the form, always there) · bkwTryPaint() (said again on every change) · bkwTryLine(at) (an example into the boxes) · bkwEngine(name, again) (an engine here, still coming or lost: said, never an empty space)
 * CALLED BY cap-bank-written-rules.js (bkwFieldsHtml) · cap-bank-rules-fit.js (bkwCount)
 * FLOW      the form's when ──▶ CBBankRuleTry.examples (the lines) ──▶ CBBankReconMatch.ruled (taken or left) and .explain (each condition) ──▶ rows and words
 * ⭐ NOTHING IS WORKED OUT HERE: the answer and the reason are the engine's, the same that answer the real bank lines. Nothing is posted or kept.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (says what a rule would do)
 */
'use strict';
const BKW_TRY = { lines: [], shown: 8, lost: {}, timer: 0, all: false, signature: null, was: {}, now: {} };
const BKW_TRY_STYLE = '<style>.bkw-try{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin:8px 0}.bkw-try h3{margin:0 0 4px;font-size:14px}.bkw-try table{width:100%;border-collapse:collapse;font-size:13px}.bkw-try table{table-layout:fixed}.bkw-try td{padding:4px 4px;height:26px;border-top:1px solid var(--line);font-size:13px;overflow-wrap:anywhere}.bkw-try td:nth-child(2){width:96px}.bkw-try .pe-note{font-size:12px;font-weight:400;margin:0}.bkw-try .r{text-align:end;white-space:nowrap;font-variant-numeric:tabular-nums}' +
  '.bkw-try tr[data-at]{cursor:pointer}#bk_body .bkw-try td:first-child,.bkw-try td:first-child{white-space:normal;overflow-wrap:anywhere}.bkw-try [data-testid=bkw-try-why]{display:block}.bkw-try .yes{color:var(--ok,#1f7a4d);font-weight:600}.bkw-try .no{color:var(--red,#8f3a12);font-weight:600}.bkw-try .bkw-row .inp{min-height:36px}#bkw_try_words{flex:1 1 150px;min-width:0}#bkw_try_ref{flex:0 1 110px;min-width:0}#bkw_try_day{width:52px}.bkw-try td{vertical-align:top}.bkw-try td:nth-child(3){width:34%;padding-inline-start:16px}.bkw-try td:nth-child(4){width:30%;padding-inline-start:12px}.bkw-try tr.bkw-rest td{width:auto}' +
  '.bkw-was{display:block;font-weight:600;background:color-mix(in srgb,var(--accent) 16%,transparent);border-radius:4px;padding:0 4px;white-space:normal}.bkw-try td span{white-space:normal}' +
  '@media (max-width:700px){.bkw-try table,.bkw-try tbody{display:block}.bkw-try tr{display:grid;grid-template-columns:1fr auto;border-top:1px solid var(--line);padding:4px 0}.bkw-try tr td{width:auto!important;height:auto;border:0;padding:1px 0!important}.bkw-try td:nth-child(3),.bkw-try td:nth-child(4),.bkw-try tr.bkw-rest td{grid-column:1/-1}}' +
  '#bkw_try_said{min-height:44px}#bkw_try_said.lit{animation:bkw-lit .9s ease-out}@keyframes bkw-lit{from{background:color-mix(in srgb,var(--accent) 22%,transparent)}to{background:transparent}}@media (prefers-reduced-motion:reduce){#bkw_try_said.lit{animation:none}}' +
  '.bkw-try .bkw-try-answer{margin:6px 0 2px;font-size:15px}.bkw-try .bkw-try-answer span{white-space:normal}.bkw-try .bkw-try-marked{margin:2px 0;overflow-wrap:anywhere;white-space:pre-wrap}.bkw-try mark{background:color-mix(in srgb,var(--accent) 28%,transparent);color:inherit;border-radius:3px}.bkw-try h4{margin:10px 0 2px;font-size:12.5px;color:var(--muted)}</style>';
/** the one-condition rule of a set, as the form's own words say it */
function bkwTryWord(set, asked, when) {
  const text = asked.what === 'text' ? set.text[asked.at] : null;
  if (text) return bkwWhenWords({ match: 'all', text: [text] });
  if (asked.what === 'amount') return bkwWhenWords({ match: 'all', amount_from: set.amount_from, amount_to: set.amount_to });
  return bkwWhenWords(asked.what === 'account' ? { match: 'all', account: when.account } : { match: 'all', day_from: when.day_from, day_to: when.day_to });
}
/** the sets of a rule as they are said: "when", then each "or when" */
const bkwTrySets = (when) => [when].concat(when.any_of || []);
/** the engine's answer for one line: { taken, by: another rule that speaks first, sets } */
function bkwTryAnswer(line, draft) {
  const account = line.other_account ? '' : draft.when.account || bkwAccount(), first = bkwRuled(line, bkwAmong(draft), account);
  return { taken: !!bkwRuled(line, [draft], account), by: first && first.id !== draft.id ? first : null, sets: CBBankReconMatch.explain(draft.when, line, account) };
}
/** what really happens to a line under the rule as it stands in the form: 'leaves' | 'first' (another rule) | 'posts' | 'month' | 'waits' | 'suggests' */
function bkwTryKind(line, said) {
  if (!said.taken) return bkwTryAbove(line, bkwTryDraft()) ? 'above' : 'leaves';
  if (said.by) return 'first';
  const posts = !WRITTEN.only && bkwField('bkw_auto') === 'post', limit = posts ? CBMoney.toMinor(bkwField('bkw_limit').replace(/,/g, ''), bkCur()) : 0;
  if (!posts) return 'suggests';
  if (!(limit > 0) || CBBankReconMatch.overPostLimit(line, bkwTryLimit(line, limit))) return 'waits';
  return bkwWider(bkwTryDraft().when).month ? 'month' : 'posts';
}
/** a line over this rule's "up to" that would be filled in by it → the near answer; null when a kept rule takes it, or a near one of those posts elsewhere (the page's own words: CBBankNear) */
function bkwTryAbove(line, draft) {
  if (!draft) return null;
  const account = line.other_account ? '' : draft.when.account || bkwAccount(), rest = bkwAmong(draft).filter((rule) => rule.id !== draft.id);
  const mine = CBBankNear.all(line, [draft], account)[0], won = bkwRuled(line, rest, account);
  const to = draft.event ? draft.event.class : bkwField('bkw_post').split('|')[1];
  if (!mine || (won && !won.general) || CBBankNear.all(line, rest, account).some((other) => (other.rule.event || {}).class !== to)) return null;
  return mine;
}
/** the most this line may be to post by itself: the rule's figure, or a box's own lower one (the engine's postLimit) */
const bkwTryLimit = (line, limit) => CBBankRulePosting.postLimit(bkwTryDraft(), line, line.other_account ? '' : bkwTryDraft().when.account || bkwAccount(), limit);
/** the ledger chosen to post to, as the form names it */
function bkwTryLedger() {
  const key = bkwField('bkw_post').split('|')[1] || '', named = key ? bkwChoices(!WRITTEN.line.in).filter((one) => one.keys.includes(key))[0] : null;
  return named ? named.label : '';
}
/** the same outcome in the fewest words, for the "was" mark */
const bkwTryShort = (kind) => ({ leaves: tx('leaves it'), first: tx('another rule takes it'), posts: tx('posts by itself'), month: tx('posts by the month\'s total'), waits: tx('waits for you'), suggests: tx('suggests'), above: tx('fills it in') })[kind];
/** the outcome in a sentence's words, with its figure and its ledger */
function bkwTryWords(line, said, kind) {
  const amount = bkMoney(+line.debit_minor || +line.credit_minor, bkCur()), ledger = bkwTryLedger();
  if (kind === 'first') return txf('your rule "{name}" takes it first', { name: CBBankReconMatch.ruleName(said.by) });
  if (kind === 'posts') return ledger ? txf('posts {amount} to {ledger} by itself', { amount, ledger }) : txf('posts {amount} by itself', { amount });
  if (kind === 'waits') {
    const limit = CBMoney.toMinor(bkwField('bkw_limit').replace(/,/g, ''), bkCur());
    return limit > 0 ? txf('waits for you: above {amount}', { amount: bkMoney(bkwTryLimit(line, limit), bkCur()) }) : tx('waits for your yes');
  }
  if (kind === 'suggests') return tx('suggests, you accept');
  if (kind === 'above') return txf('fills in {ledger}: {why}', { ledger, why: CBBankNear.words(bkwTryAbove(line, bkwTryDraft()).limit_minor) });
  return bkwTryShort(kind);
}
const bkwTryMarkOf = (kind) => (kind === 'posts' || kind === 'month' || kind === 'suggests' ? '<span class="yes">✓ ' : kind === 'leaves' ? '<span class="no">✗ ' : '<span class="no">! ');
/** a change of the rule turned this line's outcome round: "was: … → now: …", kept until the rule changes again */
function bkwTryWas(key, kind) {
  const old = BKW_TRY.was[key];
  BKW_TRY.now[key] = kind;
  return WRITTEN.id && old && old !== kind ? ' <span class="bkw-was" data-testid="bkw-try-was">' + esc(txf('was: {old} → now: {new}', { old: bkwTryShort(old), new: bkwTryShort(kind) })) + '</span>' : '';
}
/** the rule as the form has it now; when it is another rule than last painted, what was said then is what "was" means */
function bkwTryMoved(draft) {
  const signature = JSON.stringify([draft.when, bkwField('bkw_auto'), bkwField('bkw_limit'), bkwField('bkw_post')]);
  if (BKW_TRY.signature !== null && BKW_TRY.signature !== signature) BKW_TRY.was = Object.assign({}, BKW_TRY.now);
  BKW_TRY.signature = signature;
}
/** what one box missed, in the fewest words */
const bkwTryMissed = (said, when, at) => said.sets[at].conditions.filter((one) => !one.holds).map((one) => bkwTryBit(bkwTrySets(when)[at], one, when)).join(' ' + tx('and') + ' ');
/** one condition of a box in the fewest words */
function bkwTryBit(set, asked, when) {
  if (asked.what === 'text') return bkwShortText(set.text[asked.at]);
  return asked.what === 'amount' ? bkwShortAmount(set) : bkwTryWord(set, asked, when);
}
/** why it is left: with one set what does not hold; with boxes, what each box missed, in the boxes' own order */
function bkwTryWhy(said, when) {
  if (said.sets.length > 1) return said.sets.map((set, at) => txf('{n} needs {what}', { n: at + 1, what: bkwTryMissed(said, when, at) })).join(' · ');
  return said.sets[0].conditions.filter((one) => !one.holds).map((one) => bkwTryWord(when, one, when)).join(' · ');
}
/** the sets of a rule for one line: the one that fits, or the nearest to fitting, first; in each, what does not hold first */
function bkwTryNearest(said) {
  const missed = (set) => set.conditions.filter((one) => !one.holds).length; /* sum-ok: a count of conditions */
  return said.sets.map((set, at) => ({ at, fits: set.fits, conditions: set.conditions.slice().sort((a, b) => Number(a.holds) - Number(b.holds)), missed: missed(set) })).sort((a, b) => Number(b.fits) - Number(a.fits) || a.missed - b.missed); /* sum-ok: a count of conditions */
}
/** every condition of every box, ticked or crossed, in the order the form has them */
function bkwTryEach(said, when) {
  const many = said.sets.length > 1, joint = ' <b>' + esc(when.match === 'any' ? tx('or') : tx('and')) + '</b> ';
  return said.sets.map((set, at) => '<div data-testid="bkw-try-set">' + '<b>' + esc(many ? String(at + 1) : tx('When')) + '</b> ' +
    set.conditions.map((one) => '<span class="' + (one.holds ? 'yes' : 'no') + '">' + (one.holds ? '✓' : '✗') + '</span> ' + esc(bkwTryWord(bkwTrySets(when)[at], one, when))).join(joint) + '</div>').join('');
}
/** "this rule takes it"; with boxes, which box took it */
function bkwTryTaken(said, when) {
  if (!said.taken) return tx('this rule') + ' ';
  const at = said.sets.findIndex((set) => set.fits);
  if (said.sets.length < 2 || at < 0) return tx('this rule takes it') + ': ';
  return txf('taken by {n}: {words}', { n: at + 1, words: bkwShort(bkwTrySets(when)[at], at ? 'all' : when.match) }) + ', ';
}
/** where in the typed words the rule's words stand, for marking only (the verdict is the engine's): capitals and runs of spaces count for nothing, as in the engine */
function bkwTryFound(typed, said, when) {
  const best = bkwTryNearest(said)[0];
  return best.conditions.filter((one) => one.holds && one.what === 'text').map((one) => bkwTrySets(when)[best.at].text[one.at]).filter((test) => test.field !== 'reference' && test.op !== 'not').map((test) => {
    for (const word of test.values || [test.value]) {
      const found = new RegExp(String(word).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'i').exec(typed);
      if (found) return { from: found.index, to: found.index + found[0].length, op: test.op };
    }
    return null;
  }).filter(Boolean).sort((a, b) => a.from - b.from);
}
/** the typed words with the matching part marked */
function bkwTryMarked(typed, found) {
  let at = 0;
  const parts = found.map((part) => { if (part.from < at) return ''; const html = esc(typed.slice(at, part.from)) + '<mark>' + esc(typed.slice(part.from, part.to)) + '</mark>'; at = part.to; return html; });
  return parts.join('') + esc(typed.slice(at));
}
/** the words pass only because "has" is loose: letters or digits are joined on to the rule's word */
const bkwTryLoose = (typed, found) => found.some((part) => part.op !== 'is' && (/[\p{L}\p{N}]/u.test(typed.charAt(part.from - 1)) || /[\p{L}\p{N}]/u.test(typed.charAt(part.to))));
/** said after the answer while the form holds changes that are not saved */
const bkwTryUnsaved = () => (typeof bkpMoved === 'function' && bkpMoved() ? ' <span class="pe-note" data-testid="bkw-try-unsaved">' + esc(tx('with your changes, not saved yet')) + '</span>' : '');
/** what an untouched copy says instead of a verdict; else nothing */
function bkwTrySameHtml() {
  const source = typeof bkrcpSame === 'function' && bkrcpSame();
  return source ? '<p class="bkw-try-answer" data-testid="bkw-try-same">' + esc(txf('Still the same as your rule {name}. Change the name or the amount.', { name: CBBankReconMatch.ruleName(source) })) + '</p>' : '';
}
/** the answer for the person's own line (until one is typed, the rule's own words): the sentence, then why */
function bkwTryOwnHtml(draft) {
  const typedLine = bkwTryOwn(draft.side), line = typedLine || BKW_TRY.lines[0];
  const hint = typedLine ? '' : '<p class="pe-note" data-testid="bkw-try-type">' + esc(tx('Type a line as your bank writes it, and an amount.')) + '</p>';
  if (!line) return hint;
  const said = bkwTryAnswer(line, draft), kind = bkwTryKind(line, said), typed = typedLine ? line.narration : '', found = typed ? bkwTryFound(typed, said, draft.when) : [];
  const amount = line.debit_minor || line.credit_minor, name = [line.narration || line.ref, amount ? bkwTryMoney(line) : ''].filter(Boolean).join(', ');
  const unsaved = bkwTryUnsaved();
  return '<p class="bkw-try-answer" data-testid="bkw-try-own"><b>' + esc(name) + '</b>: ' + bkwTryMarkOf(kind) + esc(bkwTryTaken(said, draft.when)) + esc(bkwTryWords(line, said, kind)) + '</span>' + bkwTryWas(typedLine ? 'own:' + name : 'own', kind) + unsaved + '</p>' +
    bkwTryOwnBelow(typed, found, bkwTryEach(said, draft.when)) + hint;
}
/** under that sentence: the typed words marked, what each box says, and the word about words inside other words */
function bkwTryOwnBelow(typed, found, each) {
  if (!typed) return each;
  const loose = bkwTryLoose(typed, found) ? '<p class="pe-note" data-testid="bkw-try-loose">' + esc(tx('To take only exactly these words choose "is exactly".')) + '</p>' : '';
  return '<p class="bkw-try-marked" data-testid="bkw-try-marked">' + bkwTryMarked(typed, found) + '</p>' + each + loose;
}
/** said again on every change, also when the answer stays the same: a short "checking", then the answer lights up (read out once) */
function bkwTryAgain(html) {
  const said = document.getElementById('bkw_try_said'), checking = document.getElementById('bkw_try_checking');
  clearTimeout(BKW_TRY.timer);
  said.textContent = '';
  said.classList.remove('lit');
  checking.hidden = false;
  BKW_TRY.timer = setTimeout(() => {
    checking.hidden = true;
    said.innerHTML = html;
    said.classList.add('lit');
  }, 220);
}
const bkwTryMoney = (line) => bkMoney(+line.debit_minor || +line.credit_minor, bkCur());
/** what an example shows, and how telling it is (the lower, the earlier) */
const BKW_CASES = () => ({
  fits: [0, tx('exactly these words')], joined: [1, tx('something joined on')], words: [2, tx('another name')], above: [3, tx('just over the limit')], under: [4, tx('just under the limit')],
  around: [5, tx('more words before and after')], one: [6, tx('only one of the words')], day: [7, tx('another day')], account: [8, tx('another bank account')], not: [9, tx('a word it must not have')],
  cross: [0, tx('the other box\'s amount')], word: [0.5, tx('another of its words')], below: [11, tx('just under the lower limit')], from: [12, tx('at the lower limit')] });
/** the lines the engine does not make, each the set's own fitting line with one thing changed (only the line is made here; the verdict is the engine's) */
function bkwTryVariants(when, fitted) {
  const set = bkwTrySets(when)[fitted.set], line = fitted.line, named = (set.text || []).filter((test) => test.field !== 'reference' && test.op !== 'not')[0], made = [];
  const variant = (about, change) => made.push({ set: fitted.set, about, line: Object.assign({}, line, change) });
  if (named) {
    variant('joined', { narration: line.narration + '1' });
    variant('around', { narration: 'PAYMENT ' + line.narration + ' 0042' });
    const words = String((named.values || [named.value])[0]).trim().split(/\s+/);
    if (words.length > 1) variant('one', { narration: words[0] });
  }
  if (set.amount_to != null && set.amount_to > 1) variant('under', line.debit_minor ? { debit_minor: set.amount_to - 1 } : { credit_minor: set.amount_to - 1 }); /* sum-ok: the smallest step inside the edge, a made-up line */
  if (when.account && fitted.set === 0) variant('account', { other_account: true });
  return made;
}
/** every word of the first condition that names words, on the fitting line */
function bkwTryWordLines(when, fit) {
  const set = bkwTrySets(when)[fit.set], named = (set.text || []).filter((test) => test.field !== 'reference' && test.op !== 'not')[0];
  if (!named || !named.values) return [];
  return named.values.slice(1).map((word) => ({ set: fit.set, about: 'word', line: Object.assign({}, fit.line, { narration: fit.line.narration.replace(named.values[0], word) }) }));
}
/** each box's words with another box's amount: the line that shows where the brackets are */
function bkwTryCrossLines(when, fits) {
  return [].concat.apply([], fits.map((fit) => fits.map((other) => bkwTrySets(when)[other.set]).filter((set) => set !== bkwTrySets(when)[fit.set] && set.amount_to != null && set.amount_to !== bkwTrySets(when)[fit.set].amount_to) /* sum-ok: picks examples, no figure */
    .map((set) => ({ set: fit.set, about: 'cross', line: Object.assign({}, fit.line, fit.line.debit_minor ? { debit_minor: set.amount_to } : { credit_minor: set.amount_to }) }))));
}
/** every example of this rule, box by box, the most telling first; "another name" once for the whole rule */
function bkwTryCases(draft) {
  const unit = CBMoney.toMinor('1', bkCur()), made = CBBankRuleTry.examples(draft.when, { side: draft.side, month: bkToday().slice(0, 7), unit, other: tx('ANOTHER NAME') });
  const fits = made.filter((one) => one.about === 'fits'), more = [].concat.apply([], fits.map((fit) => bkwTryVariants(draft.when, fit).concat(bkwTryWordLines(draft.when, fit))));
  const all = made.concat(more, bkwTryCrossLines(draft.when, fits)), rank = BKW_CASES();
  const once = all.filter((one, at) => one.about !== 'words' || all.findIndex((other) => other.about === 'words') === at).filter((one, at, list) => list.findIndex((other) => other.line.narration === one.line.narration && other.line.debit_minor === one.line.debit_minor && other.line.credit_minor === one.line.credit_minor && other.line.date === one.line.date && !!other.line.other_account === !!one.line.other_account) === at); /* sum-ok: picks examples, no figure */
  return once.sort((a, b) => a.set - b.set || rank[a.about][0] - rank[b.about][0]); /* sum-ok: an order of rows */
}
/** one example: the line, its amount, what happens, and what it shows */
function bkwTryRow(one, at, draft, days) {
  const line = one.line, said = bkwTryAnswer(line, draft), kind = bkwTryKind(line, said);
  const shows = BKW_CASES()[one.about][1];
  const why = said.taken ? '' : ' <span data-testid="bkw-try-why">· ' + esc(said.sets.length > 1 ? bkwTryWhy(said, draft.when) : txf('needs: {conditions}', { conditions: bkwTryWhy(said, draft.when) })) + '</span>';
  return '<tr data-at="' + at + '" data-testid="bkw-try-row" title="' + esc(tx('Try this line')) + '" onclick="bkwTryLine(Number(this.dataset.at))"><td>' + esc(line.narration) + (line.ref ? ' <span class="pe-note">' + esc(txf('reference {ref}', { ref: line.ref })) + '</span>' : '') +
    (days ? ' <span class="pe-note">' + esc(bkDate(line.date)) + '</span>' : '') + '</td><td class="r">' + esc(bkwTryMoney(line)) + '</td><td>' + bkwTryMarkOf(kind) + esc(bkwTryWords(line, said, kind)) + '</span>' + bkwTryWas(one.set + ':' + one.about, kind) + '</td><td class="pe-note">' + esc(shows) + why + '</td></tr>';
}
/** the examples table: the first eight (shared out between the boxes, each under its number), then "n more" */
function bkwTryRows(draft) {
  const all = bkwTryCases(draft), sets = bkwTrySets(draft.when).length, each = Math.ceil(BKW_TRY.shown / sets), days = draft.when.day_from != null || draft.when.day_to != null;
  const shown = BKW_TRY.all ? all : all.filter((one, at) => at - all.findIndex((other) => other.set === one.set) < each); /* sum-ok: a place in a list */
  BKW_TRY.lines = shown.map((one) => one.line);
  const head = (one, at) => (sets > 1 && (!at || shown[at - 1].set !== one.set) ? '<tr class="bkw-rest" data-testid="bkw-try-head"><td colspan="4"><b>' + esc(txf('{n} · all of these', { n: one.set + 1 })) + '</b></td></tr>' : ''); /* sum-ok: the row above */
  return shown.map((one, at) => head(one, at) + bkwTryRow(one, at, draft, days)).join('') + (all.length > shown.length
    ? '<tr class="bkw-rest"><td colspan="4">' + bkrBtn('bkw-try-more', txf('{count} more', { count: all.length - shown.length }), () => { BKW_TRY.all = true; bkwTryPaint(); }, { surface: 'own', cls: 'bkw-t bkw-link' }) + '</td></tr>' : '');
}
/** the line in the boxes, as a bank line; null while nothing is typed or the amount is no number */
function bkwTryOwn(side) {
  const words = bkwField('bkw_try_words'), ref = bkwField('bkw_try_ref'), typed = bkwField('bkw_try_amount'), day = Number(bkwField('bkw_try_day')) || 1;
  if (!words && !ref && !typed) return null;
  const minor = typed ? bkwMinorOf(typed) : 0;
  if (!Number.isSafeInteger(minor)) return null;
  return { narration: words, ref, date: bkToday().slice(0, 7) + '-' + String(day).padStart(2, '0'), debit_minor: side === 'out' ? minor : 0, credit_minor: side === 'in' ? minor : 0 };
}
/** an engine the Bank rules need: 'here', 'coming' (the late scripts are still arriving: asked again when they have) or 'lost' (reported once) */
function bkwEngine(name, again) {
  if (window[name]) return 'here';
  if (window.CBLate && !window.CBLate.isReady()) {
    window.CBLate.ready().then(again);
    return 'coming';
  }
  if (!BKW_TRY.lost[name] && typeof cblog === 'function') cblog('error', 'bank rules: ' + name + ' did not load');
  BKW_TRY.lost[name] = true;
  return 'lost';
}
/** the rule to try: the kept one of a line with no form, else the form as typed, when it asks something the engine can read */
function bkwTryDraft() {
  if (WRITTEN.only) return WRITTEN.only;
  return WRITTEN.line ? bkwDraft(bkwWhen().when, WRITTEN.line.in ? 'in' : 'out') : null;
}
const bkwTryBroken = () => ({ words: tx('Try this rule could not load. Reload the page.'), lost: true });
/** what the block has to say: the rows, or in one line why there are none */
function bkwTryState() {
  const engines = [bkwEngine('CBBankRuleTry', bkwTryPaint), bkwEngine('CBBankReconMatch', bkwTryPaint)];
  if (engines.includes('coming')) return { words: tx('Loading…') };
  if (engines.includes('lost')) return bkwTryBroken();
  try {
    const draft = bkwTryDraft();
    if (!draft) return { words: tx('Write a condition first.') };
    bkwTryMoved(draft);
    return { draft, rows: bkwTryRows(draft) };
  } catch (failure) {
    if (typeof cblog === 'function') cblog('error', 'bank rules: try this rule failed: ' + ((failure && failure.message) || failure));
    return bkwTryBroken();
  }
}
/** the block of the form: it always stands there; the boxes stand still while one types, only what is said below them is drawn again */
function bkwTryHtml() {
  Object.assign(BKW_TRY, { all: false, signature: null, was: {}, now: {} }); /* a form just drawn has nothing it "was" */
  const box = (id, words, more) => ui.field(Object.assign({ mount: 'BKS029-U04', kind: 'text', density: 'compact', id, testid: id.replace(/_/g, '-'), label: words, placeholder: words, cls: 'inp', onInput: () => bkwTryPaint() }, more));
  return BKW_TRY_STYLE + '<section class="bkw-try" id="bkw_try" aria-label="' + esc(tx('Try this rule')) + '"><h3>' + esc(tx('Try this rule')) + ' <span class="pe-note">' + esc(tx('made-up lines, nothing is posted')) + '</span></h3>' +
    '<p class="pe-note" id="bkw_try_none" data-testid="bkw-try-none">' + esc(tx('Write a condition first.')) + '</p><div id="bkw_try_boxes" hidden>' +
    '<div class="bkw-row">' + box('bkw_try_words', tx('Your own line'), { maxlength: 200 }) + box('bkw_try_ref', tx('Reference'), { maxlength: 60 }) + bkMoneyInput({ id: 'bkw_try_amount', tid: 'bkw-try-amount', cur: bkCur(), text: '', ph: tx('Amount'), w: '9em', on: 'bkwTryPaint()', extra: 'maxlength="20" aria-label="' + esc(tx('Amount')) + '"' }) + box('bkw_try_day', tx('Day'), { inputmode: 'numeric', maxlength: 2 }) + '</div><p class="pe-note" id="bkw_try_checking" aria-hidden="true" hidden>' + esc(tx('checking')) + '</p><div id="bkw_try_said" role="status"></div><h4>' + esc(tx('Examples from this rule')) + '</h4><table data-testid="bkw-try-rows"></table></div></section>';
}
/** the one line under the heading: quiet, or in the warning look when the engine is lost */
function bkwTrySay(block, state) {
  const note = block.querySelector('#bkw_try_none');
  note.hidden = !state.words;
  note.textContent = state.words || '';
  note.className = state.lost ? 'pe-warn' : 'pe-note';
  if (state.lost) note.setAttribute('role', 'alert');
  block.querySelector('#bkw_try_boxes').hidden = !state.rows;
}
/** show which made-up lines the rule being written would take */
function bkwTryPaint() {
  const block = document.getElementById('bkw_try');
  if (!block) return;
  const state = bkwTryState();
  bkwTrySay(block, state);
  bkwOccasionsPaint(state.draft);
  if (!WRITTEN.only) {
    bkwWidenedCheck();
    bkwFollow(); /* what happens above the amounts follows the conditions */
  }
  if (!state.rows) return;
  block.classList.toggle('auto', bkwField('bkw_auto') === 'post');
  block.querySelector('table').innerHTML = state.rows;
  const when = state.draft.when, asksRef = bkwTrySets(when).some((set) => (set.text || []).some((test) => test.field === 'reference'));
  document.getElementById('bkw_try_ref').hidden = !asksRef;
  document.getElementById('bkw_try_day').hidden = when.day_from == null && when.day_to == null;
  bkwTryAgain(bkwTrySameHtml() || bkwTryOwnHtml(state.draft));
}
/** an example pressed: its words and figure into the boxes, to change and see */
function bkwTryLine(at) {
  const line = BKW_TRY.lines[at];
  if (!line) return;
  const put = (id, value) => { document.getElementById(id).value = value; };
  put('bkw_try_words', line.narration);
  put('bkw_try_ref', line.ref);
  put('bkw_try_amount', bkwMajorOf(+line.debit_minor || +line.credit_minor));
  put('bkw_try_day', String(Number(line.date.slice(8, 10))));
  bkwTryPaint();
}
