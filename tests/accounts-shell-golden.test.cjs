/* tests/accounts-shell-golden.test.cjs — public/app/accounts-shell.js answers the same after its readability split: unit, refusal and fail closed.
 *
 * OWNS      the replay of tests/fixtures/accounts-shell-golden.json: the file is run in a stand-in page (a vm with a fake document, toast, confirm dialog and log) and driven through
 *           cbRefusalError (with and without core.js's refusalFacts), crmPartiesAll (one page, many pages, a refused heads read), billUseChoiceHTML, counterOfBill / counterWord /
 *           statusWordFor, CBLedger (words, call, run: on and off, a failing call, a second tap), and CBAction (run: done, outcome painter, a painter that throws, queued, cancelled,
 *           no dialog, a second press, a 4xx word, a 5xx, onFail, busy label, an element `out`; once; words). Recorded from the code BEFORE the split (`--golden-write`); a changed
 *           answer, call order or button state fails closed (exit 1).
 * CALLED BY scripts/guards.cjs · CI. No browser, no network.
 * FLOW      accounts-shell.js text → vm context with stand-ins → scenarios → one JSON of what each call answered and which stand-ins it touched → compared byte for byte
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FIXTURE = path.join(__dirname, 'fixtures', 'accounts-shell-golden.json');
const SOURCE = ['accounts-shell.js', 'books-switch.js'].map((name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8')).join('\n'); /* the switch is its own file since 1 Jan 2027 */

/** a stand-in button that records every attribute change */
function fakeButton(id, log) {
  const attrs = { 'data-testid': id };
  return {
    id,
    isConnected: true,
    disabled: false,
    innerHTML: 'Save',
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    setAttribute: (name, value) => { attrs[name] = String(value); log.push(id + ' set ' + name + '=' + value); },
    removeAttribute: (name) => { delete attrs[name]; log.push(id + ' remove ' + name); },
    set textContent(value) { log.push(id + ' text=' + value); },
    attrs
  };
}
/** a fresh stand-in page with the source run in it; `log` is every call the file makes outward */
function page(options) {
  const log = [];
  const opts = options || {};
  const ctx = { console: { log() {}, error() {} }, setTimeout, clearTimeout, Date, Promise, JSON, Object, Array, String, Number, Math, RegExp, Error };
  ctx.window = ctx;
  ctx.tx = (text) => text;
  ctx.esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  ctx.bodyWords = (body, fallback) => (body && (body.detail || body.error)) || fallback;
  ctx.SESSION = { entity: 'e1' };
  ctx.toast = (message) => log.push('toast ' + message);
  ctx.cblog = (level, message) => log.push('log ' + level + ' ' + message);
  ctx.cbQuiet = (message) => log.push('quiet ' + message);
  ctx.document = {
    head: { appendChild: () => {} },
    createElement: () => ({}),
    getElementById: (id) => (id === 'out1' ? (ctx.outEl = { textContent: '', attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } }) : null)
  };
  if (opts.core) {
    ctx.answerWords = (body, status) => (body.rate ? 'Slow down (' + status + ')' : '');
    ctx.refusalFacts = (error, body, rid) => Object.assign(error, { code: 'CORE:' + (body.code || ''), requestId: rid, facts: true });
  }
  if (opts.dialog) ctx.confirmAsk = (title, body, yes, onYes, danger, onNo) => { log.push('ask ' + title + '|' + body + '|' + yes + '|' + danger); (opts.dialog === 'no' ? onNo : onYes)(); };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  return { ctx, log };
}
const plain = (value) => JSON.parse(JSON.stringify(value === undefined ? null : value));
const errorFacts = (error) => ({ message: error.message, status: error.status, code: error.code, hint: error.hint, requestId: error.requestId, kind: error.kind, fix: error.fix, facts: error.facts, hasAt: typeof error.at });
const res = (status, rid) => ({ status, headers: { get: (name) => (name === 'X-Request-Id' ? rid : null) } });

