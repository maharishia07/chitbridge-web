/* app/bank-groups.js — the statement read BY GROUP: lines that carry the same bank words are one group, so a person answers a payee once, not forty times (the auditor's complaint, 23 Dec 2026)
 * OWNS      bgpFlags (lines worth a look: same day and amount; far above usual; a series' unusual gap) · bgpGroup (items -> groups, biggest first, a one-line payee goes into "Not grouped yet") · bgpGuessOf (the controller's own proposal when it is the same on every line, else null = mixed) · bgpWordsOf (the one words key of a line) · bgpSuggest (the account and tax kind a group opens with: what every line agrees on, else nothing) · bgpKindOfAccount (the tax kind the pack gives an account)
 * CALLED BY bank-group-board.js (the board and its window); tests e2e/bank-groups.test.cjs
 * FLOW      controller items ──▶ bulkEligible (money out, open month) ──▶ words key (CBBankRecon.phrase, the engine's own reader) ──▶ group
 * ⭐ NOTHING IS WORKED OUT HERE: the words key is the engine's phrase, the total is CBMoney.sumMinor over the lines' own minor amounts, the guess is the controller's own proposal (item.event.class) read, never made. The suggestion is read too: the pack's own charge table and words (CBBankEntry.chargeClass, suggestTaxKind) and the controller's proposal; a person still confirms it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (a total shown beside an Accept)
 */
'use strict';
const BGP_LONE = 'Not grouped yet';
const bgpMoney = () => (typeof CBMoney !== 'undefined' ? CBMoney : require('../engine/money.js'));
const bgpPhrase = (text) => (typeof CBBankRecon !== 'undefined' ? String(CBBankRecon.phrase(String(text || '')) || '') : String(text || '').toUpperCase());
/** the words key of one line: the engine's phrase of its narration ('' when it has none) */
const BGP_PHRASES = new Map(); /* a narration's phrase never changes and the board asks for it for every line on every paint (429 ms of one window paint, 25 Dec); let go at 20,000 */
function bgpWordsOf(item) {
  const text = item && item.line ? String(item.line.narration || '') : '';
  if (typeof CBBankRecon === 'undefined') return bgpPhrase(text); /* without the engine nothing is kept */
  if (BGP_PHRASES.size >= 20000) BGP_PHRASES.clear();
  if (!BGP_PHRASES.has(text)) BGP_PHRASES.set(text, bgpPhrase(text));
  return BGP_PHRASES.get(text);
}
/** the controller's own proposal for a group: the ledger every line proposes, or null when the lines do not agree (the board says "mixed") */
function bgpGuessOf(items) {
  const ledgers = new Set(items.map((item) => (item.event && item.event.class) || ''));
  return ledgers.size === 1 && !ledgers.has('') ? [...ledgers][0] : null;
}
/** do the lines carry DIFFERENT guesses: two or more accounts suggested. A line with none is no guess of its own (FIN-248: "mixed" was said of lines nobody had guessed) */
const bgpDisagree = (items, pack, entry) => new Set(items.map((item) => bgpLineSuggestion(item, pack, entry).account).filter(Boolean)).size > 1;
/** the tax kind an account usually carries in the pack: the kind of its bank.charge_classes rows when they all name ONE (AU: bank account fees are input-taxed); '' for an account the pack says nothing about (the person chooses). Used ONLY when the person picks an account, never for what a group opens with. The table is keyed by words, so this is a reading of it: an engines reader (role to kind) should replace it. */
function bgpKindOfAccount(pack, role) {
  const rows = ((pack && pack.bank && pack.bank.charge_classes) || []).filter((row) => row && row.role === role), kinds = new Set(rows.map((row) => row.kind));
  return role && kinds.size === 1 ? [...kinds][0] : '';
}
const BGP_PACK_WORDS = new WeakMap(); /* what ONE pack says of a narration is the same every time it is asked, and the board asks it for every line on every paint; kept per pack (another country's books never read this one's answers), then per words, let go at 20,000 */
/** what the pack says of a line's words, through the engine's two readers: its charge class (account + tax kind) and its tax-kind suggestion; nulls when the engine or the pack has none */
function bgpPackWords(narration, pack, entry) {
  const words = String(narration || '');
  if (!pack || !entry) return { charge: null, hint: null };
  if (!BGP_PACK_WORDS.has(pack)) BGP_PACK_WORDS.set(pack, new Map());
  const kept = BGP_PACK_WORDS.get(pack);
  if (!kept.has(words)) {
    if (kept.size >= 20000) kept.clear();
    kept.set(words, { charge: typeof entry.chargeClass === 'function' ? entry.chargeClass(pack, words) : null, hint: typeof entry.suggestTaxKind === 'function' ? entry.suggestTaxKind(pack, words) : null });
  }
  return kept.get(words);
}
/**
 * what ONE line suggests as its answer: { account, kind, why }. A line whose taught rule does not fully fit (rule_check: only the person's answer clears it) suggests nothing.
 * An answer the books already taught (a proposal that carries its own tax kind) stands as it is; else the pack's charge class of the words (the ONE table for a bank charge's account and kind);
 * else the controller's proposed account with the kind the pack suggests for the words, or NO kind: an account's usual kind is never an opening suggestion (an overdraft, loan or international fee is asked, never pre-filled Taxable).
 */
