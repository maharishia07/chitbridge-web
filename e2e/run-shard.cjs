#!/usr/bin/env node
/**
 * e2e/run-shard.cjs — run ONE SHARD of the browser walks + screen harnesses (e2e/walk-*.cjs · e2e/till-*.cjs).
 *
 * ⭐ WHY (2026-10-11, the governance review): the walks ran on the owner's laptop — RAM pressure, Chrome hangs, the page server
 * killed for low memory mid-tour. They are fixture walks (the site served from this checkout, the API a stand-in inside the
 * page), so they need no database and no secret: GitHub's machines run them for free on this PUBLIC repo, on every PR.
 * The laptop keeps only the one walk being worked on.
 *
 *   node e2e/run-shard.cjs <shard> <of>      e.g. 1 6  → files 1, 7, 13 … of the sorted list
 *   node e2e/run-shard.cjs --list            print the whole list (what CI shares out)
 *   node e2e/run-shard.cjs --repeat <n>      run each file on the REPEAT list n times in a row (the walks.yml "steady" job)
 * One line per file (PASS/FAIL + seconds); a FAIL prints that file's FAIL lines, then its last lines; exit 1 if any failed.
 */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const { silentFailLine } = require('./guard-silent-fail.cjs');
const { knownRed } = require('./known-red.cjs');
const E2E = __dirname;
/* ⭐ QA-153 (2026-11-13): browser walks that are not named walk- or till- but ARE fixture walks (site from this checkout, a stand-in API in the
 * page) went red unseen — no CI job ran them (payments, period-end, shell were stale for weeks). ONE explicit list, here: a file joins by being named,
 * with its evidence (the PR body of QA-153: ran green on main, a customer or support screen, not a duplicate of a walk- file). Not listed on purpose:
 * the report scripts, the probes of the deployed site and the *-breaks self-tests (see the QA-153 PR). */
const EXTRA = ['app-register-gov.cjs', 'chit-sheet.cjs', 'crm.cjs', 'rail-wiring.cjs', 'bills-folder.cjs', 'board-ran.cjs', 'cb-sides.cjs', 'cmdb-fields.cjs', 'combo-lab.cjs', 'counter-follows-shop.cjs', 'detail-page.cjs', 'folders-offline.cjs', 'folders-tabs.cjs', 'folders-typeof.cjs', 'lab-frame.cjs', 'lab-kit-promise.cjs', 'labs-flow.cjs', 'layout-honest.cjs', 'list-unit.cjs', 'offer-lab-next-cart.cjs', 'offer-lab-next-cheapest.cjs', 'offer-lab-next-engine.cjs', 'offer-lab-next-import.cjs', 'offer-lab-next-offcolumn.cjs', 'offer-lab-next-offline.cjs', 'offer-lab-next-pricelist.cjs', 'offer-lab-next-saved.cjs', 'offer-lab-next-search.cjs', 'offer-lab-next-typing.cjs', 'one-avatar.cjs', 'one-person.cjs', 'page-frame.cjs', 'phone-signin.cjs', 'prod-modifiers-tab.cjs', 'prod-pricing-cost.cjs', 'promo-pick-next.cjs', 'promo-screen-key.cjs', 'rail-thread.cjs', 'shop-tidy.cjs', 'payments.cjs', 'period-end.cjs', 'shell.cjs', 'manual-entry.cjs', 'reports-trend.cjs', 'todo-home.cjs', /* RECON-QA-1 18 Nov: 12 more fixture walks, each ran green on sit-grund (playwright 1.65.1 image, own static server, stand-in api) */ 'acting-deeplink.cjs', 'bank-cost-blind-wrap.cjs', 'bank-monday-ui.cjs', 'boot-ledger-on.cjs', 'dues-aged.cjs', 'dues-tieout.cjs', 'list-fit-noise.cjs', 'phone-card.cjs', 'print-s1b-same-total.cjs', 'rank9.cjs', 'shell-monday.cjs', 'uismall.cjs', /* near100-qa-1218 18 Dec: two stand-in walks of the bank and dues screens that no runner reached (own static server, stand-in api in the page) */ 'bank-add-blocker-proof.cjs', 'dues-credit-side-look.cjs', /* p1proof-1225 26 Dec: the three new books pages (Dues, Payables, To do) painted at 1366 and 390, cream and dark */ 'new-pages-look.cjs', /* walk-triage-1221 21 Dec: the Accounts page walk, in no shard until now (ran on sit-grund and sit-in; see KNOWN below for its open lines) */ 'cb-accounts.cjs', /* x5proof-1224 24 Dec: the one sign-in window walk, in no shard until now, so it went red on 10 Dec unseen; green on sit-x5 */ 'signin-window.cjs', /* 26 Dec: the reminder window and who is offered Remind, in no shard until now */ 'remind-window-look.cjs', /* 28 Dec: the signed-off month walk on the bank screens, in no shard until now */ 'bank-signed-walk-1218.cjs'];
const MISSING = EXTRA.filter((f) => !fs.existsSync(path.join(E2E, f)));
if (MISSING.length) { console.error('run-shard EXTRA names a file that is not there: ' + MISSING.join(', ')); process.exit(2); }
const files = fs.readdirSync(E2E).filter((f) => /^(walk|till)-[a-z0-9-]+\.cjs$/.test(f) || f === 'kural-footer.cjs').concat(EXTRA).sort();   /* UX-132: the kural footer guard is a browser harness too and runs with the walks. SHELL-ONE: walk-shell-frame.cjs (every page wears the frame) runs with the walks; visual-tour.cjs is VTOUR's local-stack tour (its own workflow) */
if (process.argv[2] === '--list') { console.log(files.join('\n')); process.exit(0); }
/**
 * ⭐ REPEAT (K2b, 2026-10-14): a file that once flaked runs this many times INSIDE its shard, every run must pass — and
 * `--repeat <n>` runs the same list n times in its own job, so "fixed" is shown, never a re-run habit. Each entry: times · why.
 */
