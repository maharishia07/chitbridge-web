'use strict';
// @type: unit
/**
 * utility-page-extract.test.cjs - the code of Authority forms, Intake and Know your business moved out of their html into app/<page>-page.js (20 Dec 2026).
 *
 * OWNS      the proof that each of the three pages keeps no inline function, loads its own file last (after cb-offline.js, and after sign-in-above.js where the
 *           signed-out pane is used), that the file parses as a classic script and carries its header, that no hand-made class="empty" is left (the signed-out
 *           pane goes through signInAbove, the empty rows through emptyState, the waits through loader), and that the pieces the move split out of long
 *           functions give the same words as the one function did (order label, form banner, card, credential row, counts, reach boxes, market card).
 * CALLED BY .github/workflows/ci.yml (the proofs list beside employees-page-extract) · by hand: this file's own name under node
 * FLOW      read each page html -> the script tags in order -> its own file: parse, header, shape -> lift the pure functions into a vm and compare their words
 * CARD      16-finance/authority-forms
 * ⚠️ NO BROWSER: the behaviour of each page is its walk (e2e/page-frame.cjs, e2e/walk-utility-pages-codes.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

/** page -> the file that holds its code, the owner and CARD its header must name, and whether it paints a signed-out pane */
const PAGES = {
  'authority-forms': { owner: 'cb-finance', card: '16-finance/authority-forms', shape: /CBFrame\.mount\(\{ app: 'documents'/, signIn: null }, /* signed out the sign-in stands alone (page-frame.js, e2e/signed-out-alone.cjs) */
  intake: { owner: 'cb-connect', card: '22-channels-capture-and-messaging', shape: /async function doLogin\(/, signIn: null },
  'know-your-business': { owner: 'cb-compliance', card: '28-platform-and-operations/know-your-business', shape: /CBFrame\.mount\(\{ app: 'kyb'/, signIn: null }
};
for (const [page, want] of Object.entries(PAGES)) {
  const html = read(page + '.html'), file = 'app/' + page + '-page.js', text = read(file);
  const at = (name) => html.indexOf('"/' + name + '"');
  check(at(file) > 0, page + '.html loads ' + file);
  check(html.indexOf('"cb-offline.js"') > 0 && html.indexOf('"cb-offline.js"') < at(file), page + ': the page code loads after cb-offline.js');
  if (want.signIn) check(at('app/sign-in-above.js') > 0 && at('app/sign-in-above.js') < at(file), page + ': sign-in-above.js loads before the page code');
  check(html.lastIndexOf('<script') === html.indexOf('<script src="/app/' + page + '-page.js"'), page + ': its own file is the last script of the page');
  let parsed = true;
  try { new vm.Script(text, { filename: file }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
  check(parsed, file + ' parses as a classic script');
  check(new RegExp('OWNER\\s+' + want.owner).test(text) && text.includes('CARD      ' + want.card) && /CLASSIC SCRIPT/.test(text), file + ' carries its header (OWNER · CARD · classic script)');
  check(want.shape.test(text), file + ' holds its code (' + want.shape + ')');
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
  const functions = inline.reduce((sum, tag) => sum + (tag[2].match(/\bfunction\b|=>/g) || []).length, 0);
  check(functions === 0, page + '.html keeps ' + functions + ' inline functions (none)');
  check(!/class="empty"/.test(text), file + ' draws no hand-made class="empty" (emptyState · loader · signInAbove)');
  if (want.signIn) check(text.includes(want.signIn), file + ' paints its signed-out pane through signInAbove');
}

/** the lifted functions run in one sandbox with the page helpers they call stood in by the plain ones */
function sandbox(file, names) {
  const box = { esc: (value) => String(value), fmtMoney: (amount, code, empty) => (amount == null ? empty : code + ' ' + amount), billTotalOf: (summary) => (summary && summary.total != null ? summary.total : null), window: {}, document: {}, CBOffline: undefined };
  vm.createContext(box);
  vm.runInContext(liftFns('public/' + file, names), box);
  return box;
}
const run = (box, code) => vm.runInContext(code, box);

/* authority forms: the order picker's label, the banner, the provenance line */
{
  const box = sandbox('app/authority-forms-page.js', ['orderParty', 'orderMoney', 'orderLabel', 'formBanner', 'formProvenance']);
  const order = { summary_json: { total: 1250.5, currency_code: 'AUD' }, sender_entity_display_name: 'Acme Pty', created_at: '2026-12-01T10:00:00Z', manual_subject: 'Order 7' };
  box.order = order;
  check(run(box, 'orderLabel(order)') === 'Order 7 · Acme Pty · AUD 1250.5 · 2026-12-01', 'an order is named by subject, party, the total written by fmtMoney with its own currency, and day');
  box.nocode = { summary_json: { total: 9 }, sender_entity_display_name: 'Acme Pty', manual_subject: 'Order 8' };
  check(run(box, 'orderLabel(nocode)') === 'Order 8 · Acme Pty', 'an order that states no currency shows no figure (a missing code refuses, web #1376)');
  box.second = { summary_json: {}, all_recipients: [{ name: 'Me' }, { name: 'Beta Ltd' }], auto_subject: '' };
  check(run(box, 'orderLabel(second)') === 'Order · Beta Ltd', 'with no sender the second recipient is the party; no total gives no money; the subject falls back to Order');
  check(/Ready to issue/.test(run(box, 'formBanner({ ready: true })')), 'a ready form says Ready to issue');
  check(run(box, "formBanner({ unresolved_required: [{ label: 'Buyer' }, { label: 'Total' }] })") === '<div class="banner notready">Missing required: Buyer, Total</div>', 'a form that is not ready names the empty required boxes');
  check(/Missing required: —/.test(run(box, 'formBanner({})')), 'a form with nothing named still says Missing required with a dash');
  check(run(box, 'formProvenance({})') === '' && run(box, "formProvenance({ provenance: { server: 2, you: 1 }, completeness: { pct: 40 } })") === '<div class="prov">Provenance: 2 server &middot; 1 you &middot; 40% filled</div>', 'provenance is empty without the server answer, and counts per source with it');
}

/* intake: one captured message as a card, with and without the AI draft */
{
  const box = sandbox('app/intake-page.js', ['capCard', 'draftHtml']);
  const card = run(box, "capCard({ id: 'c1', channel: 'email', sender_ref: 'a@example.com', raw_text: 'need 40 drums' })");
  check(card.includes('id="cap_c1"') && card.includes('from a@example.com') && card.includes("structure('c1')") && card.includes("dismiss('c1')") && card.includes('<div id="draft_c1"></div>'), 'a captured message is a card with its id, sender, Structure and Dismiss buttons, and no draft yet');
  const drafted = run(box, "capCard({ id: 'c2', channel: 'web', raw_text: 'x', structured: { subject: 'Primer', intent: 'order', line_items: [{ particulars: 'White', qty: 40, rate: 5 }] } })");
  check(drafted.includes('from unknown') && drafted.includes('Primer') && drafted.includes('40 × 5') && drafted.includes('data-testid="cap-create-chit"'), 'a message with a draft shows the proposal and its Create chit button');
}

/* know your business: a credential row, the count line, the reach boxes, a market card */
{
  const box = sandbox('app/know-your-business-page.js', ['rungChip', 'credentialRow', 'credentialCounts', 'reachBucket', 'reachBuckets', 'laneGaps', 'laneCard']);
  const row = run(box, "credentialRow({ title: 'FSSAI', expired: true, rung: 'documented', valid_until: '2026-10-25T00:00:00Z' })");
  check(row.includes('<span class="nm">FSSAI</span>') && row.includes('to 2026-10-25') && row.includes('exp gone') && row.includes('r-documented'), 'a credential row names the credential, its day, the expired tag and its rung');
  check(/expires in 9d/.test(run(box, "credentialRow({ title: 'GST', expiring: true, days_left: 9 })")), 'an expiring credential says how many days are left');
  check(run(box, 'credentialCounts({ held: 3, verified: 1, expiring: 2 })') === '3 held &middot; 1 verified &middot; 0 documented &middot; 0 declared &middot; 2 expiring', 'the count line lists held, verified, documented, declared and expiring');
  const reach = run(box, "reachBuckets({ reachable_now: [{ dest: 'NZ' }], one_step: [{ dest: 'AE', needs: 'TRN' }] })");
  check(reach.includes('<div class="bucket now">') && reach.includes('<span class="pill">NZ</span>') && reach.includes('needs TRN') && reach.includes('<span class="note">none</span>') && !reach.includes('none yet') && reach.includes('<div class="bucket struct">'), 'the three reach boxes name what is reachable now, one step away, and the none words');
  const lane = run(box, "laneCard({ dest_name: 'Australia', readiness_pct: 50, met: 1, total: 2, gaps: [{ kind: 'closeable', title: 'GSTIN', unlocks: 2 }, { kind: 'structural', title: 'Licence', note: 'not now' }] })");
  check(lane.includes('<b>Australia</b>') && lane.includes('1/2 met') && lane.includes('width:50%') && lane.includes('(2 markets)') && lane.includes('&mdash; not now'), 'a market card shows its name, met of total, the bar and each gap');
  check(run(box, "laneCard({ dest_name: 'X', readiness_pct: 0, met: 0, total: 1 })").includes('width:2%') && /nothing missing/.test(run(box, "laneCard({ dest_name: 'X', readiness_pct: 0, met: 0, total: 1 })")), 'a market with no gaps says nothing missing, and the bar is never thinner than 2%');
}

console.log(failures ? '\nutility-page-extract: ' + failures + ' FAIL' : '\nutility-page-extract: all ok');
process.exit(failures ? 1 : 0);