function bgpLineSuggestion(item, pack, entry) {
  const proposal = item.event || {};
  if (bgpRuleUnfit(item)) return { account: '', kind: '', why: '' };
  if (proposal.class && proposal.tax_kind) return { account: proposal.class, kind: proposal.tax_kind, why: '' };
  return bgpFromPack(proposal.class || '', bgpPackWords(item.line ? item.line.narration : '', pack, entry));
}
/** a line whose taught rule does not fully fit it (the engine's rule_check): only the person's answer clears that */
const bgpRuleUnfit = (item) => !!item.rule_flag || (item.blockers || []).indexOf('rule_check') >= 0;
/** the pack's part of a line's suggestion: its charge class (account and kind), else the proposed account with the kind the pack suggests for the words, or none */
function bgpFromPack(account, said) {
  if (said.charge) return { account: said.charge.role, kind: said.charge.kind, why: said.charge.why || '' };
  const hint = said.hint || {};
  return { account, kind: hint.kind || '', why: hint.why || '' };
}
/**
 * the answer a group OPENS with: the account every line suggests and the tax kind every line suggests, each only when the chart offers it; '' where the lines do not agree (nothing is chosen for the person).
 * `why` is the pack's own reason when every line carries the same one. A suggestion only: the person confirms it (Accept, then the confirm box) or changes it.
 */
