/**
 * tests/engine-sri.test.cjs — the engine-integrity guard (engine-integrity-1223). Fails when any piece is undone:
 *  1 the repo as it stands is consistent with its flag (tools/engine-sri.cjs --check)
 *  2 flag ON in a temp copy: --write puts integrity + data-engine on every engine tag (absolute AND relative src), leaves till.html alone, stamps cb-sw.js;
 *    then ONE changed engine byte, a removed attribute, a wrong version, a stale lock stamp each make --check fail; a CRLF copy of an engine still passes
 *  3 the runtime verdicts (stale / blocked / unknown / off) and what each refuses, through the real public/app/engine-integrity.js
 *  4 core.js asks before a write and late-scripts.js copies the attributes to the node it creates
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const sri = require('../tools/engine-sri.cjs');

const ROOT = path.join(__dirname, '..');
assert.deepStrictEqual(sri.audit(ROOT, false), [], 'the repo is consistent with its engine-integrity flag');

/* ---- 2: a temp repo with the flag on ---- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-sri-'));
const put = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
  fs.writeFileSync(path.join(tmp, rel), text);
};
put('engines.lock.json', JSON.stringify({ pins: { money: '1.0.0' } }));
put('public/engine/money.js', '/* ADOPTED money */\nvar a = 1;\n');
put('public/engine/versions.json', JSON.stringify({ engines: { money: '1.0.0', locale: '2.0.0' } }));
put('public/engine/locale.js', 'var b = 2;\n');
put('public/engine/integrity.json', JSON.stringify({ sri: true, lock: sri.lockStamp(tmp) }));
put('public/cb-sw.js', "const CB_ENGINE_LOCK = '';\n");
const PAGE = '<script src="/app/engine-integrity.js"></script><script src="/engine/money.js"></script>\n<script type="cb-late" data-late-group="x" src="engine/locale.js"></script>\n';
put('public/app.html', PAGE);
put('public/till.html', PAGE);
assert.ok(sri.audit(tmp, false).length > 0, 'flag on and no attributes: --check fails');
sri.audit(tmp, true);
assert.deepStrictEqual(sri.audit(tmp, false), [], 'after --write the temp repo is clean');
const page = fs.readFileSync(path.join(tmp, 'public/app.html'), 'utf8');
assert.strictEqual((page.match(/integrity="sha384-/g) || []).length, 2, 'both the absolute and the relative tag carry integrity');
assert.ok(page.includes('data-engine="money@1.0.0"') && page.includes('data-engine="locale@2.0.0"'), 'data-engine comes from versions.json');
assert.ok(page.includes('data-engine-lock="' + sri.lockStamp(tmp) + '"'), 'the page names the lock stamp');
assert.strictEqual(fs.readFileSync(path.join(tmp, 'public/till.html'), 'utf8'), PAGE, 'the vendored till page is never touched');
assert.ok(fs.readFileSync(path.join(tmp, 'public/cb-sw.js'), 'utf8').includes("'" + sri.lockStamp(tmp) + "'"), 'cb-sw.js carries the lock stamp');

const mutant = (name, change) => {
  const files = ['public/engine/money.js', 'public/app.html', 'engines.lock.json'];
  const keep = {};
  files.forEach((f) => {
    keep[f] = fs.readFileSync(path.join(tmp, f), 'utf8');
  });
  change();
  assert.ok(sri.audit(tmp, false).length > 0, 'MUTANT NOT CAUGHT: ' + name);
  files.forEach((f) => fs.writeFileSync(path.join(tmp, f), keep[f]));
  assert.deepStrictEqual(sri.audit(tmp, false), [], 'restored after ' + name);
};
mutant('one engine byte changed', () => fs.writeFileSync(path.join(tmp, 'public/engine/money.js'), '/* ADOPTED money */\nvar a = 2;\n'));
mutant('an integrity attribute removed', () => fs.writeFileSync(path.join(tmp, 'public/app.html'), page.replace(/ integrity="[^"]*"/, '')));
mutant('a wrong data-engine version', () => fs.writeFileSync(path.join(tmp, 'public/app.html'), page.replace('money@1.0.0', 'money@0.9.0')));
mutant('a new adoption (lock changed)', () => fs.writeFileSync(path.join(tmp, 'engines.lock.json'), JSON.stringify({ pins: { money: '1.1.0' } })));
fs.writeFileSync(path.join(tmp, 'public/engine/money.js'), '/* ADOPTED money */\r\nvar a = 1;\r\n');
assert.deepStrictEqual(sri.audit(tmp, false), [], 'a CRLF copy of an engine hashes the same (read as LF)');

/* ---- 3: the runtime verdicts ---- */
async function runtime(opts) {
  const listeners = {};
  const nodes = (opts.tags || []).map((t) => ({ tagName: 'SCRIPT', getAttribute: (a) => (a === 'data-engine' ? t : null) }));
  const el = () => ({ setAttribute() {}, appendChild() {}, style: {}, textContent: '' });
  const win = {
    document: {
      currentScript: { getAttribute: (a) => (a === 'data-engine-lock' ? opts.lock : null) },
      querySelectorAll: () => nodes,
      querySelector: () => null,
      readyState: 'loading',
      body: { appendChild() {} },
      createElement: el,
      createTextNode: () => ({})
    },
    addEventListener: (n, f) => {
      listeners[n] = f;
    },
    setTimeout: (f) => f(),
    location: { reload() {} },
    fetch: async (url) => {
      if (opts.down) throw new Error('offline');
      return { ok: true, json: async () => (url.includes('integrity') ? { sri: true, lock: opts.servedLock || opts.lock } : { engines: opts.served }) };
    }
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public/app/engine-integrity.js'), 'utf8'), win);
  if (opts.failed && listeners.error) listeners.error({ target: { tagName: 'SCRIPT', getAttribute: (a) => (a === 'data-engine' ? opts.failed : null) } });
  await win.CBEngineIntegrity.check();
  return win.CBEngineIntegrity;
}
(async () => {
  const post = { m: 'POST', p: '/api/chits/1/post' };
  const get = { m: 'GET', p: '/api/chits' };
  const signin = { m: 'POST', p: '/api/auth/signin' };
  let w = await runtime({ lock: 'L1', tags: ['money@1.0.0'], served: { money: '1.0.0' } });
  assert.strictEqual(w.verdict(), 'ok', 'matching pins: ok');
  assert.ok(!w.refuses(post));
  w = await runtime({ lock: 'L1', tags: ['money@1.0.0'], served: { money: '1.1.0' } });
  assert.strictEqual(w.verdict(), 'stale', 'a different pin on the server: stale');
  assert.ok(!w.refuses(post), 'stale never discards typed work');
  w = await runtime({ lock: 'L1', servedLock: 'L2', tags: ['money@1.0.0'], served: { money: '1.0.0' } });
  assert.strictEqual(w.verdict(), 'stale', 'a different lock stamp: stale');
  w = await runtime({ lock: 'L1', tags: ['money@1.0.0'], served: { money: '1.0.0' }, failed: 'money' });
  assert.strictEqual(w.verdict(), 'blocked', 'an engine the browser refused: blocked');
  assert.ok(w.refuses(post), 'blocked refuses a write');
  assert.ok(!w.refuses(get), 'a read is allowed');
  assert.ok(!w.refuses(signin), 'sign-in stays open');
  w = await runtime({ lock: 'L1', tags: ['money@1.0.0'], down: true });
  assert.strictEqual(w.verdict(), 'unknown', 'versions unreachable: unknown');
  assert.ok(!w.refuses(post), 'unknown never blocks');
  w = await runtime({ lock: null, tags: ['money@1.0.0'], failed: 'money' });
  assert.strictEqual(w.verdict(), 'off', 'flag off: nothing runs');
  assert.ok(!w.refuses(post));

  /* ---- 4: the wiring ---- */
  const core = fs.readFileSync(path.join(ROOT, 'public/app/core.js'), 'utf8');
  assert.ok(/engineChecked\(actingEp\(epOf\(key\)\), key\)/.test(core) && /CBEngineIntegrity\.guardWrite\(ep, key\)/.test(core), 'core.js apiOnce asks before a write');
  const late = fs.readFileSync(path.join(ROOT, 'public/app/late-scripts.js'), 'utf8');
  assert.ok(/'integrity', 'data-engine'/.test(late), 'late-scripts.js copies integrity and data-engine');
  ['app.html', 'accounts.html', 'finance.html'].forEach((p) => {
    const html = fs.readFileSync(path.join(ROOT, 'public', p), 'utf8');
    assert.ok(html.indexOf('/app/engine-integrity.js') > 0 && html.indexOf('/app/engine-integrity.js') < html.search(/src="\/?engine\//), p + ' loads engine-integrity.js before its first engine');
  });
  /* ---- 5: the read-only box check (tools/engine-check.cjs) sees a served byte that differs ---- */
  const http = require('http');
  const { execFile } = require('child_process');
  let tampered = false;
  const server = http.createServer((req, res) => {
    const file = path.join(tmp, 'public', req.url.split('?')[0]);
    if (!fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
    let body = fs.readFileSync(file);
    if (tampered && req.url === '/engine/locale.js') body = Buffer.from('var b = 3;\n');
    res.end(body);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = 'http://127.0.0.1:' + server.address().port;
  /* async: the server lives in this process, so a blocking spawn would starve it */
  const checkBox = () => new Promise((done) => execFile(process.execPath, [path.join(ROOT, 'tools/engine-check.cjs'), url, tmp], { encoding: 'utf8', windowsHide: true, timeout: 30000 }, (failure, stdout, stderr) => done({ status: failure ? failure.code : 0, stdout, stderr })));
  const clean = await checkBox();
  assert.strictEqual(clean.status, 0, 'a box serving the adopted bytes passes the engine check: ' + clean.stdout + clean.stderr);
  tampered = true;
  const bad = await checkBox();
  assert.strictEqual(bad.status, 1, 'a box serving one changed engine file fails the engine check');
  assert.ok(/locale: the box serves different bytes/.test(bad.stdout), 'and names the file');
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('engine-sri.test: ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