const REPEAT = {
  'till-scale.cjs': [3, 'K2b: seeded before the boot load() ended and read CART before the async add landed (TEST-LOG W2-1, web #160)'],
};
const REP_N = process.argv[2] === '--repeat' ? Number(process.argv[3]) : 0;
if (process.argv[2] === '--repeat' && !(REP_N >= 1)) { console.error('usage: run-shard.cjs --repeat <n>'); process.exit(2); }
const planOnly = process.argv[2] === '--plan';
const shard = REP_N || planOnly ? 1 : Number(process.argv[2] || 1), of = REP_N ? 1 : Number(process.argv[3] || (planOnly ? 6 : 1));
if (!(shard >= 1 && shard <= of)) { console.error('usage: run-shard.cjs <shard> <of>'); process.exit(2); }
/* ⭐ KNOWN RED (2026-10-12, first cloud run): each file here RUNS and is PRINTED, but does not fail the shard — with its reason.
 * SKIP = cannot run on a runner at all. A KNOWN file that passes says so: take it off the list. Fixing them = round W1
 * (C:/dev/toolset/briefs/W1-walks-green.md); TEST-LOG-2026-10-09.md rows W1-*. Never add a file here without a reason.
 * ⭐ Round W1 (2026-10-12) took 18 files off: 13 stale harnesses re-pointed at the current controls (e2e/lib/signin.cjs drives the
 * ONE sign-in window), 8 product fixes in till.html / signin-ui.js (see that PR). What is left is below, each with its row. */