function bgpSuggest(items, chart, pack, entry) {
  const each = items.map((item) => bgpLineSuggestion(item, pack, entry));
  const agreed = (field) => { const seen = new Set(each.map((one) => one[field] || '')); return seen.size === 1 ? [...seen][0] : ''; };
  const account = (chart.expense || []).some((one) => one.role === agreed('account')) ? agreed('account') : '';
  const kind = account && (chart.taxKinds || []).some((one) => one.id === agreed('kind')) ? agreed('kind') : '';
  return { account, kind, why: kind ? agreed('why') : '' };
}
/** one group, its figures read from its own lines */
function bgpShape(key, items, currency) {
  const total = bgpMoney().sumMinor(items, currency, (item) => item.line.debit_minor); /* sum-ok: the lines' own minor amounts added once through the money unit */
  return { key, label: key || BGP_LONE, items, count: items.length, total_minor: total, guess: bgpGuessOf(items) };
}
/** the views a person can read the same lines by; the first is the default. Each view is ONE key function: [key, label, sort position] of a line */
const BGP_VIEWS = ['payee', 'account', 'band', 'week'];
const BGP_VIEW_WORDS = { payee: 'Payee', account: 'Our guess', band: 'Amount', week: 'Week' };
/** the amount bands in whole currency units (under 60, 60 to 500, over 500); the line's own minor figure is compared against them at the currency's own decimals */
const BGP_BANDS = [{ key: 'b1', words: 'Under 60', top: 60 }, { key: 'b2', words: '60 to under 500', top: 500 }, { key: 'b3', words: '500 and over', top: Infinity }];
/** the words through the page's one string door when there is one (a test has none) */
const bgpSay = (text) => (typeof tx === 'function' ? tx(text) : text);
const bgpScale = (currency) => Math.pow(10, bgpMoney().decimals(currency)); /* the currency's own decimals: JPY 0, KWD 3 */
/** the Monday of the line's week as YYYY-MM-DD ('' when the line has no readable date) */
function bgpWeekOf(date) {
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  if (!day) return '';
  const at = new Date(Date.UTC(+day[1], +day[2] - 1, +day[3]));
  at.setUTCDate(at.getUTCDate() - ((at.getUTCDay() + 6) % 7));
  return at.toISOString().slice(0, 10);
}
/** the group a line falls in under a view: { key, label, at } (at orders the views that have an order of their own) */
function bgpKeyOf(item, view, currency) {
  if (view === 'account') { const ledger = (item.event && item.event.class) || ''; return { key: 'account:' + ledger, label: ledger || bgpSay('No guess yet') }; }
  if (view === 'band') {
    const cut = BGP_BANDS.find((band) => item.line.debit_minor < band.top * bgpScale(currency)); /* sum-ok: a compare against the band's edge, nothing is added */
    return { key: 'band:' + cut.key, label: bgpSay(cut.words), at: BGP_BANDS.indexOf(cut) };
  }
  const week = bgpWeekOf(item.line.date);
  return { key: 'week:' + week, label: week ? bgpSay('Week of') + ' ' + week : bgpSay('No date'), at: week };
}
/** the payee view: two or more lines with the same words are a group; every other line goes to ONE "Not grouped yet" group, last */
function bgpByPayee(items, currency) {
  const byKey = new Map();
  items.forEach((item) => { const key = bgpWordsOf(item); byKey.set(key, (byKey.get(key) || []).concat(item)); });
  const groups = [], lone = [];
  byKey.forEach((lines, key) => { if (key && lines.length > 1) groups.push(bgpShape(key, lines, currency)); else lone.push(...lines); });
  groups.sort((one, two) => two.total_minor - one.total_minor || one.key.localeCompare(two.key)); /* sum-ok: ordering by the groups' own totals, nothing is added */
  return lone.length ? groups.concat(bgpShape('', lone, currency)) : groups;
}
/** the other views: every line is in exactly one group; amount bands and weeks keep their own order, accounts go biggest total first */
function bgpByView(items, currency, view) {
  const byKey = new Map();
  items.forEach((item) => { const at = bgpKeyOf(item, view, currency); const held = byKey.get(at.key) || { at, lines: [] }; held.lines.push(item); byKey.set(at.key, held); });
  const made = [...byKey.values()].map((held) => Object.assign(bgpShape(held.at.key, held.lines, currency), { label: held.at.label, at: held.at.at }));
  if (view === 'account') return made.sort((one, two) => two.total_minor - one.total_minor || one.key.localeCompare(two.key)); /* sum-ok: ordering by the groups' own totals, nothing is added */
  return made.sort((one, two) => (one.at < two.at ? -1 : one.at > two.at ? 1 : 0));
}
/**
 * the groups of the lines given (the caller passes the lines a person may answer together) under a view (default: payee). Every view splits the SAME lines:
 * the groups add back to the same count and the same total. Biggest total first (payee, account), or in the view's own order (amount, week); the board never reorders on a repaint.
 */
