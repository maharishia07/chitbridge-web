/**
 * reports-words-1216.test.cjs - walk 16 Dec 2026 (real QuickBooks/Xero books moved in), rows 8 · 18 · 23 · 31, one stored test per row.
 * Each check fails when its fix is undone. Source-read and vm tests, no browser.
 *  8  a refused save shows the server's words (accounts-shell actWords), and no new screen swallows the answer in a param-less catch
 * 18  a chosen theme gives the page's buttons the ink the theme computed for its accent (never the card colour on a blue the theme did not set)
 * 23  the default period is the last year with entries (ONE helper, bkDbPeriod); the evidence strip never says "all in place" on an empty range; #bas routes
 * 31  the P&L range line names the period that was picked
 * Run: node e2e/reports-words-1216.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { pageText } = require('./lib/page-text.cjs');
const pub = path.join(__dirname, '..', 'public');
const read = (rel) => fs.readFileSync(path.join(pub, rel), 'utf8').replace(/\r\n/g, '\n');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ok  ' : '  FAIL ') + m); if (!c) bad++; };
/** the source of `function name(...) { ... }` by brace matching */
function grab(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error(name + ' not found');
  let depth = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}' && --depth === 0) break; }
  return src.slice(i, j + 1);
}

/* ── 8 · the server's words ── */
{
  const shell = read('app/accounts-shell.js');
  const ctx = { String, tx: (w) => w, isKeptKeyWords: () => false };
  vm.createContext(ctx);
  const oneLine = (name) => new RegExp('const ' + name + ' = .*').exec(shell)[0] + '\n'; /* actWords' two questions are its own one-line helpers */
  vm.runInContext(grab(shell, 'actWords') + grab(shell, 'refusalWords') + '\n' + oneLine('failureText') + oneLine('sendUnknown') + 'this.actWords = actWords;', ctx);
  const say = (message, status) => ctx.actWords({ message, status }, 'That did not go through');
  ok(say('Name your country first: open Country setup.', 422) === 'Name your country first: open Country setup.', '8 · a 422 shows the server words');
  ok(say('That customer is not in this shop.', 404) === 'That customer is not in this shop.', '8 · a 404 with the server words shows them');
  ok(say('API 404 GET /api/x', 404) === 'That did not go through', '8 · a bare "API 404 GET path" is no words: the screen fallback');
  ok(say('Something went wrong on our side.', 500) === 'That did not go through', '8 · a 5xx keeps the screen fallback (the server never words a 5xx)');
  /* no new swallow: a param-less catch that paints a fixed sentence drops the answer. Zero outside the till (another area). */
  const swallow = /\.catch\(\s*(?:\(\s*\)|function\s*\(\s*\))\s*(?:=>)?\s*\{?\s*(?:toast|say|setMsg|showError|actSay)\(/;
  const hits = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((f) => {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (!/^(vendor|fonts|engine|pics|docs|data|cmdb|illustrations)$/.test(f.name)) walk(p); return; }
    if (!/\.(js|html)$/.test(f.name) || /^till\.html$|-lab(-next)?\.html$|^strings-/.test(f.name)) return;
    fs.readFileSync(p, 'utf8').split('\n').forEach((line, n) => { if (swallow.test(line)) hits.push(path.relative(pub, p) + ':' + (n + 1)); });
  });
  walk(pub);
  ok(!hits.length, '8 · no .catch(() => toast(...)) that drops the answer' + (hits.length ? ' (' + hits.join(', ') + ')' : ''));
}

/* ── 18 · the accent's ink ── */
for (const f of ['finance.html', 'app/accounts-page.css', 'app/crm-page.css']) {
  const css = read(f);
  const themed = css.split('\n').filter((line) => /--accent-ink:/.test(line) && /--accent:var\(--blue/.test(line)).join('\n');
  ok(/--accent:var\(--blue,var\(--blue-2\)\)/.test(themed) && /--accent-ink:var\(--on-accent,var\(--card\)\)/.test(themed), '18 · ' + f + ': a themed accent is the theme\'s blue and its ink the theme\'s own on-accent');
}

/* ── 18b · no custom-property CYCLE between the accent's two names (CRM-THEMES 20 Dec: .act.sm read 1.25:1 in Cool, Contrast and Sand) ──
   --accent-ink:var(--on-accent,...) with --on-accent:var(--accent-ink) is a cycle: a theme that carries no --on-accent left BOTH invalid and the
   button took the page's dark ink. The base --on-accent is a literal, so the themed ink always resolves. */
/* 20 Dec: the base is written ONCE, in app/ledger-tokens.css, which the three pages link; none keeps a copy */
const onAccent = (read('app/ledger-tokens.css').match(/--on-accent:([^;}]+)[;}]/) || [])[1] || '';
ok(onAccent !== '' && !/var\(--accent-ink/.test(onAccent), '18b · ledger-tokens.css: the base --on-accent (' + onAccent + ') does not point back at --accent-ink');
for (const f of ['finance.html', 'accounts.html', 'crm.html', 'app/accounts-page.css', 'app/crm-page.css']) ok(!/--on-accent\s*:/.test(read(f)) && (/\.css$/.test(f) || /ledger-tokens\.css/.test(read(f))), '18b · ' + f + ' keeps no copy of --on-accent');
/* the Ledgers "all clear" chip: the theme's AA green (--ok-2), never the bright --ok-3 (3.2:1 in Vibrant, about 4.1 in Azure and Ruby) */
{
  const attn = read('app/cap-attention.js');
  ok(/\.attn-ok\{color:var\(--ok-2,/.test(attn) && !/\.attn-ok\{color:var\(--ok-3/.test(attn), '18b · attn-ok reads --ok-2, not --ok-3');
}

/* ── 23 · the default period ── */
{
  const books = read('app/cap-books.js');
  const BK = { lk: { entryYears: [] }, year: { fiscal_year: '2026-27', from: '2026-07-01' } };
  const ctx = { BK, String, Number, Object, bkToday: () => '2026-12-16', bkFyFrom: () => '2026-07-01', bkFyNow: () => BK.year.fiscal_year, bkBooksStart: () => '2025-07-01' };
  vm.createContext(ctx);
  vm.runInContext(['bkEntryYearsOf', 'bkLastYearWithEntries', 'bkDbPeriod'].map((n) => grab(books, n)).join('\n') + '\nthis.years = bkEntryYearsOf; this.period = bkDbPeriod;', ctx);
  const month = (fy, period, start, end, entries) => ({ fiscal_year: fy, period, start_date: start, end_date: end, entries });
  const moved = [month('2025-26', 1, '2025-07-01', '2025-07-31', 12), month('2025-26', 12, '2026-06-01', '2026-06-30', 7), month('2026-27', 1, '2026-07-01', '2026-07-31', 0), month('2025-26', 0, '2025-07-01', '2025-07-01', 9)];
  BK.lk.entryYears = ctx.years(moved);
  ok(BK.lk.entryYears.length === 1 && BK.lk.entryYears[0].fy === '2025-26' && BK.lk.entryYears[0].from === '2025-07-01' && BK.lk.entryYears[0].to === '2026-06-30', '23 · the years with entries: the past year, its first and last day (an opening row and an empty month add nothing)');
  const empty = ctx.period('fy');
  ok(empty.past === true && empty.from === '2025-07-01' && empty.to === '2026-06-30', '23 · this year holds no entry: the default window is the last year with entries, not A$0.00');
  BK.lk.entryYears = ctx.years(moved.concat([month('2026-27', 5, '2026-11-01', '2026-11-30', 3)]));
  const running = ctx.period('fy');
  ok(!running.past && running.to === '2026-12-16', '23 · this year holds entries: the running year stays the default');
  BK.lk.entryYears = [];
  ok(!ctx.period('fy').past, '23 · no year holds entries: the running year stays');
  ok(/period\.past \? tx\('Last year with entries'\)/.test(books), '23 · the period chip names a past default window (never "This FY")');

  const attention = read('app/cap-attention.js');
  ok(/counts\.total === 0/.test(attention) && /data-testid="attn-empty"/.test(attention), '23 · the evidence strip says "no entries" (the server\'s total 0), never "all evidence in place", on an empty range');

  const accounts = pageText('accounts.html');
  const alias = /const HASH_ALIAS = \{([^}]*)\};/.exec(accounts);
  const menu = /\['gstclose',/.test(accounts);
  const actx = { location: { hash: '#bas' } };
  vm.createContext(actx);
  vm.runInContext((alias ? alias[0] : '') + '\n' + /const hashPageOf = [^\n]*/.exec(accounts)[0] + '\nthis.page = hashPageOf;', actx);
  ok(menu && actx.page() === 'gstclose', '23 · #bas opens the tax return page (gstclose)');
  actx.location.hash = '#/ledgers';
  ok(actx.page() === 'ledgers', '23 · another address is read as it was');
}

/* ── 31 · the P&L names the pick ── */
{
  const books = read('app/cap-books.js');
  const ctx = { BK_PL: { preset: 'year' }, tx: (w) => w, Object };
  vm.createContext(ctx);
  vm.runInContext(grab(books, 'bkPlPickedWords') + '\nthis.words = bkPlPickedWords;', ctx);
  const reply = { presets: [{ id: 'ytd', label: 'This year to date' }, { id: 'year', label: 'Last year' }] };
  ok(ctx.words(reply, false) === 'Last year · ', '31 · Last year picked: the line says "Last year", not "This year to date"');
  ctx.BK_PL.preset = 'ytd';
  ok(ctx.words(reply, false) === 'This year to date · ', '31 · the running year picked: it says so');
  ok(ctx.words(reply, true) === '', '31 · custom dates: the picker shows them, the line adds no name');
  ok(/return bkPlPickedWords\(reply, custom\) \+ days/.test(books), '31 · the P&L range line is built with the picked name');
}
process.exit(bad ? 1 : 0);