const SKIP = {
  'till-books-offline.cjs': 'reads ../../chitbridge-engines — that repo is private, the runner cannot check it out',
  /* W1: a runner of runners — it spawns till-books-offline (SKIP above, so it can never go green here) and ~70 harnesses in one
     240 s slot (it needs ~25 min). Every harness on its list already runs on its own in this shard, so running it again proves
     nothing the shard does not. On a dev PC `node e2e/till-all.cjs` is still the one number. */
  'till-all.cjs': 'runs till-books-offline (SKIP) and ~70 harnesses in one slot — each member runs on its own in this shard',
  /* W1: it EDITS the chitbridge-api master till.html and re-vendors it over public/ (scripts/vendor-till.cjs) — on a runner the api
     checkout is read-only and the vendor step has no engines repo to copy from, so the breaks never reach the page. It only read
     "4/4 caught" in the first cloud run because till-two-sided itself was red. A dev PC with both repos runs it. */
  'till-two-sided-breaks.cjs': 'edits the api master and re-vendors — read-only api checkout on a runner (dev PC only)',
  /* SEC-85 (web #374): two real tabs signed in to two shops against the real api and its database; the file itself refuses anything but a
     localhost stack. The runner has no api on :3100 and no database (ECONNREFUSED). Run it on a dev PC after local-stack.sh up. */
  'walk-firm-landing.cjs': 'needs a SIT box: a live api (:3991), seeded firm users and tokens in /out — the runner has none; run on sit-grund seede (Athi 17 Nov)',
  'walk-firm-practice.cjs': 'needs a SIT box: a live api (:3991), seeded firm users and tokens in /out — the runner has none; run on sit-grund seede (Athi 17 Nov)',
  'walk-risk-page.cjs': 'needs a SIT box: a live api and the seeded risk shop with accountant and counter seats',
  'walk-firm-slow-practice.cjs': 'needs a SIT box: a live api (:3991), seeded firm users and tokens in /out — the runner has none; run on sit-grund seede (Athi 17 Nov)',
  'walk-client-nav.cjs': 'needs a SIT box: a live api (:3991), seeded firm users and tokens in /out — the runner has none; run on sit-grund seede (Athi 17 Nov)',
  'walk-circle-fresh.cjs': 'needs a SIT box: a live api + a fresh shop per country, and C:/dev/toolset helpers; run it with e2e/box-circle-run.sh on a booked box (18 Dec)',
  'walk-shop-switch-tabs.cjs': 'needs the real local stack (api :3100 + database, two shops signed in) — the runner has neither (dev PC only)',
  'walk-bank-flow-rules-live.cjs': 'needs a SIT box: a throwaway api (API, CODE) it makes its own shop on; the runner has none — run by hand on a booked box (28 Dec)',
  'walk-bank-phone-notice-live.cjs': 'needs a SIT box: a live api (API, CODE, OWNER test seat); the runner has none — run by hand on a booked box (28 Dec)',
  'walk-bank-batch-live.cjs': 'needs a SIT box: a throwaway api (API, BASE, CODE) it makes its own firm and two clients on; the runner has none — run by hand on a booked box (31 Dec)',
  'walk-bank-written-rules-live.cjs':'needs a SIT box: a live api that keeps the rule (API, CODE, OWNER); the runner has none — run by hand on a booked box (28 Dec)',
  'walk-bank-together.cjs': 'too long for a runner: about 27 min measured on a SIT box (1 Jan 2027: owner and firm seat, two widths, six orders), past the shard\'s own 25 min — run in full on a booked box before every bundle, until it is split into parts under 4 min',
  'walk-compliance-list.cjs': 'needs a SIT box: a live api (API, tester codes on stdin, develop copy in DEVWEB); no stand-in way in the file — run by hand on a booked box (28 Dec)',
};
/* a file that needs more than the 240 s slot, with its reason (ms): the fault probe looks at ~1,200 screens (470 s on a SIT box, 18 Nov) */
const SLOT_MS = { 'one-person.cjs': 600000 /* 11 steps in ~8 browser contexts: 239 s on a runner (20 Dec), the 240 s slot was one second from a kill */, 'crm.cjs': 600000 /* 311 checks across 13 screens and two widths: 175 s on an idle SIT box (20 Dec) */, 'walk-leave-sweep.cjs': 900000 /* UNSAVED-LEAVE-1: 20 popups and forms, five ways out each */, 'walk-home-after-signin.cjs': 900000 /* HOME-AFTER-SIGNIN-1: eight sign-ins, four of them with a practice read held 30 s */, 'walk-probe-faults.cjs': 900000, 'walk-bank-open-lines.cjs': 900000 /* 26 checks, every open line of every statement answered by hand: 443 s on a SIT box (1 Jan 2027) */, 'labs-flow.cjs': 480000 /* 3 Labs x 4 states + the index x 4 with real ready (1128): 240 s ran out at offer out-1280 on CI */ };
/* a KNOWN file with entries in e2e/known-lines.json may fail ONLY on those lines; each carries a finding id, owner and review date (the known-lines guard) */
const KNOWN_LINES = {};
for (const e of JSON.parse(fs.readFileSync(path.join(E2E, 'known-lines.json'), 'utf8')).entries) (KNOWN_LINES[e.file] = KNOWN_LINES[e.file] || []).push(e.line);
const KNOWN = {
  'walk-bank-store.cjs': 'red only on BS-1 in docs/testing/WX-BANK-STORE-2026-12-26.md (the api sends lines[].evidence.bank_line on purpose, SRC-1; the contract does not name it yet; ends with api bundle 2 and the next vendor step; owner cb-api, review by 15 Jan 2027); any other red line fails the shard',
  'cb-accounts.cjs':'acc-layout-1221 (21 Dec): fails ONLY on the lines in e2e/known-lines.json (AC-1 the Ledgers head over its budget on a laptop and for a party on a phone, AC-2 the stand-in vs the contract); the phone Menu, the page-two title and the phone open-Ledgers lines now guard. Evidence docs/testing/WX-ACCOUNTS-LAYOUT-2026-12-21.md',
  'one-person.cjs': 'red only on the product findings OB-1..OB-4 in docs/testing/WX-ONE-BROWSER-2026-12-20.md (lines in e2e/known-lines.json, owner cb-security, review by 15 Jan 2027); any other red line fails the shard',
};
/**
 * what a red file prints (F3b, 2026-10-13: shard 6 showed only the last 12 lines of walk-finance-cash — all PASS — and the one FAIL, C3, was above the
 * cut): first every line that says FAIL / ✗ / FAILED (up to 15, in order), then the last 12 lines, so the failing check is always in the CI log.
 */
