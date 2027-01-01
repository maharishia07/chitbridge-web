/* app/cap-bank-rules-ledger.js — Bank rules "By ledger" (the owner, 31 Dec 2026: "by ledger, it is very easier to understand, each rule shows separately, so no confusion").
 * ID        BKS029
 * OWNS      bkrlNames (pure: the plain names of a rule's conditions) · bkrlRows / bkrlGroups (pure: one line per name, under its ledger) · the view choice · the opened line with the journal entry that would be posted
 * CALLED BY cap-bank-rules-list.js (bkpDraw: the view menu, the list, bkrlFollow after it)
 * FLOW      rules read ──▶ one row per name with its own amount ──▶ headings by ledger (n of m post, k posted so far) ──▶ a press asks the engine for the line's proposal, then the books' preview for its entry
 * ⭐ NOTHING IS WORKED OUT HERE: the proposal is CBBankRecon.suggest, its body CBBankPost.bodyOf, "above the amount" the matcher's overPostLimit, the legs and totals POST /preview (nothing written). Counts are the server's own `posted`.
 * ⭐ A condition that cannot be one plain row is said in full on its row, never left out.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (shows what a rule would post; writes nothing)
 */
'use strict';
const BKRL = { view: '', seen: null, fresh: new Set(), rows: [], ask: 0, taxOf: null, waits: false };
const BKRL_STYLE = '<style>.bkrl tr.bkrl-g td{background:color-mix(in srgb,var(--accent) 10%,transparent);font-weight:700}.bkrl tr.bkrl-g span{float:inline-end;font-weight:400}.bkrl tr.bkrl-new td{background:color-mix(in srgb,var(--accent) 22%,transparent)}.bkrl td small{display:block;font-size:12px}.bkrl tr[data-lrow]>td{border-top:1px solid var(--line)}' +
  '.bkrl-in input{width:9em;margin-inline:4px}.bkrl-way button::first-letter{text-transform:uppercase}.bkrl-way [aria-pressed=true]{background:color-mix(in srgb,var(--accent) 22%,transparent);font-weight:700}.bkrl-je{width:100%;max-width:460px;border-collapse:collapse;margin:6px 0}.bkrl-je th,.bkrl-je td{border-bottom:1px solid var(--line);padding:3px 8px;text-align:start}.bkrl-je .n{text-align:end;white-space:nowrap}' +
  '@media (max-width:640px){.bkrl>thead{display:none}table.bkrl,.bkrl>tbody,.bkrl>tbody>tr,.bkrl>tbody>tr>td{display:block;min-width:0;width:auto;white-space:normal}.bkrl>tbody>tr[data-lrow]{display:grid;grid-template-columns:minmax(0,1fr) auto}.bkrl>tbody>tr[data-lrow]{border-top:1px solid var(--line)}.bkrl>tbody>tr[data-lrow]>td{padding-block:2px;border-top:0}.bkrl>tbody>tr[data-lrow]>td:is(:nth-child(1),:nth-child(2),:last-child){grid-column:1/-1}.bkrl tr.bkrl-g span{float:none;display:block}.bkrl>tbody>tr[data-lrow]{position:relative}.bkrl>tbody>tr[data-lrow]>td:nth-child(1){padding-inline-end:56px}#bk_body .bkrl>tbody>tr[data-lrow] [data-testid="bkrcp-copy"]{position:absolute;inset-inline-end:6px;top:2px}}</style>';

