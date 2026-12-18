'use strict';
/* A vendored BUNDLE (public/engine/tax.js: several engines in one file, header "ADOPTED BUNDLE from chitbridge-engines · …") is adopted code like every other
   ADOPTED file, so the readability guard must not judge it as own code (CTRY-149 web adopt of engines v1.143.0 failed the touch rule on it).
   Exact header only: a hand-written file that merely mentions ADOPTED, or carries the phrase after the head window, is still ours.
   Run: node tests/readab-adopted-bundle-head.test.cjs */
const assert = require('assert');
const { ADOPTED_HEAD, HEAD_BYTES } = require('../tools/readability/measure.cjs');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const adopted = (text) => ADOPTED_HEAD.test(text.slice(0, HEAD_BYTES));
ok(adopted('/* ADOPTED from chitbridge-engines v1.141.0 · bank-recon · sha256 abc — DO NOT EDIT HERE. */\n'), 'the single-engine header is adopted (unchanged)');
ok(adopted('/* ADOPTED BUNDLE from chitbridge-engines · pack-kit v1.136.0 + reg-au v1.143.0 — DO NOT EDIT HERE. */\n'), 'the bundle header is adopted');
ok(!adopted('/* ADOPTED engines are listed in engines.lock.json; this file is ours. */\nfunction own() { return 1; }\n'), 'a hand-written file that mentions ADOPTED is still ours');
ok(!adopted('/* ADOPTED BUNDLE of notes */\nfunction own() { return 1; }\n'), 'ADOPTED BUNDLE without "from chitbridge-engines" is still ours');
ok(!adopted('x'.repeat(HEAD_BYTES + 10) + '\n/* ADOPTED BUNDLE from chitbridge-engines */\n'), 'the phrase after the head window is not a header');
ok(!adopted('// OWNS the guard\n// CALLED BY lib/ai.js\n// ⚠️ numerals.js is ADOPTED from chitbridge-engines (DO NOT EDIT there). This file only CALLS it.\n'), 'own code whose header MENTIONS "ADOPTED from chitbridge-engines" mid-comment is still ours (lib/line-guard.js)');
ok(adopted('// GENERATED header line\n/* ADOPTED from chitbridge-engines v1.5.0 · nums — DO NOT EDIT HERE. */\n'), 'the marker after other leading comment lines is still adopted');
console.log(n + ' checks passed');
