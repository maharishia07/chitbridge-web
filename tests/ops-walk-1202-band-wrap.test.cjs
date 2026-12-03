'use strict';
/* walk 2 Dec W-35: the bank band's currency note no longer overprints the "n of m in your books" progress at ~1440 px: the progress holds its own width
   (it cannot shrink under its nowrap note) and the currency wraps, so the row wraps. Source-level on bank-band.css; red when the rule is removed. CI only. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-band.css'), 'utf8');
const fixed = (c) => /\.bb-row2 \.bb-progress\{flex:1 0 auto;min-width:max-content\}/.test(c) && /\.bb-row2 \.bb-cur\{white-space:normal\}/.test(c);
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
ok('the progress cannot shrink under its note and the currency may wrap', () => assert.ok(fixed(css)));
ok('the progress note is still nowrap (the reason the progress must not shrink)', () => assert.ok(/\.bb-pnote\{[^}]*white-space:nowrap/.test(css)));
ok('MUTATION: without the rule the overprint is back (red)', () => assert.ok(!fixed(css.replace('.bb-row2 .bb-progress{flex:1 0 auto;min-width:max-content}', ''))));
console.log('3 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
