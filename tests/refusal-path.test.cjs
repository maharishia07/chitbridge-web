'use strict';
/* B7 (ERR-13/4/5/10): the ONE refusal path, in node with a stub page. A problem body -> the sentence AND its hint and code on the card and the toast;
   a dead network -> a named error; a capability that will not load -> a card with its name; empty (200, nothing) apart from failed.
   Run: node tests/refusal-path.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const app = (f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8');
const cx = vm.createContext({ console, setTimeout, clearTimeout, tx: (s, c) => (c && c.key === 'err.PERIOD_OPEN.why' ? 'Fermez le mois.' : s), cbLang: () => 'fr', bidiWrap: (v) => String(v) });
cx.window = cx;
/* refusalFacts + errWords + answerWords are plain functions: lift them out of core.js, scrErr + apiRead + esc out of helpers.js */
const grab = (src, name) => { const i = src.indexOf('function ' + name + '('); let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } };
const core = app('core.js'), helpers = app('helpers.js');
vm.runInContext(['errFix', 'errLabel', 'errWhy'].map((f) => grab(app('core-answers.js'), f)).join('\n') + '\n' + ['refusalFacts', 'errWords'].map((f) => grab(core, f)).join('\n') + '\n' + ['esc', 'errLine', 'cardScreen', 'scrErr', 'apiRead'].map((f) => grab(helpers, f)).join('\n'), cx);
const run = (code) => vm.runInContext(code, cx);

const body = { code: 'PERIOD_LOCKED', detail: 'January is locked.', hint: 'Ask the owner to reopen the month.', request_id: 'abc123', status: 409 };
cx.body = body;
const err = run("(function(){ var e = new Error(errWords(body)); e.status = 409; return refusalFacts(e, body, 'rid'); })()");
ok(err.message === 'January is locked.' && err.hint === body.hint && err.code === 'PERIOD_LOCKED' && err.requestId === 'abc123', 'a problem body: sentence, hint, code and request id ride on the error');
cx.err = err;
const card = run('scrErr(err, "the month")');
ok(card.includes('January is locked.') && card.includes('Ask the owner to reopen the month.') && card.includes('data-cb-error-code="PERIOD_LOCKED"'), 'the card shows the sentence, the next step and carries the code');
ok(!/Something went wrong|Try again/.test(card), 'no generic text on the card');
const net = run("refusalFacts(new Error(\"You're offline\"), null, 'r1', 'network')");
ok(net.kind === 'network' && net.requestId === 'r1' && !net.hint, 'a network failure is marked network and has no invented hint');
const cap = run("(function(){ var e = new Error('Could not load the books capability.'); e.capability = 'books'; return e; })()");
cx.cap = cap;
ok(run('scrErr(cap)').includes('load books'), 'a capability that fails to load shows one card with its name');

const shell = app('cb-words.js'); /* rewordPlain · friendlyErr · toastRefusal live in the neutral words file since the customer delink */
vm.runInContext([grab(shell, 'rewordPlain'), grab(shell, 'friendlyErr'), grab(shell, 'toastRefusal')].join(String.fromCharCode(10)), cx);
const sessionErr = run("(function(){ var e = new Error('Your session expired, sign in again.'); e.code = 'AUTH_EXPIRED'; return e; })()");
cx.sessionErr = sessionErr; cx.window.CB_LAST_REFUSAL = sessionErr;
ok(run('friendlyErr(sessionErr)') === sessionErr.message && run('toastRefusal(friendlyErr(sessionErr)).attr').includes('AUTH_EXPIRED'), 'friendlyErr leaves an api error with a code alone, so its toast keeps the code');
ok(run("friendlyErr(new Error('Failed to fetch'))").includes('network hiccup'), 'a codeless network failure is still reworded');

/* ERR-14: cbStampRefusal puts the code on a screen's OWN line about a fresh refusal (stub nodes, no browser) */
vm.runInContext('var REFUSAL_FRESH_MS = 3000;' + grab(shell, 'cbStampRefusal'), cx);
const node = (text, kids, attrs) => { const n = { nodeType: 1, children: kids || [], attrs: Object.assign({}, attrs), textContent: text + (kids || []).map((k) => k.textContent).join(''), hasAttribute(k) { return k in this.attrs; }, getAttribute(k) { return this.attrs[k] || null; }, setAttribute(k, v) { this.attrs[k] = v; }, closest() { return null; } };
  n.querySelectorAll = () => { const all = []; const walk = (x) => x.children.forEach((c) => { all.push(c); walk(c); }); walk(n); return all; }; return n; };
const line = node('Locked: January is locked.'), other = node('Saved'), wrap = node('', [line, other]);
cx.stampWrap = wrap; cx.window.CB_LAST_REFUSAL = Object.assign(new Error('January is locked.'), { code: 'PERIOD_LOCKED', at: Date.now() });
ok(run('cbStampRefusal(stampWrap)') === 1 && line.attrs['data-cb-error-code'] === 'PERIOD_LOCKED' && !other.attrs['data-cb-error-code'] && !wrap.attrs['data-cb-error-code'], 'the innermost line holding the refusal words is stamped, nothing else');
cx.window.CB_LAST_REFUSAL.at = Date.now() - 10000; line.attrs = {};
ok(run('cbStampRefusal(stampWrap)') === 0, 'a refusal older than 3 s stamps nothing');

