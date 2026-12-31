/**
 * acc-104-accounts-icon-family.test.cjs — ACC-104 (proof 2026-11-14): the Accounts panel's cards (the menu of accounts.html) use ONE icon family: 24x24 stroke SVG, no emoji.
 * OWNS      the design-guard on the real page: the MENU_VIEWS table (public/accounts.html, lifted out of the script and evaluated in a vm sandbox) gives every view an icon path; each is a plain SVG path in the
 *           24 x 24 box (absolute M/L/H/V coordinates inside 0..24, no non-ASCII character); navItems() draws every one as <svg viewBox="0 0 24 24"><path d=...> and nothing else; every <svg> in the page
 *           is that one 24 box; the page's one svg rule is stroke-only (fill none, stroke currentColor, 1.8 wide, round caps) - the family the nine emoji were replaced by; no emoji in the nav labels.
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network, no sibling repo.
 *   node e2e/acc-104-accounts-icon-family.test.cjs
 *
 * THE HAND CASE: the MENU_VIEWS table lists 27 views: todo, overview (MIS How we are doing, b24803af), daybook, ledgers, tb, pl, bs, compare, receivables, payables, dues, bills, cheques, bank, lock, closingstock, assets, accruals, gstclose, yearclose, packs,
 * opening, accounts, movein, access (books-grant door, bd2f5b55), delegate (Delegate work, ux2-1119), rates - 27 views, 27 icons, 27 <path> drawn.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');

let bad = 0;
const ok = (c, m, why) => { console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && why ? '\n          ' + why : '')); if (!c) bad++; };
const { pageText } = require('./lib/page-text.cjs');
const src = pageText('accounts.html');

/* MENU_VIEWS, evaluated from the page's own text: from "const MENU_VIEWS = [" to its closing "];" at column 0 */
const start = src.indexOf('const MENU_VIEWS = [');
const end = src.indexOf('\n];\n', start);
ok(start > 0 && end > start, 'the MENU_VIEWS table is found in accounts.html');
const sb = vm.createContext({});
const MENU_VIEWS = vm.runInContext('(' + src.slice(start + 'const MENU_VIEWS = '.length, end + 2) + ')', sb);
const WANT = ['todo', 'bank', 'bankrules', 'banktransfers', 'bankbatch', 'banksettings', 'daybook', 'ledgers', 'tb', 'pl', 'bs', 'compare', 'receivables', 'payables', 'dues', 'bills', 'cheques', 'lock', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose', 'packs', 'opening', 'accounts', 'movein', 'access', 'delegate', 'rates', 'overview', 'risk'];
ok(JSON.stringify(MENU_VIEWS.map((n) => n[0])) === JSON.stringify(WANT), 'MENU_VIEWS lists the 31 views, in menu order, Bank first of the books and How we are doing, Risk & Compliance last ('+ MENU_VIEWS.length + ')', MENU_VIEWS.map((n) => n[0]).join());

const nonAscii = (s) => /[^\x20-\x7e]/.test(s);
const coords = (d) => {
  const bad2 = [];
  for (const m of d.matchAll(/([MLHV])([^MLHVZmlhvzcCsSqQtTaA]*)/g)) {
    const nums = (m[2].match(/-?\d*\.?\d+/g) || []).map(Number);
    nums.forEach((n) => { if (n < 0 || n > 24) bad2.push(m[1] + n); });
  }
  return bad2;
};
const stray = MENU_VIEWS.filter(([id, label, d]) => typeof d !== 'string' || !/^M[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/.test(d) || nonAscii(d));
ok(stray.length === 0, 'every view has a plain SVG path (letters of the path grammar and numbers only, no emoji or other character)', stray.map((n) => n[0]).join());
const outside = MENU_VIEWS.map(([id, , d]) => [id, coords(d)]).filter((x) => x[1].length);
ok(outside.length === 0, 'every absolute M/L/H/V coordinate lies inside the 24 x 24 box', JSON.stringify(outside));
ok(new Set(MENU_VIEWS.map((n) => n[2])).size === MENU_VIEWS.length, 'the icons are distinct drawings, not one reused (' + new Set(MENU_VIEWS.map((n) => n[2])).size + ' distinct of ' + MENU_VIEWS.length + ')');
ok(!MENU_VIEWS.some(([, label]) => nonAscii(label.replace(/[&]/g, ''))), 'no emoji or pictograph in a menu label');

/* the one drawing function */
const draw = liftFns('public/accounts.html', ['navItems']);
const ctx = vm.createContext({ esc: (s) => String(s), tx: (s) => s, shutWhy: () => '' }); /* red1128: navItems now greys a shut view (WALK M M-F-08); a full seat shuts none */
vm.runInContext(draw, ctx);
const html = vm.runInContext('navItems', ctx)(MENU_VIEWS, 'todo');
const svgs = [...html.matchAll(/<svg viewBox="0 0 24 24" aria-hidden="true"><path d="([^"]+)"\/><\/svg>/g)];
ok(svgs.length === MENU_VIEWS.length, 'navItems draws ' + MENU_VIEWS.length + ' icons, each <svg viewBox="0 0 24 24"><path d=...> (found ' + svgs.length + ')');
ok(svgs.every((m, i) => m[1] === MENU_VIEWS[i][2]), 'each drawn path is the MENU_VIEWS path of its view (the carried string, nothing redrawn)');
ok(!/<img|&#x?[0-9a-f]+;|[^\x00-\x7f]/i.test(html), 'the drawn menu holds no <img>, no entity and no emoji');

/* every svg in the page is the same 24 box, and the page's svg rule is the stroke family */
const allSvg = [...src.matchAll(/<svg\b[^>]*>/g)].map((m) => m[0]);
ok(allSvg.length >= 3 && allSvg.every((t) => /viewBox="0 0 24 24"/.test(t)), 'every <svg> in the page is viewBox 0 0 24 24 (' + allSvg.length + ' tags)', allSvg.filter((t) => !/viewBox="0 0 24 24"/.test(t)).join(' | '));
const pageRules = src + '\n' + fs.readFileSync(path.join(__dirname, '..', 'public/app/accounts-page.css'), 'utf8'); /* the page's rules live in app/accounts-page.css */
const rule = /(?:^|\n)svg\{([^}]*)\}/.exec(pageRules);
ok(!!rule && /fill:none/.test(rule[1]) && /stroke:currentColor/.test(rule[1]) && /stroke-width:1\.8/.test(rule[1]) && /stroke-linecap:round/.test(rule[1]) && /stroke-linejoin:round/.test(rule[1]), 'the page svg rule is the stroke family: fill none, stroke currentColor, 1.8 wide, round caps and joins', rule && rule[1]);
process.exitCode = bad ? 1 : 0;