function bgpGroup(items, currency, view) {
  const shown = BGP_VIEWS.indexOf(view) >= 0 ? view : 'payee';
  return shown === 'payee' ? bgpByPayee(items, currency) : bgpByView(items, currency, shown);
}
/* a hint for the eye, never a rule about money: "high" = twice the group's middle amount; a "series" = lines of one payee and one amount, judged by its OWN usual interval (its middle gap) */
const BGP_HIGH_TIMES = 2, BGP_HIGH_FROM = 5, BGP_SERIES_FROM = 4, BGP_SHORT_PART = 3, BGP_LATE_TIMES = 1.75, BGP_DAY_MS = 86400000;
const bgpDay = (item) => String(item.line.date).slice(0, 10);
const bgpDaysBetween = (from, to) => Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / BGP_DAY_MS); /* sum-ok: days between two dates, not money */
const bgpMiddle = (numbers) => numbers.slice().sort((one, two) => one - two)[Math.floor((numbers.length - 1) / 2)]; /* sum-ok: ordering to find the middle one */
/** one series (same words and amount) read by its own interval: a gap far shorter than usual, a gap far longer, or nothing since although one was due before `asOf` */
function bgpSeries(lines, asOf, noteFlag) {
  const sorted = lines.slice().sort((one, two) => bgpDay(one).localeCompare(bgpDay(two)));
  const gaps = sorted.slice(1).map((item, at) => bgpDaysBetween(bgpDay(sorted[at]), bgpDay(item)));
  if (sorted.length < BGP_SERIES_FROM) return;
  const usual = bgpMiddle(gaps.filter((gap) => gap > 0));
  if (!usual) return;
  gaps.forEach((days, at) => {
    if (days > 0 && days * BGP_SHORT_PART <= usual) [sorted[at], sorted[at + 1]].forEach((item) => noteFlag(item, { code: 'near', days, usual })); /* sum-ok: a compare of day counts */
    if (days >= usual * BGP_LATE_TIMES) noteFlag(sorted[at + 1], { code: 'late', days, usual }); /* sum-ok: a compare of day counts */
  });
  const last = sorted[sorted.length - 1], since = asOf ? bgpDaysBetween(bgpDay(last), asOf) : 0;
  if (since >= usual * BGP_LATE_TIMES) noteFlag(last, { code: 'none_since', days: since, usual }); /* sum-ok: a compare of day counts */
}
/** the lines worth a look: { key: [{ code: 'dup' | 'high' | 'near' | 'late' | 'none_since', days?, usual? }] } for the lines shown. `all` = every line of the statement, so a payee's usual amount and interval do not change when some are already added or sit in another group. asOf = the last day the statement reaches. A hint: nothing is changed, held or posted by it */
function bgpFlags(items, asOf, all) {
  const out = {}, shown = new Set(items.map((item) => item.key)), series = new Map(), payees = new Map();
  const noteFlag = (item, flag) => { if (!shown.has(item.key)) return; const held = out[item.key] || (out[item.key] = []); if (!held.some((one) => one.code === flag.code)) held.push(flag); };
  (all || items).forEach((item) => {
    const words = bgpWordsOf(item), same = item.line.debit_minor + '|' + words; /* sum-ok: the amount joined to the words as a key, nothing is added */
    series.set(same, (series.get(same) || []).concat(item));
    if (words) payees.set(words, (payees.get(words) || []).concat(item));
  });
  series.forEach((lines) => {
    lines.filter((item) => lines.filter((other) => bgpDay(other) === bgpDay(item)).length > 1).forEach((item) => noteFlag(item, { code: 'dup' })); /* sum-ok: a count of lines on one day */
    if (bgpWordsOf(lines[0])) bgpSeries(lines, asOf, noteFlag); /* lines with no words are not one payee */
  });
  payees.forEach((lines) => {
    const usual = lines.length >= BGP_HIGH_FROM ? bgpMiddle(lines.map((item) => item.line.debit_minor)) : 0; /* sum-ok: the lines' own amounts, to find the middle one */
    lines.forEach((item) => { if (usual && item.line.debit_minor >= usual * BGP_HIGH_TIMES) noteFlag(item, { code: 'high' }); }); /* sum-ok: a compare against twice the middle amount */
  });
  return out;
}
if (typeof module !== 'undefined') module.exports = { bgpFlags, BGP_VIEWS, BGP_VIEW_WORDS, bgpWeekOf, bgpGroup, bgpGuessOf, bgpDisagree, bgpWordsOf, bgpSuggest, bgpKindOfAccount, BGP_LONE };
