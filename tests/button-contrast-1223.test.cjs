'use strict';
// tests/button-contrast-1223.test.cjs: every primary / green button reads at AA, and no shared rule or page rule takes its ink away (BTN-1223; walk finding FW7-11, 23 Dec 2026).
// OWNS      three pins. (1) CASCADE: the list unit's own CSS (app/list-ctl-css.js) must not set colour on a bare `.cbl button` — that rule (0,1,1) out-weighed a page's `.act` (0,1,0)
//           and painted dark ink on teal (2.1:1, Finance Collections), the same bug app.html and operations.html had patched one by one. (2) TOKENS: each fill/ink pair a page declares
//           (accent/accent-ink, blue/on-accent, ok/on-accent, green/on-accent) is >= 4.5:1 as text and >= 3:1 as an edge against the page. (3) PAGES: a rule for .act/.composebtn/.supact-pri/.pri
//           sets its colour from a token (var(--…)), never a hex, and never behind a `.cbl:not(#_)` patch; the hex allow-list below only shrinks.
// CALLED BY CI (every tests/*.test.cjs); CB_ROOT=<dir> runs it against another checkout (used to prove it red on develop)
// FLOW      read the files, compute WCAG 2 contrast from the token values, assert
// MIN walk · MIN cream-and-dark-1366-390 · MIN aa-contrast
// CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = process.env.CB_ROOT || path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
let count = 0;
const ok = (name, fn) => { fn(); count++; console.log('  ok   ' + name); };

function lum(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const v = [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function ratio(a, b) { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
const HEX = '(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\\b';
const tokenIn = (block, name) => { const m = new RegExp('(?:^|[;{\\s])--' + name + '\\s*:\\s*' + HEX).exec(block); return m ? m[1] : null; };
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
// an .html page: only what sits inside its <style> tags (the markup and its comments hold no rules)
const styleOf = (f, t) => (/\.html$/.test(f) ? (t.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join('\n').replace(/<\/?style[^>]*>/g, '') : t);
const blocks = (css) => { const out = []; const re = /([^{}]*)\{([^{}]*)\}/g; let m; while ((m = re.exec(css))) out.push({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] }); return out; };

ok('CASCADE: list-ctl-css.js sets no colour on a bare `.cbl button` (a page button keeps its own ink)', () => {
  const css = stripComments(read('public/app/list-ctl-css.js'));
  const bad = [];
  for (const b of blocks(css)) {
    if (!/(^|;)\s*color\s*:/.test(b.body)) continue;
    for (const s of b.sel.split(',')) { if (/^['"+\s]*\.cbl button['"+\s]*$/.test(s)) bad.push(s.trim()); }
  }
  assert.deepStrictEqual(bad, [], 'a bare `.cbl button{color:…}` out-weighs .act/.composebtn (0,1,1 over 0,1,0): exclude them with :where(:not(.act,…))');
});

const PAGES = fs.readdirSync(path.join(root, 'public')).filter((f) => /\.html$/.test(f)).map((f) => 'public/' + f)
  .concat(fs.readdirSync(path.join(root, 'public/app')).filter((f) => /\.css$/.test(f)).map((f) => 'public/app/' + f));
const PAIRS = [['accent', 'accent-ink'], ['blue', 'on-accent'], ['ok', 'on-accent'], ['green', 'on-accent']]; /* the till's --accent is its amber highlight, not a button fill: its green button is --ok / --on-accent */;
// till.html --accent is the amber highlight (dark ink on it reads 10:1); it is a chip tint, not a button edge: the till's button is --ok
const PAGEBG = ['surface', 'card', 'page', 'paper', 'ground'];
let pairsSeen = 0;
ok('TOKENS: every fill/ink pair a page declares is >= 4.5:1 text and >= 3:1 edge against its page', () => {
  const fails = [];
  for (const f of PAGES) {
    for (const b of blocks(stripComments(styleOf(f, read(f))))) {
      for (const [fill, ink] of PAIRS) {
        const a = tokenIn(b.body, fill); const i = tokenIn(b.body, ink);
        if (!a || !i) continue;
        pairsSeen++;
        const t = ratio(a, i);
        if (t < 4.5) fails.push(f + ' ' + b.sel + ' --' + fill + ' ' + a + ' / --' + ink + ' ' + i + ' = ' + t.toFixed(2) + ':1 text');
        const bgName = PAGEBG.find((n) => tokenIn(b.body, n));
        if (bgName && !(f === 'public/till.html' && fill === 'accent')) { const e = ratio(a, tokenIn(b.body, bgName)); if (e < 3) fails.push(f + ' ' + b.sel + ' --' + fill + ' edge on --' + bgName + ' = ' + e.toFixed(2) + ':1'); }
      }
    }
  }
  assert.ok(pairsSeen >= 8, 'the scan found only ' + pairsSeen + ' pairs: the pins went blind');
  assert.deepStrictEqual(fails, []);
});

// hex ink on a button is allowed only on these lab / design mock pages (they carry their own palette); the list only shrinks
// the one redundant patch left: app.html `.cbl:not(#_) .listend .composebtn` (the readability touch rule bars touching that 1888-score file in a colour PR); remove it with the next change to app.html, then empty this set
const PATCH_OK = new Set(['app.html']);
const HEX_INK_OK = new Set(['authority-forms.html', 'cart-design.html', 'intake.html', 'offer-lab-next.html', 'storefront-design.html', 'supplier-design.html', 'testing.html']);
ok('PAGES: a button rule takes its ink from a token, and no `.cbl:not(#_)` patch re-paints it', () => {
  const sel = /(^|[\s,>+~])(\.act|\.composebtn|\.supact-pri|\.pri|\.btn\.pri)(?![-\w])/;
  const fails = [];
  for (const f of PAGES) {
    const base = path.basename(f);
    for (const b of blocks(stripComments(styleOf(f, read(f))))) {
      if (/^@/.test(b.sel) || !sel.test(b.sel)) continue;
      const m = /(^|;)\s*color\s*:\s*([^;]+)/.exec(b.body);
      if (!m) continue;
      const v = m[2].trim();
      if (/:not\(#_\)/.test(b.sel)) { if (!PATCH_OK.has(base)) fails.push(f + ' [' + b.sel + '] patches a button ink behind :not(#_): fix the shared rule, not the page'); }
      else if (/^#|^rgb|^white|^black/i.test(v) && !HEX_INK_OK.has(base)) fails.push(f + ' [' + b.sel + '] colour ' + v + ' is not a token');
      else if (/^#/.test(v)) {
        const bg = /background(?:-color)?\s*:\s*([^;]+)/.exec(b.body);
        const fillHex = bg && (/#[0-9a-fA-F]{6}\b/.exec(bg[1]) || [])[0];
        if (fillHex && ratio(fillHex, v) < 4.5) fails.push(f + ' [' + b.sel + '] ' + v + ' on ' + fillHex + ' < 4.5');
      }
    }
  }
  assert.deepStrictEqual(fails, []);
});
console.log('button-contrast-1223: ' + count + ' pins, ' + pairsSeen + ' token pairs');