/* a screen's own friendlier sentence keeps the refusal's code once it says so with cbRefusalSaid (lane errReg, 2 Dec: the CRM remove and lead import 409 words) */
vm.runInContext([grab(shell, 'cbRefusalSaid'), grab(shell, 'cbRefusalFresh'), grab(shell, 'toastLevel')].join(String.fromCharCode(10)), cx);
cx.dues = Object.assign(new Error('There are open dues.'), { code: 'HAS_DUES', status: 409, at: Date.now() });
cx.window.CB_LAST_REFUSAL = cx.dues;
ok(run("toastRefusal('There are dues open on this party.').attr") === '', 'a friendly plain sentence nobody registered carries no code on its toast');
ok(run("toastRefusal(cbRefusalSaid(dues, 'There are dues open on this party.')).attr").includes('HAS_DUES'), 'the same sentence registered with cbRefusalSaid carries the refusal code on its toast');
const saidLine = node('There are dues open on this party.'), saidWrap = node('', [saidLine]);
cx.saidWrap = saidWrap;
ok(run('cbStampRefusal(saidWrap)') === 1 && saidLine.attrs['data-cb-error-code'] === 'HAS_DUES', 'the line that paints the registered sentence is stamped with the code');
ok(run("cbRefusalSaid({ message: 'x' }, 'words')") === 'words' && run("cbRefusalSaid(null, 'words')") === 'words', 'an error with no code, or none, is left alone and the words pass through');

(async () => {
  cx.api =(key) => key === 'empty' ? Promise.resolve([]) : key === 'full' ? Promise.resolve([1]) : key === 'slow' ? new Promise(() => {}) : Promise.reject(err);
  const empty = await run("apiRead('empty')"), full = await run("apiRead('full')"), failed = await run("apiRead('bad')");
  ok(empty.state === 'empty' && !empty.error, 'a 200 with nothing is empty, not failed');
  ok(full.state === 'ok' && full.data.length === 1, 'a 200 with rows is ok');
  ok(failed.state === 'failed' && failed.error === err, 'a refusal is failed and carries the error');
  const slow = await run("apiRead('slow', null, null, 30)");
  ok(slow.state === 'failed' && slow.error.kind === 'timeout', 'a read with no answer inside the limit is failed (timeout), so a spinner ends in the card');
  console.log(n + ' ok');
})();

/* cbRefusalError (accounts-shell.js): the Error a raw fetch() page throws for a refusal carries the server's words, status, code and hint, with core.js (refusalFacts) and without it */
vm.runInContext([grab(app('cb-words.js'), 'bodyWords'), grab(app('accounts-shell.js'), 'cbRefusalError'), grab(app('accounts-shell.js'), 'refusalSentence'), grab(app('accounts-shell.js'), 'refusalRequestId'), grab(app('accounts-shell.js'), 'refusalFactsHere')].join(String.fromCharCode(10)), cx);
cx.res = { status: 403, headers: { get: () => 'req9' } };
const raw = run("cbRefusalError(res, { code: 'BOOKS_GRANT_RATE', detail: 'Too many looks.', hint: 'Wait a minute.' })");
assert(raw.message === 'Too many looks.' && raw.status === 403 && raw.code === 'BOOKS_GRANT_RATE' && raw.hint === 'Wait a minute.' && raw.requestId === 'req9', 'cbRefusalError carries words, status, code, hint, request id');
console.log('  ok  cbRefusalError carries the refusal facts');
assert(cx.window.CB_LAST_REFUSAL === raw, 'cbRefusalError sets CB_LAST_REFUSAL');
console.log('  ok  the last refusal is kept for the toast');

/* ERROR ROUND card: the code and request id small, and the screen when named; the fix rides on the error */
cx.fixed = { message: 'Lock the books first.', code: 'PERIOD_OPEN', status: 409, requestId: 'rq1', screen: 'books.close', fix: { action: 'retry', label: 'Close the month' } };
const small = run('scrErr(fixed, "the month")');
assert(small.includes('data-cb-screen="books.close"') && small.includes('PERIOD_OPEN · rq1'), 'the card carries the code and request id small, and the screen');
assert(!run('scrErr({ message: "x", code: "C3" })').includes('data-cb-screen'), 'no screen named, no data-cb-screen');
assert(small.includes('data-cb-fix="retry"') && small.includes('Close the month') && small.includes('data-cbsid="CMP068-B01"'), 'the card draws the register fix as one registered button');
cx.linked = { message: 'x', code: 'C1', fix: { link: '/accounts.html#setup', label: 'Finish setup' } };
assert(run('scrErr(linked)').includes('href="/accounts.html#setup"'), 'a link fix is one link');
assert(!run('scrErr({ message: "x", code: "C2", fix: { link: "javascript:alert(1)", label: "Bad" } })').includes('err-fix') && !run('scrErr({ message: "x" })').includes('err-fix') && !run('scrErr({ message: "x" })').includes('err-fix-text'), 'no fix or an unsafe link draws nothing');
assert(run('scrErr({ message: "x", code: "C3", fix: { none: true, label: "Tell support the code" } })').includes('data-testid=\\"err-fix-text\\">Tell support the code</div>'.replace(/\\/g, '')) && !/<button[^>]*err-fix/.test(run('scrErr({ message: "x", code: "C3", fix: { none: true, label: "Tell support the code" } })')), 'a none fix is one plain line, no button');
assert(!run('scrErr({ message: "x", code: "C4", fix: { action: "retry", label: "Try" } })').includes('err-fix-text'), 'a fix with an action is the button only, never also the line');
console.log('  ok  the ERROR ROUND card shows code, request id, screen and the one fix');
assert(small.includes('Fermez le mois.') && small.includes('data-cb-lang="fr"') && !small.includes('Lock the books first.'), 'the sentence reads its tx key err.<CODE>.why in the shop language, with data-cb-lang');
cx.plain = { message: 'No key here.', code: 'NO_KEY_CODE' };
assert(run('scrErr(plain)').includes('No key here.'), 'a code with no key falls back to the api English sentence: never blank');
console.log('  ok  the card reads its language keys and falls back to the api sentence');