function failLines(out) {
  const lines = out.trim().split('\n'), tail = lines.slice(-12);
  const red = lines.filter((l) => /\bFAIL(ED)?\b|✗|^\s*XX\s/.test(l)).slice(0, 15);
  const pad = (ls) => ls.map((l) => '       ' + l).join('\n');
  return (red.length ? '       -- failing lines (' + red.length + ') --\n' + pad(red) + '\n       -- last lines --\n' : '') + pad(tail);
}
/* CISPEED (29 Nov): shards are balanced by SECONDS, not by position (round-robin left shard 2 at 18 min and shard 3 at 6). e2e/walk-timings.json holds the seconds
   per file; heaviest first, each file to the lightest shard so far; a file with no timing counts as the median; a SKIP file counts 0. Every shard computes the same split. */
const TIMINGS = (() => { try { return JSON.parse(fs.readFileSync(path.join(E2E, 'walk-timings.json'), 'utf8')).files || {}; } catch (_) { return {}; /* no timings file: every file weighs the same */ } })();
const MEDIAN = (() => { const seconds = Object.values(TIMINGS).sort((a, b) => a - b); return seconds.length ? seconds[seconds.length >> 1] : 1; })();
const weightOf = (f) => (SKIP[f] ? 0 : (TIMINGS[f] === undefined ? MEDIAN : TIMINGS[f]));
/** WALKS_ONLY (a comma list, set by e2e/walks-select.cjs on a PR) narrows the list; unset = every file */
const only = process.env.WALKS_ONLY ? new Set(process.env.WALKS_ONLY.split(',').filter(Boolean)) : null;
/** the files of one shard: the balanced split of the (selected) list */
function shardOf(list, which, total) {
  const load = new Array(total).fill(0), owned = Array.from({ length: total }, () => []);
  const heavyFirst = list.slice().sort((a, b) => weightOf(b) - weightOf(a) || (a < b ? -1 : 1));
  for (const f of heavyFirst) { const at = load.indexOf(Math.min(...load)); owned[at].push(f); load[at] += weightOf(f); }
  return owned[which - 1].sort();
}
if (process.argv[2] === '--plan') { for (let k = 1; k <= of; k++) { const own = shardOf(only ? files.filter((f) => only.has(f)) : files, k, of); console.log('shard ' + k + ': ' + own.length + ' files, ~' + Math.round(own.reduce((sum, f) => sum + weightOf(f), 0)) + ' s'); } process.exit(0); }
const mine = REP_N ? Object.keys(REPEAT).filter((f) => files.includes(f)) : shardOf(only ? files.filter((f) => only.has(f)) : files, shard, of);
console.log(REP_N ? ('repeat ×' + REP_N + ' · ' + mine.join(' · '))
  : ('shard ' + shard + '/' + of + ' · ' + mine.length + ' of ' + files.length + ' files'));
