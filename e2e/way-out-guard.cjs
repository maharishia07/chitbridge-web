'use strict';
/**
 * e2e/way-out-guard.cjs: EVERY WAY IN HAS A WAY OUT (ACC-462, DECISIONS 6 Dec 2026). Fails a page or script that opens something without a way out.
 * OWNS      the two rules below, the baseline e2e/way-out-baseline.json (today's violations; it only shrinks) and the bank-flow pins.
 *           rule A  a file that draws its own overlay (role=dialog, aria-modal, <dialog>, showModal, a fixed inset:0 layer) holds no exit: no Escape, closeModal, CBSheetKeys, ui.dialog or .close().
 *           rule B  a file that draws a toggling opener (aria-expanded) holds no Cancel, Back, Close or Escape anywhere, and loads no sheet-keys.js.
 *           The ONE helper is CBSheetKeys (public/app/sheet-keys.js: watch for a sheet, exit for an inline box); a screen moves onto it and leaves the baseline.
 * CALLED BY CI (its own step, "Every way in has a way out"); by hand: node e2e/way-out-guard.cjs [--write] (--write rewrites the baseline, for a shrink only)
 * FLOW      scan public/**.js|html -> violations[] -> a NEW one fails; a baseline entry that is now clean fails too (remove it) -> the bank pins must hold.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 */
const fs = require('fs');
const path = require('path');
const WEB = path.join(__dirname, '..');
const BASELINE = path.join(__dirname, 'way-out-baseline.json');
const SKIP = /node_modules|vendor|locale|strings/;
const OVERLAY = /role=["\\']*dialog|aria-modal(?!\])|\.showModal\(|<dialog\b(?![^>]*><\/dialog>)|position:\s*fixed[^"';]*;[^"']*inset:\s*0/;
const EXIT = /Escape|closeModal|CBSheetKeys|ui\.dialog\(|\.close\(\)/;
const WORDS = /Cancel|Close|Back\b|Escape|sheet-keys/;

/** every .js and .html file under a folder */
function files(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP.test(entry.name)) files(full, out);
    } else if (/\.(js|html)$/.test(entry.name)) out.push(full);
  }
  return out;
}
/** the rule(s) one file's text breaks: [] = every way in has its way out */
function judge(text) {
  const broken = [];
  if (OVERLAY.test(text) && !EXIT.test(text)) broken.push('A');
  if (/aria-expanded(?!\])/.test(text) && !WORDS.test(text)) broken.push('B');
  return broken;
}
/** every violation in public/, as "path rule" lines, sorted */
function scan() {
  const found = [];
  for (const file of files(path.join(WEB, 'public'), [])) {
    const pageOf = /[\\/](crm|finance)\.html$/.exec(file), own = pageOf ? [pageOf[1] + '-page-globals.js', pageOf[1] + '-page.js'].map((g) => fs.readFileSync(path.join(WEB, 'public', 'app', g), 'utf8')).join('\n') : '';   /* a page is judged with its own scripts (crm.html's moved out of line, 20 Dec) */
    for (const rule of judge(fs.readFileSync(file, 'utf8') + own)) found.push(path.relative(WEB, file).split(path.sep).join('/') + ' ' + rule);
  }
  return found.sort();
}
/** the bank flow's own way out: the helper exists, the add-an-account box has its Back, the flow registers its Escape, the no-login bank demo loads the helper (and the real Bank page, accounts.html, ACC-465) */
function bankPins() {
  const read = (rel) => fs.readFileSync(path.join(WEB, rel), 'utf8');
  const problems = [];
  if (!/CBSheetKeys\s*=\s*\{[^}]*exit:\s*exit/.test(read('public/app/sheet-keys.js'))) problems.push('CBSheetKeys.exit is not exported');
  if (!/data-testid="bd-addown-cancel" data-act="flowmore"/.test(read('public/app/bank-preview-ui-parts.js'))) problems.push('the add-an-account box has no Back');
  if (!/CBSheetKeys\.exit\(host/.test(read('public/app/bank-preview-ui.js'))) problems.push('the bank flow does not register its Escape');
  if (!/CBSheetKeys\.exitWhen\('bk_stmts'/.test(read('public/app/bank-frame.js'))) problems.push('FIN-169: the Add statement box does not register its Escape through CBSheetKeys.exitWhen');
  if (!/bd-addown-cancel[\s\S]{0,400}focus\(\)/.test(read('public/app/bank-preview-ui.js'))) problems.push('FIN-170: the add-an-account Back does not return the focus to its opener');
  for (const page of ['public/bank-demo.html', 'public/accounts.html']) if (!/sheet-keys\.js/.test(read(page))) problems.push(page + ' does not load sheet-keys.js');
  return problems;
}
/** the guard: print what is new, what is fixed and not yet removed, and what the bank pins found; 0 = green */
function main() {
  const now = scan();
  if (process.argv.includes('--write')) {
    fs.writeFileSync(BASELINE, JSON.stringify({ _what: 'Files that open without a way out (e2e/way-out-guard.cjs). Only shrinks.', violations: now }, null, 1) + '\n');
    return 0;
  }
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')).violations;
  const fresh = now.filter((line) => !base.includes(line)),
    fixed = base.filter((line) => !now.includes(line)),
    pins = bankPins();
  fresh.forEach((line) => console.log('NEW  ' + line + '  (a way in with no way out: move it onto CBSheetKeys)'));
  fixed.forEach((line) => console.log('GONE ' + line + '  (fixed: remove it from e2e/way-out-baseline.json with node e2e/way-out-guard.cjs --write)'));
  pins.forEach((line) => console.log('BANK ' + line));
  console.log('way-out guard: ' + now.length + ' found, baseline ' + base.length + ', ' + fresh.length + ' new, ' + fixed.length + ' fixed-not-removed, ' + pins.length + ' bank problems');
  return fresh.length || fixed.length || pins.length ? 1 : 0;
}
if (require.main === module) process.exit(main());
module.exports = { judge, scan, bankPins };