async function scenarios() {
  const out = {};
  /* cbRefusalError */
  for (const core of [false, true]) {
    const { ctx } = page({ core });
    out['refusal core=' + core] = [
      errorFacts(ctx.cbRefusalError(res(409, 'r1'), { code: 'PERIOD_LOCKED', detail: 'January is locked.', hint: 'Ask the owner.', request_id: 'rq9', fix: { action: 'open' } })),
      errorFacts(ctx.cbRefusalError(res(500, ''), null)),
      errorFacts(ctx.cbRefusalError(res(429, 'r2'), { rate: 1 }, 'fallback words')),
      errorFacts(ctx.cbRefusalError({ status: 400 }, { error: 'Bad' }, 'fb'))
    ];
  }
  /* cbRefusalRead */
  {
    const { ctx, log } = page();
    const good = await ctx.cbRefusalRead({ status: 422, headers: { get: () => 'r3' }, clone: () => ({ json: async () => ({ detail: 'No.' }) }) }, 'x');
    const bad = await ctx.cbRefusalRead({ status: 502, headers: { get: () => '' }, clone: () => ({ json: async () => { throw new Error('not json'); } }) }, 'x');
    out.refusalRead = [errorFacts(good), errorFacts(bad), log];
  }
  /* crmPartiesAll */
  {
    const calls = [];
    const { ctx } = page();
    const pages = { 1: { parties: [{ id: 'a' }], next: 2 }, 2: { parties: [{ id: 'b' }], next: 3 }, 3: { parties: [{ id: 'c' }], next: null } };
    const api = (key, o) => { calls.push(key + ':' + JSON.stringify(o)); const n = o && o.query && o.query.page; return Promise.resolve(n ? pages[n] : pages[1]); };
    out.parties = [plain(await ctx.crmPartiesAll(api)), plain(await ctx.crmPartiesAll(api, { heads: 1 })), calls];
    const refused = [];
    const apiRefusing = (key, o) => { refused.push(key + ':' + JSON.stringify(o)); if (o && o.query && o.query.heads) return Promise.reject({ status: 422, code: 'COUNTRY_SET' }); return Promise.resolve({ parties: [{ id: 'z' }], next: null }); };
    out.partiesRefusedHeads = [plain(await ctx.crmPartiesAll(apiRefusing, { heads: 1 })), refused];
    const apiOther = () => Promise.reject({ status: 500 });
    out.partiesOther = await ctx.crmPartiesAll(apiOther, { heads: 1 }).then(() => 'resolved', (failure) => plain(failure));
    out.partiesArray = plain(await ctx.crmPartiesAll(() => Promise.resolve([{ id: 'q' }])));
    out.partiesEndless = (await ctx.crmPartiesAll(() => Promise.resolve({ parties: [{ id: 'r' }], next: 9 }))).parties.length;
  }
  /* small readers */
  {
    const { ctx } = page();
    out.billUse = [ctx.billUseChoiceHTML([{ billRx: true }, { billRx: 1 }]), ctx.billUseChoiceHTML([{ billRx: true }, {}], 'myPick'), ctx.billUseChoiceHTML([]), ctx.billUseChoiceHTML([null])];
    out.counter = [['C2/26-27/0007', null], ['', { name: 'Till A' }], ['xyz', { id: 't9' }], [null, null]].map(([no, till]) => ctx.counterOfBill(no, till)).concat(['C2', 'c10', 'Counter 3', 'counter', '', null, 'Main', ' C4 '].map((word) => ctx.counterWord(word)));
    out.status = [['open'], ['act', { billRx: true }], ['act', {}], ['act'], ['close'], ['other']].map(([to, row]) => ctx.statusWordFor(to, row));
    out.homes = [ctx.chitPageHref('a b'), ctx.disputePageHref('x/y')];
  }
  /* CBLedger */
  for (const on of [true, false]) {
    const { ctx, log } = page({ dialog: 'yes' });
    const io = { ask: (...a) => { log.push('io.ask ' + JSON.stringify(a.slice(0, 3)) + ' danger=' + a[4]); return a[3](); }, working: () => log.push('working'), call: async (v) => { log.push('call ' + v); }, done: async (v) => { log.push('done ' + v); }, failed: (e) => log.push('failed ' + e.message) };
    ctx.CBLedger.run(on, io);
    await new Promise((r) => setTimeout(r, 5));
    out['ledger run on=' + on] = log;
    out['ledger words on=' + on] = plain(ctx.CBLedger.words(on));
  }
  {
    const { ctx, log } = page();
    const io = { ask: (...a) => { a[3](); return a[3](); }, working: () => log.push('working'), call: async () => { throw new Error('boom'); }, done: async () => log.push('done'), failed: (e) => log.push('failed ' + e.message) };
    ctx.CBLedger.run(false, io);
    await new Promise((r) => setTimeout(r, 5));
    out.ledgerFailing = log;
    const calls = [];
    ctx.CBLedger.call({ api: (key, o) => { calls.push(key + JSON.stringify(o)); return 1; } }, true);
    ctx.CBLedger.call({ api: (key, o) => { calls.push(key + JSON.stringify(o)); return 1; } }, false);
    out.ledgerCall = calls;
  }
  /* CBAction */
  const act = async (name, setup, run) => {
    const { ctx, log } = page(setup.page);
    const btn = setup.noButton ? null : fakeButton(setup.id || 'save', log);
    if (setup.connected === false) btn.isConnected = false;
    const answer = await run(ctx, btn, log);
    out['action ' + name] = { answer: plain(answer && answer.error ? Object.assign({}, answer, { error: answer.error.message }) : answer), log, state: btn ? btn.attrs['data-action-state'] || null : null, busy: btn ? btn.attrs['aria-busy'] || null : null, disabled: btn ? btn.disabled : null, html: btn ? btn.innerHTML : null };
  };
  await act('done default', {}, (c, b) => c.CBAction.run(b, async () => 1));
  await act('done sentence', {}, (c, b) => c.CBAction.run(b, async () => 1, { done: 'Saved it' }));
  await act('outcome', {}, (c, b, log) => c.CBAction.run(b, async () => ({ n: 2 }), { outcome: (v) => log.push('outcome ' + JSON.stringify(v)) }));
  await act('outcome throws', {}, (c, b) => c.CBAction.run(b, async () => 1, { outcome: () => { throw new Error('paint'); }, done: 'Posted' }));
  await act('outcome throws no done', {}, (c, b) => c.CBAction.run(b, async () => 1, { outcome: () => { throw new Error('paint'); } }));
  await act('queued', {}, (c, b) => c.CBAction.run(b, async () => ({ queued: true })));
  await act('out element', {}, (c, b) => c.CBAction.run(b, async () => 1, { out: 'out1', done: 'Okay' }).then((r) => { r.outEl = plain(c.outEl); return r; }));
  await act('out missing', {}, (c, b) => c.CBAction.run(b, async () => 1, { out: 'nowhere', done: 'Okay' }));
  await act('busy label', {}, (c, b, log) => c.CBAction.run(b, async () => { log.push('fn'); return 1; }, { busy: 'Recording…' }));
  await act('busy label detached', { connected: false }, (c, b) => c.CBAction.run(b, async () => 1, { busy: 'Wait' }));
  await act('confirm yes', { page: { dialog: 'yes' } }, (c, b) => c.CBAction.run(b, async () => 1, { confirm: { title: 'Sure?', body: '<b>x</b>', yes: 'Do it' } }));
  await act('confirm yes defaults', { page: { dialog: 'yes' } }, (c, b) => c.CBAction.run(b, async () => 1, { confirm: { title: 'Sure?', danger: false } }));
  await act('confirm no', { page: { dialog: 'no' } }, (c, b, log) => c.CBAction.run(b, async () => { log.push('sent'); return 1; }, { confirm: { title: 'Sure?' } }));
  await act('confirm no dialog', {}, (c, b, log) => c.CBAction.run(b, async () => { log.push('sent'); return 1; }, { confirm: { title: 'Sure?' } }));
  await act('fail 4xx', {}, (c, b) => c.CBAction.run(b, async () => { const e = new Error('Month is locked.'); e.status = 409; throw e; }, { failed: 'Nope' }));
  await act('fail 404', {}, (c, b) => c.CBAction.run(b, async () => { const e = new Error('No such thing.'); e.status = 404; throw e; }));
  await act('fail 5xx', {}, (c, b) => c.CBAction.run(b, async () => { const e = new Error('Boom detail'); e.status = 503; throw e; }, { failed: 'Nope' }));
  await act('fail API words', {}, (c, b) => c.CBAction.run(b, async () => { const e = new Error('API 400'); e.status = 400; throw e; }));
  await act('fail already working', {}, (c, b) => c.CBAction.run(b, async () => { throw new Error('Already working on it'); }));
  await act('fail session', {}, (c, b) => c.CBAction.run(b, async () => { throw new Error('Session expired'); }));
  await act('fail offline', {}, (c, b) => c.CBAction.run(b, async () => { throw new Error('Failed to fetch'); }));
  await act('fail kept key', { page: {} }, (c, b) => { c.isKeptKeyWords = (words) => /kept/.test(words); return c.CBAction.run(b, async () => { throw new Error('check first, kept'); }); });
  await act('fail onFail', {}, (c, b, log) => c.CBAction.run(b, async () => { throw new Error('x'); }, { onFail: (w, e) => log.push('onFail ' + w + '|' + e.message) }));
  await act('fail out', {}, (c, b) => c.CBAction.run(b, async () => { const e = new Error('Denied'); e.status = 403; throw e; }, { out: 'out1' }).then((r) => { r.outEl = plain(c.outEl); return r; }));
  await act('fail throws nothing', {}, (c, b) => c.CBAction.run(b, async () => { throw undefined; }));
  await act('no button', { noButton: true }, (c, b) => c.CBAction.run(null, async () => 1, { key: 'k1' }));
  await act('second press', {}, async (c, b) => { const first = c.CBAction.run(b, () => new Promise((r) => setTimeout(() => r(1), 10))); const second = await c.CBAction.run(b, async () => 2); const done = await first; return { first: done, second }; });
  await act('same key new button', {}, async (c, b, log) => { const other = fakeButton('save2', log); const first = c.CBAction.run(b, () => new Promise((r) => setTimeout(() => r(1), 10)), { key: 'K' }); const second = await c.CBAction.run(other, async () => 2, { key: 'K' }); return { first: await first, second }; });
  await act('busy button skipped', {}, async (c, b) => { b.attrs['aria-busy'] = 'true'; return c.CBAction.run(b, async () => 1); });
  await act('once ok', {}, (c, b) => c.CBAction.once(null, b, async () => 'v'));
  await act('once fails', {}, (c, b) => c.CBAction.once('KK', b, async () => { throw new Error('once'); }).catch((e) => ({ threw: e.message })));
  await act('once twice', {}, async (c, b) => { const first = c.CBAction.once('KK', b, () => new Promise((r) => setTimeout(() => r(1), 10))); const second = await c.CBAction.once('KK', b, async () => 2); return { first: await first, second: second === undefined ? 'dropped' : second }; });
  {
    const { ctx } = page();
    out.words = [[new Error('Already working'), 'f'], [new Error('sign in again'), 'f'], [new Error('No answer from the server'), 'f'], [Object.assign(new Error('Plain refusal'), { status: 422 }), 'f'], [Object.assign(new Error('API 422'), { status: 422 }), 'f'], [new Error('weird'), 'fallback'], [new Error('weird'), null], [null, null]].map(([e, f]) => ctx.CBAction.words(e, f));
  }
  return out;
}

(async () => {
  const text = JSON.stringify(await scenarios(), null, 1);
  let checks = 0;
  if (process.argv.includes('--golden-write')) {
    fs.writeFileSync(FIXTURE, text);
    console.log('  recorded ' + text.length + ' bytes');
  } else {
    checks++;
    const same = fs.existsSync(FIXTURE) && fs.readFileSync(FIXTURE, 'utf8') === text;
    console.log((same ? '  ok    ' : '  FAIL  ') + 'accounts-shell answers, calls and button states are the recorded bytes (a changed one fails closed)');
    if (!same) process.exitCode = 1;
  }
  console.log(checks + ' checks');
})();