let failed = 0, known = 0;
/* labsGrey 1128: a walk that checks the REAL ready flags (the three Labs are ready:false, grey) opts out of lib/ready-manifest.cjs, as that file's header allows */
const REAL_READY = new Set(['labs-flow.cjs']);
/** what every walk is preloaded with; CB_WALK_JOINED=1 also runs it with nothing chosen (lib/joined-default.cjs), off unless asked */
function walkOptions() {
  const preload = ['ready-manifest.cjs'].concat(process.env.CB_WALK_JOINED ? ['joined-default.cjs'] : []);
  return preload.reduce((options, name) => options + ' --require ' + path.join(E2E, 'lib', name), process.env.NODE_OPTIONS || '').trim();
}
const runs = [];
for (const f of mine) for (let k = 1, n = REP_N || (REPEAT[f] ? REPEAT[f][0] : 1); k <= n; k++) runs.push([f, k, n]);
for (const [f, k, n] of runs) {
  if (SKIP[f]) { console.log('  SKIP ' + f.padEnd(34) + '   ' + SKIP[f]); continue; }
  if (k === 1 && n > 1) console.log('  ×' + n + '  ' + f + '   ' + (REPEAT[f] ? REPEAT[f][1] : 'repeat'));
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(E2E, f)], {
    encoding: 'utf8', timeout: SLOT_MS[f] || 240000,
    env: Object.assign({}, process.env, REAL_READY.has(f) ? { CB_REAL_READY: '1' } : {}, { NODE_PATH: path.join(E2E, 'node_modules'), NODE_OPTIONS: walkOptions() }), /* 1128 greyready: walks see every Home entry ready (lib/ready-manifest.cjs) */
  });
  const s = ((Date.now() - t0) / 1000).toFixed(0) + 's';
  /* SEC1: exit 78 = the harness SKIPPED itself (a missing secret, said in its output) — counted as SKIP, never PASS, never FAIL */
  if (r.status === 78) { console.log('  SKIP ' + f.padEnd(34) + '   skipped itself: ' + (String(r.stdout || '').split('\n').filter((l) => /SKIP|missing/.test(l)).slice(-1)[0] || '')); continue; }
  /* near100-qa 18 Dec: a FAIL result line with exit 0 can never go red: it is a failure (e2e/guard-silent-fail.cjs) */
  const silent = r.status === 0 ? silentFailLine(String(r.stdout || '')) : null;
  if (silent) console.log('  ' + f + ' printed a FAIL line but exited 0: ' + silent);
  const ok = r.status === 0 && !r.error && !silent;
  /* a KNOWN file may be red ONLY on the lines recorded for it (known-red.cjs: it ended by itself, a red line is there, every red line is a recorded one) */
  if (KNOWN[f] && (ok || knownRed(r, KNOWN_LINES[f]))) {
    known++;
    console.log((ok ? '  PASS ' : '  KNOWN') + ' ' + f.padEnd(33) + s + '   ' + (ok ? 'now passes — take it off KNOWN in run-shard.cjs' : KNOWN[f]));
    if (!ok) console.log(failLines((r.stdout || '') + (r.stderr || '')));
    continue;
  }
  if (!ok) failed++;
  const name = n > 1 ? f + ' ' + k + '/' + n : f;
  console.log((ok ? '  PASS ' : '  FAIL ') + name.padEnd(34) + s + (r.error ? '  (' + r.error.code + ')' : ''));
  if (!ok) console.log(failLines((r.stdout || '') + (r.stderr || '')));
}
console.log((failed ? failed + ' failed' : 'all passed') + (known ? ' · ' + known + ' known red (listed above, round W1)' : ''));
process.exit(failed ? 1 : 0);
