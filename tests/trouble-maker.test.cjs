/**
 * trouble-maker.test.cjs — the trouble maker (public/app/trouble-maker.js) and its locks: the till and the module hold one table of line levels, no page loads the file by itself,
 * and each trouble does what it says. Pure: the files in a vm with stand-ins. Run: node tests/trouble-maker.test.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (...p) => fs.readFileSync(path.join(PUB, ...p), 'utf8');
let pass = 0, fail = 0;
const ok = (what, cond) => { if (cond) pass++; else { fail++; console.log('  ✗ ' + what); } };

function world() {
  const kept = {};
  const window = {
    sessionStorage: { getItem: (k) => kept[k] || null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } },
    setTimeout: (fn) => { setImmediate(fn); return 1; }, setInterval: () => 1, clearInterval() {},
    Response: class { constructor(body, init) { this.body = body; this.status = init.status; this.headers = init.headers; } },
    location: { hash: '#bank', reload() {}, assign() {} },
  };
  window.window = window;
  window.cbStoreRead = (k, fallback, o) => (kept[k] ? (o && o.json ? JSON.parse(kept[k]) : kept[k]) : fallback);
  vm.runInNewContext(read('app', 'trouble-maker.js'), window);
  window.CBTrouble.use({ parts: ['booksEventsBatch'], partSize: 100, asked: () => 150, count: () => Promise.resolve({ books: 150, twice: 0 }) });
  return window.CBTrouble;
}
const body = (from, n) => ({ events: Array.from({ length: n }, (_, i) => ({ client_ref: 'bank:x-' + (from + i) })) });
const sender = () => { const sent = []; const send = (how) => { sent.push(how || {}); return Promise.resolve({ status: 200 }); }; send.sent = sent; return send; };

(async () => {
  /* one table of line levels, the till's */
  const till = read('till.html');
  const table = till.slice(till.indexOf('var NETS = {'), till.indexOf('\n};', till.indexOf('var NETS = {')) + 3);
  const nets = vm.runInNewContext(table + ';NETS');
  const T = world();
  for (const id of Object.keys(nets)) {
    if (id === 'full') continue;
    const mine = T.LEVELS[id] || {};
    ok('level ' + id + ' is the till’s', ['label', 'ms', 'drop', 'off'].every((k) => mine[k] === nets[id][k]));
  }
  ok('and no level of its own', Object.keys(T.LEVELS).every((id) => nets[id]));

  /* nobody loads it by itself */
  const pages = fs.readdirSync(PUB).filter((f) => f.endsWith('.html'));
  ok('no page names the file', pages.every((f) => !/trouble-maker\.js/.test(read(f))));
  const door = read('app', 'trouble-door.js');
  ok('the loader asks the host name and the server before it loads', /LOCAL\.test\(location\.hostname\)/.test(door) && /api\('troubleDoor'\)\.then\(load,/.test(door));

  ok('first, middle, last of three parts', T.chosen('first', 3) === 1 && T.chosen('middle', 3) === 2 && T.chosen('last', 3) === 3);
  ok('one part only: all three are it', ['first', 'middle', 'last'].every((at) => T.chosen(at, 1) === 1));

  let send = sender();
  await T.around('booksEventsBatch', send, body(0, 100));
  ok('not armed: the call goes as it was', send.sent.length === 1);

  T.arm(['lost'], 'first', 0);
  send = sender();
  const lost = await T.around('booksEventsBatch', send, body(0, 100)).then(() => 'answered', (e) => e.name);
  ok('answer lost: the server got it, the page got nothing', send.sent.length === 1 && lost === 'TypeError');
  const next = await T.around('booksEventsBatch', send, body(100, 50)).then((r) => r.status);
  ok('it happens once: the next part goes', next === 200);
  const result = await T.result();
  ok('the result counts what was asked and what the books hold', result.asked === 150 && result.books === 150 && result.twice === 0 && result.parts === 2);

  T.arm(['busy'], 'last', 0);
  send = sender();
  await T.around('booksEventsBatch', send, body(0, 100));
  const busy = await T.around('booksEventsBatch', send, body(100, 50));
  ok('busy at the last part: a 503 that says when to come back, nothing sent for it', busy.status === 503 && busy.headers['Retry-After'] === '5' && send.sent.length === 1);

  T.arm(['again'], 'first', 0);
  send = sender();
  await T.around('booksEventsBatch', send, body(0, 100));
  ok('sent again as a second browser would: two sends, the second its own', send.sent.length === 2 && send.sent.some((how) => how.second));

  T.arm(['signout'], 'first', 0);
  send = sender();
  await T.around('booksEventsBatch', send, body(0, 100));
  ok('signed out: the part goes without the sign-in', send.sent[0].noToken === true);

  T.arm(['off'], 'first', 0);
  send = sender();
  const down = await T.around('booksDaybook', send).then(() => 'answered', (e) => e.message);
  ok('no network: every call fails as a dropped line does', down === 'Failed to fetch' && send.sent.length === 0);
  T.stop();
  ok('Stop now ends it', !T.armed());

  console.log('\n  ' + (fail ? '✗ ' : '✓ ') + pass + ' passed · ' + (pass + fail) + ' checks');
  process.exit(fail ? 1 : 0);
})();
