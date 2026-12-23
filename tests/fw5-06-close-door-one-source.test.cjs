/* tests/fw5-06-close-door-one-source.test.cjs — FW5-06 (walk 23 Dec 2026): the BAS Close button and the sentence beside it read ONE source, the server's may answer for POST /gst/close.
 * HAND (words written first; the server stays owner-only, nothing widens): the may answer is { ok, why, show } per seat.
 *   owner               { ok true,  show true }                        -> the Close button is live, no sentence
 *   shop's accountant   { ok false, show true,  why 'Only the owner may do this.' } -> the button is greyed WITH that sentence (title + visible line); the sentence reads the same words
 *   auditor             { ok false, show false, why 'Only the owner may do this.' } -> no button; the sentence reads the same words
 * GUARD (the enforcer): no web file types the sentence 'Only the owner closes and pays'; peOwnerOnlyCloses reads CBMay.of('POST /gst/close'). Checked on the real files and on two MUTATIONS, each must go red.
 * CARD 14-accounting/periods-month-lock-year-close   */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const WORDS = 'Only the owner may do this.';
const KEY = 'POST /gst/close';
const SEATS = {
  owner: { ok: true, why: null, show: true },
  accountant: { ok: false, why: WORDS, show: true },
  auditor: { ok: false, why: WORDS, show: false }
};
const grab = (src, re, what) => { const m = re.exec(src); assert.ok(m, what + ' not found'); return m[0]; };
async function seat(name) {
  const ctx = { SESSION: { token: 'seat-' + name }, esc: (s) => String(s).replace(/"/g, '&quot;'), tx: (s) => s, console, Date, Promise, Object, JSON, String };
  vm.createContext(ctx);
  vm.runInContext(read('public/app/cb-may.js') + '\n;globalThis.CBMay = CBMay;', ctx);
  const cap = read('public/app/cap-period.js');
  vm.runInContext(grab(cap, /const peBtn = [^\n]*\n[^\n]*\n/, 'peBtn') + '\n' + grab(read('public/app/cap-period-accruals.js'), /const peOwnerOnlyCloses = [^\n]*\n/, 'peOwnerOnlyCloses') + '\n;globalThis.peBtn = peBtn; globalThis.sentence = peOwnerOnlyCloses;', ctx);
  await ctx.CBMay.load('bas', async () => ({ may: { [KEY]: SEATS[name] } }));
  return ctx;
}
(async () => {
  let n = 0;
  const ok = (name, fn) => Promise.resolve().then(fn).then(() => { n++; console.log('  ok   ' + name); });
  await ok('owner: the Close button is live and carries no sentence', async () => {
    const c = await seat('owner'), html = c.peBtn('pr-close', 'Close FY27 Q2', 'x()', undefined, KEY);
    assert.ok(/data-testid="pr-close"/.test(html) && !/disabled/.test(html) && !/may-why/.test(html), html);
  });
  await ok('shop accountant: the button is drawn, greyed, with the may answer\'s sentence in its title and on screen', async () => {
    const c = await seat('accountant'), html = c.peBtn('pr-close', 'Close FY27 Q2', 'x()', undefined, KEY);
    assert.ok(/data-testid="pr-close"/.test(html) && /disabled/.test(html) && html.includes('title="' + WORDS + '"') && html.includes('data-testid="may-why">' + WORDS), html);
    assert.strictEqual(c.sentence(), WORDS, 'the sentence and the button read the same words');
  });
  await ok('auditor: no Close button at all, and the sentence is the same words', async () => {
    const c = await seat('auditor');
    assert.strictEqual(c.peBtn('pr-close', 'Close FY27 Q2', 'x()', undefined, KEY), '');
    assert.strictEqual(c.sentence(), WORDS);
  });
  await ok('GUARD real files: the sentence is typed nowhere in the web, and peOwnerOnlyCloses reads the may answer', () => {
    const files = fs.readdirSync(path.join(__dirname, '..', 'public', 'app')).filter((f) => f.endsWith('.js'));
    const typed = files.concat(['../accounts.html']).filter((f) => /Only the owner closes and pays/.test(read('public/app/' + f)));
    assert.deepStrictEqual(typed, []);
    assert.ok(/peOwnerOnlyCloses = \(\) => tx\(CBMay\.of\('POST \/gst\/close'\)\.why\)/.test(read('public/app/cap-period-accruals.js')));
  });
  await ok('GUARD mutations go red: a typed sentence, and a reader that skips the may answer', () => {
    const real = read('public/app/cap-period-accruals.js');
    const typedBack = real + "\nconst x = tx('Only the owner closes and pays GST');";
    assert.ok(/Only the owner closes and pays/.test(typedBack));
    const detached = real.replace("CBMay.of('POST /gst/close').why", "'Only the owner'");
    assert.ok(!/peOwnerOnlyCloses = \(\) => tx\(CBMay\.of\('POST \/gst\/close'\)\.why\)/.test(detached));
  });
  console.log('fw5-06-close-door-one-source: ' + n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