/** the view people see first is By ledger; a choice is remembered on this device */
function bkrlView() {
  if (!BKRL.view) BKRL.view = bkbLoad('bkrl:view', 'ledger');
  return BKRL.view;
}
const bkrlOn = () => bkrlView() === 'ledger';
function bkrlMenu() {
  return { key: 'view', label: tx('View'), value: bkrlView(), said: tx('View'), options: [['ledger', tx('By ledger')], ['rule', tx('By rule')]], testid: 'bkp-view', plain: true };
}
/** a view chosen: kept, and the page's head and list are drawn again */
function bkrlPick(key, value) {
  if (key !== 'view') return;
  BKRL.view = value;
  bkbSave('bkrl:view', value);
  const frame = document.querySelector('#bk_body .cbpt');
  if (frame) frame.remove();
  bkpRepaint();
}
/** the names of one set that stands as plain rows: "the line has one of these words" and nothing more than an upper amount; null = say it in full */
function bkrlNames(when, set, at) {
  const tests = set.text || [], test = tests[0];
  if (tests.length !== 1 || test.op !== 'has' || test.field !== 'description' || bkrlNarrowed(when, set, at)) return null;
  return test.values || [test.value];
}
/** a set held to more than its words and an upper amount: a lower amount, a month's total, days, or "any of" words or amount */
function bkrlNarrowed(when, set, at) {
  const lower = [set.amount_from, set.month_total_to_minor].some((one) => one != null);
  const either = !at && when.match === 'any' && set.amount_to != null;
  return lower || either || !!(when.day_from || when.day_to);
}
/** the rows of one written rule: a row per name of each box, else the whole box on one row; `say` puts words on a condition that is not plain */
function bkrlRows(rule, say) {
  return [rule.when].concat(rule.when.any_of || []).flatMap((set, at) => {
    const names = bkrlNames(rule.when, set, at), kept = { rule, learned: false, up_to: set.amount_to != null ? set.amount_to : null, post_to: set.post_to_minor != null ? set.post_to_minor : null };
    return names ? names.map((name) => Object.assign({ name, plain: true }, kept)) : [Object.assign({ name: say(set, at ? 'all' : rule.when.match, rule.when), plain: false }, kept)];
  });
}
/** a condition in full: the boxes' own short words, with the days it holds on */
function bkrlSaid(set, match, when) {
  const days = when.day_from || when.day_to ? txf('day {from} to {to} of the month', { from: when.day_from || 1, to: when.day_to || 31 }) : '';
  return [bkwShort(set, match), days].filter(Boolean).join(', ');
}
/** every row of the book: the written rules, then the learned answers, each with its ledger */
function bkrlAll() {
  const written = (BANK_RULES.conditions || []).flatMap((rule) => bkrlRows(rule, bkrlSaid));
  const learned = (BANK_RULES.rows || []).map((rule) => ({ rule, learned: true, name: rule.key, plain: true, largest: bkrLargestOf(rule) }));
  return written.concat(learned).map((row) => {
    const ledger = bkwAnswerWords(row.rule);
    return Object.assign(row, { ledger, code: bkrlCode(row.rule), key: [row.rule.id, ledger, row.name].join('|') });
  });
}
/** the answer's account as the chart numbers it (the rule keeps a number or a role); '' = none, so no "See the ledger" */
function bkrlCode(rule) {
  const kept = String((rule.answer || {}).class || '');
  const account = (bkshBook().accts || []).find((one) => String(one.code) === kept || one.role === kept);
  return account ? String(account.code) : '';
}
const bkrlPosts = (row) => !row.learned && !!row.rule.on && !!row.rule.posts;
/** the rows under their ledgers, in ledger order; "posted so far" counts each rule once */
function bkrlGroups(rows) {
  const groups = new Map();
  rows.forEach((row) => {
    if (!groups.has(row.ledger)) groups.set(row.ledger, { ledger: row.ledger, rows: [] });
    groups.get(row.ledger).rows.push(row);
  });
  return Array.from(groups.values(), (group) => Object.assign(group, {
    posting: group.rows.filter(bkrlPosts).length, /* sum-ok: a count of rows */
    posted: Array.from(new Set(group.rows.map((row) => row.rule))).reduce((sum, rule) => sum + (rule.posted || 0), 0) /* sum-ok: the server's counts of entries */
  })).sort((a, b) => a.ledger.localeCompare(b.ledger, undefined, { numeric: true })); /* a ledger's words start with its number: ledger order */
}
/** what the four figures count By ledger: the lines a person sees, "post" by the same test as a group's own heading */
const BKRL_FIGS = { all: () => true, ask: (row) => row.rule.on && !bkrlPosts(row), auto: (row) => bkrlPosts(row), off: (row) => !row.rule.on };
const bkrlCount = (key) => bkrlAll().filter(BKRL_FIGS[key]).length; /* sum-ok: a count of lines */
/** the most a posting row posts by itself: the lowest of the rule's limit, its box's own "posts up to" and its box's amount condition (minor units); null when the row does not post */
function bkrlMost(row) {
  if (!bkrlPosts(row)) return null;
  const kept = [row.rule.posts.limit_minor, row.up_to, row.post_to].filter((one) => one != null);
  return Math.min(...kept); /* sum-ok: the lowest of kept limits, no figure worked out */
}
/** the same for one line, with the engine's word on which boxes fit it (CBBankRulePosting.postLimit: a line two boxes fit takes the lowest) */
function bkrlMostFor(row, line) {
  const most = bkrlMost(row);
  return most == null ? null : Math.min(most, CBBankRulePosting.postLimit(row.rule, line, bkrlAccount(row), row.rule.posts.limit_minor)); /* sum-ok: the lower of two kept limits */
}
const bkrlAccount = (row) => (row.rule.when && row.rule.when.account) || bkwAccount();
/** is the bank page's shared answer (CBBankNear) here? Still arriving: the list is drawn once more when it is. Lost: bkwEngine reports it, and each caller says so */
function bkrlNearReady() {
  const here = bkwEngine('CBBankNear', bkrlAgain) === 'here';
  BKRL.waits = !here;
  return here;
}
/** one more drawing, however many rows asked */
function bkrlAgain() {
  if (!BKRL.waits) return;
  BKRL.waits = false;
  bkpRepaint();
}
/** the shared answer of the bank page for a line of this amount: is it filled in by this row's rule and left for a yes? null = no. Asked only when bkrlNearReady */
function bkrlNear(row, minor) {
  if (row.learned) return null;
  const near = CBBankNear.of(bkrlLine(row, minor), bkbRules(), bkrlAccount(row));
  return near && near.rule.id === row.rule.id ? near : null;
}
/** the amount a row holds to: the box's own, the posting limit, or for a learned answer the largest the person answered */
function bkrlAmount(row) {
  if (row.learned) return row.largest ? txf('asks when far above {amount}', { amount: bkMoney(row.largest, bkCur()) }) : tx('any amount');
  const most = bkrlPosts(row) ? bkrlMost(row) : row.up_to;
  return most != null ? txf('up to {amount}', { amount: bkMoney(most, bkCur()) }) : tx('any amount');
}
function bkrlRowHTML(row, at) {
  const account = row.rule.when && row.rule.when.account, tax = { tax: packWord('taxName') };
  return '<tr class="cbpt-r bkrsg-under' + (BKRL.fresh.has(row.key) ? ' bkrl-new' : '') + (row.rule.on ? '' : ' off') + '" data-testid="bkrl-row" data-rule="' + esc(row.rule.id || '') + '" data-lrow="' + at + '" tabindex="0" onclick="bkrlPress(event, this)" onkeydown="bkrlKey(event, this)">' +
    '<td><b>' + esc(row.name) + '</b></td><td>' + bkrsgAmounts(row) + '</td><td>' + esc(account ? bkwBankName(account) : tx('any account')) + '</td><td>' +
    esc(bkpTaxed(row.rule) ? txf('with {tax}', tax) : txf('no {tax}', tax)) + '</td><td>' + '<span class="bkrsg-stack">' + bkrsgPills(row) + '</span>' + (row.learned ? ' <small>' + esc(tx('learned')) + '</small>' : row.rule.general ? ' <small>' + esc(tx('all clients')) + '</small>' : ' ' + bkrcpButton(row.rule, row)) + '</td></tr>';
}
function bkrlHeadHTML(group) {
  const posts = txf('{n} of {m} post by themselves', { n: group.posting, m: group.rows.length });
  return '<tr class="bkrl-g bkrsg-band" data-testid="bkrl-ledger"><td colspan="5"><b>' + esc(group.ledger) + '</b> <span>' + esc(posts + ' · ' + txf('{k} posted so far', { k: group.posted })) + '</span></td></tr>';
}
/** which rows are new since the list was last drawn: after a Save, a join or a moved ledger; none on the first look or on another book */
function bkrlMark(rows) {
  const keys = new Set(rows.map((row) => row.key)), seen = BKRL.seen;
  if (seen && (!seen.size || rows.some((row) => seen.has(row.key)))) keys.forEach((key) => { if (!seen.has(key)) BKRL.fresh.add(key); });
  BKRL.seen = keys;
}
/** the list: the page's Find and its four figures filter the rows, the headings count all of a ledger's rows */
function bkrlHtml() {
  const rows = bkrlAll();
  bkrlMark(rows);
  const wanted = (RULES_UI.find || '').toLowerCase(), mine = BKRL_FIGS[RULES_UI.tab];
  BKRL.rows = [];
  const body = bkrlGroups(rows).map((group) => {
    const shown = group.rows.filter((row) => mine(row) && (!wanted || (row.name + ' ' + group.ledger).toLowerCase().includes(wanted)));
    return shown.length ? bkrlHeadHTML(group) + shown.map((row) => bkrlRowHTML(row, BKRL.rows.push(row) - 1)).join('') : '';
  }).join('');
  if (!body) return '<p class="pe-note" style="padding:16px" data-testid="bkp-none">' + esc(rows.length ? tx('Nothing here.') : tx('No rule yet.')) + '</p>';
  const heads = [tx('When the bank line has'), tx('and the amount is'), tx('in account'), packWord('taxName'), tx('then it')];
  return BKRL_STYLE + BKRSG_STYLE + '<table class="cbpt-tb bkrl" data-testid="bkrl-list"><thead><tr>' + heads.map((head) => '<th>' + esc(head) + '</th>').join('') + '</tr></thead><tbody>' + body + '</tbody></table>';
}
/** after the list is drawn: the first new row opened and in view */
function bkrlFollow() {
  const line = document.querySelector('#bk_body .bkrl tr.bkrl-new');
  if (!line || !bkrlOn()) return;
  bkrlOpen(line);
  line.scrollIntoView({ block: 'center' });
}
function bkrlPress(event, line) {
  if (event.target.closest('button:not([data-cbo-press])')) return;
  const open = line.classList.contains('cbo-head');
  BKRL.fresh.clear();
  document.querySelectorAll('#bk_body .bkrl tr.bkrl-new').forEach((one) => one.classList.remove('bkrl-new'));
  if (open) return CBOpenBox.close(line);
  bkrlOpen(line);
}
function bkrlKey(event, line) {
  if (event.target !== line || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  bkrlPress(event, line);
}
/** the last real line of the statement read that has these words and this direction; null = none, and no figure is made up */
function bkrlLast(row) {
  const out = row.rule.side === 'out', words = String(row.name).toUpperCase();
  return (bkpStatement() || []).filter((line) => !!+line.debit_minor === out && String(line.narration || '').toUpperCase().includes(words)).pop() || null;
}
/** the row's steps again, in the head's own words and from its helper; a press types an example amount of that step (one unit above where it starts) */
function bkrlWaysHTML(row) {
  if (bkrlMost(row) == null) return '';
  const words = bkrsgPillWords(), ids = ['bkrl-up-to', 'bkrl-above', 'bkrl-left'];
  const way = (step, at) => bkrBtn(ids[at], bkrsgSaid(step) + ' ' + words[step.kind], (b) => bkrlWay(b), { pressed: false, data: { minor: step.over != null ? step.over + 100 : step.to } }); /* sum-ok: an example amount above a kept one, not a figure of the books */
  return '<p class="bkrl-way">' + bkrsgSteps(row).map(way).join(' ') + '</p>';
}
function bkrlWay(press) {
  const box = press.closest('[data-testid="bkrl-open"]').querySelector('[data-testid="bkrl-amount"]');
  box.value = CBUiMoney.minorText(Number(press.dataset.minor), bkCur());
  bkrlEntry(box);
}
function bkrlInsideHTML(row, at) {
  /* unsaved-exempt: an example amount to see an entry with; nothing is kept or written */
  const last = row.plain ? bkrlLast(row) : null, minor = last ? +last.debit_minor || +last.credit_minor : 0;
  const way = row.rule.side === 'out' ? tx('money out') : tx('money in');
  return '<div data-testid="bkrl-open" data-at="' + at + '">' + bkrlWaysHTML(row) + '<p class="bkrl-in">' + esc(txf('A bank line {name} of', { name: row.name })) + ' ' + bkrlBox(minor) + ' ' + esc(way) + ' ' + esc(tx('becomes')) + '</p>' +
    '<div data-testid="bkrl-entry"></div><p data-testid="bkrl-say" role="status"></p>' + bkrlFootHTML(row) + '</div>';
}
/** the example amount, in the one money input */
function bkrlBox(minor) {
  return bkMoneyInput({ id: 'bkrl_amount', tid: 'bkrl-amount', cur: bkCur(), minor: minor || null, ph: tx('e.g. 100.00'), extra: 'aria-label="' + esc(tx('Amount')) + '" onchange="bkrlEntry(this)"' });
}
function bkrlFootHTML(row) {
  const ledger = row.code ? bkrBtn('bkrl-ledger-open', tx('See the ledger'), (b) => bkOpenLedger(b.dataset.code), { data: { code: row.code } }) : '';
  const change = row.learned || row.rule.general ? '' : bkrBtn('bkrl-change', tx('Change the rule'), () => bkrcpOpen('change', row.rule.id, row), { code: 'BKS029-B68' });
  return (row.learned ? '<p class="pe-note" data-testid="bkrl-learned-why">' + esc(bkpLearnedSaid() + ' ' + bkpLearnedWhy()) + '</p>' : '') + '<div class="cbpt-act">' + ledger + change + '</div>';
}
/** one line open at a time, in the one opened box */
function bkrlOpen(line) {
  const open = document.querySelector('#bk_body .cbpt-list tr.cbo-head');
  if (open && open !== line) CBOpenBox.close(open);
  const at = Number(line.dataset.lrow);
  CBOpenBox.open(line, bkrlInsideHTML(BKRL.rows[at], at));
  const box = document.querySelector('#bk_body [data-testid="bkrl-open"] [data-testid="bkrl-amount"]');
  if (box && box.value) bkrlEntry(box);
  CBOpenBox.reveal(line);
  bkrlFollowGrowth(line, document.querySelector('#bk_body [data-testid="bkrl-open"]'));
}
/** the entry comes late and the row wraps: the view follows each time the opened line or its box has grown, not only the opening */
function bkrlFollowGrowth(line, box) {
  if (BKRL.grows) BKRL.grows.disconnect();
  if (typeof ResizeObserver === 'undefined' || !box) return;
  BKRL.grows = new ResizeObserver(() => bkrlReveal());
  BKRL.grows.observe(line);
  BKRL.grows.observe(box);
}
/** a bank line of today with a row's words (a condition said in full: the rule's first name) */
function bkrlLine(row, minor) {
  const out = row.rule.side === 'out', name = row.plain ? row.name : bkwNames(row.rule.when)[0] || row.name;
  return { date: bkToday(), narration: name, debit_minor: out ? minor : 0, credit_minor: out ? 0 : minor };
}
/** the shop's registration and basis, read once per book before any entry is asked (the sheet's own read); unread = its words and no entry, never an entry without its tax */
async function bkrlRegistered() {
  if (BKRL.taxOf && BKRL.taxOf.shop === bkbShop()) return BKRL.taxOf.registered;
  const registered = await bkshRegistered();
  if (registered === 'unread') throw new Error(BKSH.regSaid);
  BKRL.taxOf = { shop: bkbShop(), registered };
  return registered;
}
/** a rule with a tax kind needs the registration said: unsaid, the server leaves the line waiting, so no entry is shown */
async function bkrlTaxRead(row) {
  const registered = await bkrlRegistered();
  if (bkpTaxed(row.rule) && (registered === null || BKSH.inputCredit === null)) throw new Error(txf('Say in Country setup whether the shop is registered for {tax}: the entry depends on it.', { tax: packWord('taxName') }));
}
/** the tax of a rule's line goes as the server's own posting sends it (api lib/bank-rules-post.js): nobody has seen the paper, so 'not_asked' */
function bkrlAsPosted(tax) {
  return tax && tax.direction === 'input' && tax.tax_minor > 0 ? Object.assign({}, tax, { invoice_answer: 'not_asked' }) : tax; /* sum-ok: a zero test of the engine's tax figure */
}
/** where the pack wants the supplier's invoice for this amount, what happens to the credit, in one line */
function bkrlInvoiceNote(row, tax) {
  if (!tax || tax.invoice_answer !== 'not_asked' || !tax.invoice || !tax.invoice.required) return '';
  const words = { tax: packWord('taxName') };
  return row.rule.posts ? txf('The {tax} credit waits until the invoice is confirmed.', words) : txf('On your yes you are asked for the tax invoice behind the {tax} credit.', words);
}
/** the engine's proposal for a line of these words and this amount under this rule alone */
async function bkrlProposal(row, minor) {
  await bkrlTaxRead(row);
  if (!row.learned && !bkrlNearReady()) throw new Error(tx('This rule could not be checked. Reload the page.'));
  const line = bkrlLine(row, minor);
  const near = bkrlNear(row, minor), account = bkrlAccount(row);
  const rule = near ? Object.assign({}, near.opened, { clash: near.words }) : (row.learned ? bkrEngineRule : bkwEngineRule)(row.rule);
  return { line, near, proposal: CBBankRecon.suggest(line, Object.assign({ country: bkbCountry(), learned: [rule], bank_account: account }, bkshInputCredit(), bkshGstBasisOpt())) };
}
/** the legs and the totals as the books' preview answers them */
function bkrlEntryHTML(reply) {
  const figure = (minor) => (minor ? bkMoney(minor, bkCur()) : '');
  const rows = (reply.lines || []).map((leg) => '<tr data-testid="bkrl-leg"><td>' + esc(leg.ledger || leg.name || '') + '</td><td class="n">' + esc(figure(leg.dr_minor)) + '</td><td class="n">' + esc(figure(leg.cr_minor)) + '</td></tr>').join('');
  const totals = reply.totals || {};
  return '<table class="bkrl-je" data-testid="bkrl-je"><thead><tr><th>' + esc(tx('Ledger')) + '</th><th class="n">' + esc(tx('Debit')) + '</th><th class="n">' + esc(tx('Credit')) + '</th></tr></thead><tbody>' + rows +
    '<tr><th>' + esc(tx('Total')) + (reply.balanced ? ' ✓' : '') + '</th><th class="n">' + esc(figure(totals.dr_minor)) + '</th><th class="n">' + esc(figure(totals.cr_minor)) + '</th></tr></tbody></table>';
}
/** what the rule does with that amount, in one sentence; "above" is the matcher's own question */
function bkrlSay(row, line, near) {
  if (!row.rule.on) return tx('The rule is off: nothing is posted.');
  if (near) return txf('Above {amount}, press Yes.',{ amount: bkMoney(near.limit_minor, bkCur()) });
  const most = bkrlMostFor(row, line);
  if (most == null) return tx('It waits for your yes.');
  return CBBankReconMatch.overPostLimit(line, most) ? txf('Above {amount} it waits for you.', { amount: bkMoney(most, bkCur()) }) : tx('It posts by itself.');
}
/** the way that holds for the amount typed is marked */
function bkrlMarkWay(open, row, line) {
  const most = bkrlMostFor(row, line);
  if (most == null) return;
  const above = CBBankReconMatch.overPostLimit(line, most), steps = bkrsgSteps(row), typed = +line.debit_minor || +line.credit_minor;
  const at = !above ? 0 : (steps.length > 2 && typed > steps[1].to ? 2 : 1);
  ['bkrl-up-to', 'bkrl-above', 'bkrl-left'].forEach((id, n) => { const way = open.querySelector('[data-testid="' + id + '"]'); if (way) way.setAttribute('aria-pressed', String(n === at)); });
}
/** why the books would not take it, in their own words */
const bkrlRefused = (reply) => ((reply.refusals || [])[0] || {}).message || (reply.refusals || [])[0] || tx('The books would not take this entry.');
/** why the engine proposes nothing: the amount is past the box's own condition, or it cannot say */
function bkrlNoEntry(row, minor) {
  if (row.up_to != null && minor > row.up_to) return txf('Above {amount} this rule does not take the line.', { amount: bkMoney(row.up_to, bkCur()) });
  return tx('The entry cannot be shown for this line.');
}
/** the engine's line and the books' answer for its entry */
async function bkrlAsk(open, row, minor) {
  const { line, near, proposal } = await bkrlProposal(row, minor);
  bkrlMarkWay(open, row, line);
  if (!proposal.event) throw new Error(bkrlNoEntry(row, minor));
  const tax = bkrlAsPosted(proposal.tax);
  const body = CBBankPost.bodyOf({ line, event: proposal.event, tax, ref: 'preview', currency: bkCur() }, null, bkshModeOf);
  return { line, near, note: bkrlInvoiceNote(row, tax), reply: await api('booksPreview', { body }) };
}
/** the entry that would be posted for the amount typed: asked on opening and on a changed amount; a late answer for another amount is dropped */
async function bkrlEntry(box) {
  const open = box.closest('[data-testid="bkrl-open"]'), row = BKRL.rows[Number(open.dataset.at)], host = open.querySelector('[data-testid="bkrl-entry"]'), said = open.querySelector('[data-testid="bkrl-say"]');
  const minor = bkMoneyRead(box), ticket = ++BKRL.ask;
  host.textContent = said.textContent = '';
  if (!(minor > 0)) return;
  host.textContent = tx('Loading…');
  try {
    const answered = await bkrlAsk(open, row, minor);
    if (ticket === BKRL.ask && open.isConnected) bkrlShow(host, said, row, answered);
  } catch (failure) {
    if (ticket === BKRL.ask) bkrlFailed(host, said, failure);
  }
  bkrlReveal(); /* the box grew: the line and its total come into view */
}
function bkrlReveal() {
  const head = document.querySelector('#bk_body .bkrl tr.cbo-head'), foot = document.querySelector('#bk_body .bkrl [data-testid="bkrl-open"] .cbpt-act');
  if (head) CBOpenBox.reveal(head);
  if (head && foot) foot.scrollIntoView({ block: 'nearest' }); /* the presses last: a box a few pixels too tall gives up its head's margin, never its foot */
}
/** the books' answer on the page: the entry and what the rule does with it, or why it would not be taken */
function bkrlShow(host, said, row, { line, near, note, reply }) {
  host.innerHTML = reply.lines && reply.lines.length ? bkrlEntryHTML(reply) : '';
  said.textContent = reply.balanced ? [bkrlSay(row, line, near), note].filter(Boolean).join(' ') : bkrlRefused(reply);
}
function bkrlFailed(host, said, failure) {
  host.textContent = '';
  said.textContent = cbRefusalSaid(failure, (failure && failure.message) || tx('The entry could not be read.'));
}
if (typeof module !== 'undefined') module.exports = { BKRL, bkrlNames, bkrlRows, bkrlGroups, bkrlMark };
