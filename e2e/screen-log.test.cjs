// @type: unit
/* screen-log.test.cjs - the screen log credits a whole screen only for a PASSED check that READ a value on it (MNT-38), and the walks really call it.
   Fails when: the rules in lib/screen-log.cjs loosen (opened = pass, short assert, exit code ignored), walk.cjs stops writing the log, or bank-recon-page stops naming BKS014.
   Run: node e2e/screen-log.test.cjs     CALLED BY e2e/run-shard.cjs (every e2e/*.test.cjs is offline) */
'use strict';
const fs = require('fs'), path = require('path');
const SL = require('./lib/screen-log.cjs');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  XX  ') + m); if (!c) bad++; };
const mk = (f) => { const l = SL.make('t'); f(l); return l; };
let r = mk((l) => l.read('BKS014', 'matched 2 and bank-only 1', true)).records(0);
ok(r.length === 1 && r[0].code === 'BKS014' && r[0].result === 'pass' && r[0].assert === 'matched 2 and bank-only 1', 'a passed read with a named value is a pass row {code, step, assert, result}');
r = mk((l) => l.read('BKS014', 'opened', true)).records(0);
ok(r.length === 0, 'a bare "opened" (under 8 characters) credits nothing');
r = mk((l) => { l.read('BKS014', 'matched 2 and bank-only 1', true); l.read('BKS014', 'unexplained is nothing', false); }).records(0);
ok(r.length === 1 && r[0].result === 'fail', 'two reads of one code: any failed read makes it a fail row');
r = mk((l) => l.read('BKS014', 'matched 2 and bank-only 1', true)).records(1);
ok(r[0].result === 'fail', 'a walk that exits non-zero credits no pass');
r = mk((l) => l.read('bank', 'matched 2 and bank-only 1', true)).records(0);
ok(r.length === 0, 'a name that is not a screen code (AAA999) is ignored');
const src = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
ok(/SL\.write\(/.test(src('lib/walk.cjs')) && /screen\(code, what\)/.test(src('lib/walk.cjs')), 'walk.cjs offers w.screen() and writes the log when the walk ends');
ok(/okRead\('BKS014'/.test(src('bank-recon-page.cjs')) && /hook\('bank-recon-page'\)/.test(src('bank-recon-page.cjs')), 'bank-recon-page names BKS014 on the checks that read the Bank screen');
ok(/w\.screen\(SCR_CODE\[sc\]/.test(src('lib/circle-tail.cjs')) && /BKS006/.test(src('lib/circle-tail.cjs')), 'the circle values pass names every screen it found a hand figure on (BKS006 Balance sheet among them)');
ok(/w\.screen\(ACC_CODE\[key\]/.test(src('walk-x-p2p.cjs')) && /BKS011/.test(src('walk-x-p2p.cjs')) && /BKS012/.test(src('walk-x-p2p.cjs')), 'walk-x-p2p names Bills (BKS011) and Cheques (BKS012) on the step that reads them');
ok(/okRead\('BKS026'/.test(src('books-overview.cjs')) && /okRead\('BKS022'/.test(src('opening-live.cjs')), 'books-overview names BKS026 and opening-live names BKS022 on the checks that read them');
ok(/e2e\/\.walk-screens/.test(fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8')), 'the log folder is not committed');
process.exit(bad ? 1 : 0);
