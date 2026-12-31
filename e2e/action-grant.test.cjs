'use strict';
// @type: unit
// @guard
/**
 * action-grant.test.cjs - REQ-ACTION-GRANT (docs PR #170): an action button is live only when the server says this seat may call it. No browser, no api.
 *
 * OWNS      CBMay (public/app/cb-may.js): fail closed before the answer, live / greyed with the sentence / not drawn · every action button of the four screens (assets, accruals, who can see my books, BAS)
 *           goes through it (peBtn with an action key, the depreciation Run button, the grants Give access and Invite a firm buttons) · the dated baseline of role tests (11 `role === 'entity'`, 21 peOwner()/bkIsOwner() call sites,
 *           30 Nov 2026) may only shrink · the four screens' read gates no longer ask who the seat is.
 * CALLED BY CI (offline guards) · by hand: node e2e/action-grant.test.cjs
 * FLOW      seat maps built from the api's SEAT-MATRIX cells (when the api checkout is beside this one) → CBMay.button renders → counts per seat → source scans fail on a control that bypasses CBMay
 * CARD      28-platform-and-operations/api-standard
 */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, 'public', file), 'utf8');
let failures = 0;
const check = (ok, msg) => { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) failures++; };

require('vm').runInThisContext(fs.readFileSync(path.join(root, 'public', 'app', 'helpers.js'), 'utf8')); /* the page's own esc(), which cb-may.js uses (one escaper, not a copy) */
const CBMay = require('../public/app/cb-may.js');
const { pageText } = require('./lib/page-text.cjs');
const KEYS = [
  'GET /assets', 'POST /assets', 'POST /assets/:id/dispose', 'POST /assets/:id/method', 'GET /assets/:id/missed-years', 'POST /assets/:id/missed-years', 'POST /depreciation/run', 'GET /depreciation/schedule',
  'GET /recurring', 'POST /recurring', 'PATCH /recurring/:id', 'DELETE /recurring/:id', 'POST /recurring/:id/post', 'POST /recurring/:id/skip', 'POST /accruals', 'POST /accruals/:ref/reverse',
  'GET /api/books-grants', 'POST /api/books-grants', 'PATCH /api/books-grants/:id', 'POST /api/books-grants/:id/revoke', 'GET /api/books-grants/log',
  'POST /gst/close', 'POST /gst/pay', 'POST /periods/:fy/:p/:act'
];
const WRITES = KEYS.filter((k) => !k.startsWith('GET'));
const button = '<button type="button" data-testid="x">Do it</button>';
/** render every write action for a seat's map and count what is live, greyed (disabled with its sentence) and not drawn */
const kinds = async (map) => {
  CBMay.reset();
  await CBMay.load('t', () => Promise.resolve({ may: map }));
  let live = 0, grey = 0, hidden = 0;
  WRITES.forEach((k) => { const h = CBMay.button(k, button); if (!h) hidden++; else if (/ disabled /.test(h)) grey++; else live++; });
  return { live, grey, hidden };
};
const answer = (ok, why, show) => ({ ok, why: ok ? null : why, show });
const OWNER_WORDS = 'Only the owner may do this.', MEMBER_WORDS = 'Only the owner can change who reads these books.';

(async () => {
  /* 1. fail closed: nothing answered yet, or the answer could not be read, never draws a live control */
  CBMay.reset();
  const waiting = CBMay.button('POST /assets', button);
  check(/ disabled /.test(waiting) && waiting.includes(CBMay.WAITING), 'before the answer: greyed with "' + CBMay.WAITING + '", never live');
  await CBMay.load('assets', () => Promise.reject(new Error('network')));
  const failed = CBMay.button('POST /assets', button);
  check(/ disabled /.test(failed) && failed.includes(CBMay.FAILED), 'an unreadable answer: greyed with "' + CBMay.FAILED + '"');
  CBMay.reset();
  await CBMay.load('assets', () => Promise.resolve({ nothing: 1 }));
  check(CBMay.of('POST /assets').ok === false, 'a reply without a may map keeps every control closed');
  check(CBMay.button('-', button) === button && CBMay.button(undefined, button) === button, 'a control that calls nothing (Cancel, key "-") is left as it is');

  /* 2. the four seats of the walk */
  const owner = Object.fromEntries(KEYS.map((k) => [k, answer(true, null, true)]));
  const S2 = Object.fromEntries(KEYS.map((k) => [k, k === 'GET /api/books-grants' ? answer(false, MEMBER_WORDS, true) : k.includes('/api/') ? answer(false, MEMBER_WORDS, false) : answer(false, OWNER_WORDS, true)]));
  const S3 = Object.fromEntries(KEYS.map((k) => [k, k.startsWith('GET') && !k.includes('log') ? answer(true, null, true) : k.includes('/api/') ? answer(false, MEMBER_WORDS, false) : answer(false, OWNER_WORDS, true)]));
  const S4 = Object.fromEntries(KEYS.map((k) => [k, k.startsWith('GET') ? answer(false, OWNER_WORDS, true) : answer(false, OWNER_WORDS, false)]));
  const a = await kinds(owner), b = await kinds(S2), c = await kinds(S3), d = await kinds(S4);
  check(a.live === WRITES.length && a.grey === 0 && a.hidden === 0, 'S1 owner: all ' + WRITES.length + ' actions live');
  check(b.live === 0 && b.grey === 15 && b.hidden === 3, 'S2 staff accountant: 0 live, 15 greyed with the sentence, the 3 owner-only grant acts not drawn (' + JSON.stringify(b) + ')');
  check(c.live === 0 && c.grey === 15 && c.hidden === 3, 'S3 adviser: 0 live, 15 greyed, 3 not drawn (' + JSON.stringify(c) + ')');
  check(d.live === 0 && d.grey === 0 && d.hidden === WRITES.length, 'S4 auditor: 0 live, nothing drawn (read-only seat, W15-71)');
  CBMay.reset();
  await CBMay.load('assets', () => Promise.resolve({ may: S2 }));
  check(CBMay.button('POST /assets', button).includes(OWNER_WORDS), 'a greyed control carries the server\'s sentence as title and as a visible line');
  const matrixFile = ['../../chitbridge-api/docs/SEAT-MATRIX.md', '../lcs-api/docs/SEAT-MATRIX.md', '../../lcs-api/docs/SEAT-MATRIX.md'].map((p) => path.join(root, p)).find((p) => fs.existsSync(p));
  if (matrixFile) {
    const matrix = fs.readFileSync(matrixFile, 'utf8');
    const cells = (key) => { const line = matrix.split('\n').find((l) => l.startsWith('| `' + key + '` |')); return line ? line.split('|').map((x) => x.trim()) : null; };
    const bad = KEYS.filter((k) => !k.includes('/api/')).filter((k) => { const row = cells(k); if (!row) return true; return (row[3] === 'yes') !== owner[k].ok || (row[4] === 'yes') !== S2[k].ok; });
    check(bad.length === 0, 'the owner and accountant seats above equal the api SEAT-MATRIX cells for every books key' + (bad.length ? ' (differ: ' + bad.join(', ') + ')' : ''));
  } else console.log('  --  NOT CHECKED: the SEAT-MATRIX comparison, no api checkout beside this one');

  /* 2b. a refused write drops the answer (it can not stay live for 5 minutes), and a change of seat or acting books never serves the old seat's answer */
  CBMay.reset();
  await CBMay.load('assets', () => Promise.resolve({ may: owner }));
  check(CBMay.of('POST /assets').ok === true, 'owner map loaded: POST /assets is live');
  CBMay.refused({ status: 403 });
  check(CBMay.of('POST /assets').ok === false && CBMay.button('POST /assets', button).includes(' disabled '), 'a 403 from a write drops the answer: the control is greyed again until the map is re-read');
  CBMay.reset();
  await CBMay.load('assets', () => Promise.resolve({ may: owner }));
  CBMay.refused({ status: 500 });
  check(CBMay.of('POST /assets').ok === true, 'only a 403 drops it (a 500 is not a refusal)');
  let acting = { store: { id: 'client-a' }, role: 'adviser' };
  globalThis.CBBooksActing = { current: () => acting };
  CBMay.reset();
  await CBMay.load('assets', () => Promise.resolve({ may: owner }));
  check(CBMay.of('POST /assets').ok === true, 'acting for client A: the answer read for A is served');
  acting = { store: { id: 'client-b' }, role: 'adviser' };
  check(CBMay.of('POST /assets').ok === false, "acting for client B: A's answer is never served for B");
  await CBMay.load('assets', () => Promise.resolve({ may: S4 }));
  check(CBMay.count() === 1, 'reading for B sweeps the answers of the seat that is gone (' + CBMay.count() + ' kept)');
  acting = { store: { id: 'client-b' }, role: 'auditor' };
  check(CBMay.of('POST /assets').ok === false, 'the same client under another role (adviser to auditor) is a different seat');
  delete globalThis.CBBooksActing;

  /* 3. every action button of the four screens goes through CBMay */
  const period = read('app/cap-period.js'), accruals = read('app/cap-period-accruals.js'), member = read('app/books-grant-member.js');
  const calls = (src) => {
    const out = [];
    const re = /peBtn\(/g;
    let m;
    while ((m = re.exec(src))) {
      let depth = 1, i = m.index + 6, commas = 0, quote = null;
      for (; i < src.length && depth; i++) {
        const ch = src[i];
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '\'' || ch === '"' || ch === '`') quote = ch; else if (ch === '(') depth++; else if (ch === ')') depth--; else if (ch === ',' && depth === 1) commas++;
      }
      out.push({ at: src.slice(0, m.index).split('\n').length, args: commas + 1, text: src.slice(m.index, i) });
    }
    return out;
  };
  for (const [name, src] of [['cap-period.js', period], ['cap-period-accruals.js', accruals]]) {
    const list = calls(src).filter((x) => !/^peBtn\(tid, /.test(x.text));
    const unkeyed = list.filter((x) => x.args < 5);
    check(list.length > 0 && unkeyed.length === 0, name + ': every peBtn names its action key or "-" (' + list.length + ' calls' + (unkeyed.length ? '; unkeyed at line ' + unkeyed.map((x) => x.at).join(',') : '') + ')');
  }
  /* a raw write button (not peBtn) must be wrapped; BKS016-B06 and B11 are read links that open a box of the return, peReturnSeeClaim a read */
  const rawWrites = period.split('\n').map((l, n) => ({ l, n: n + 1 })).filter((x) => x.l.includes('<button') && /onclick="pe[A-Z]/.test(x.l) && !/fn \+|peReturnSeeClaim|BKS016-B06|BKS016-B11/.test(x.l));
  check(rawWrites.length > 0 && rawWrites.every((x) => x.l.includes('CBMay.button(')), 'cap-period.js: a raw write button (Run depreciation) is wrapped in CBMay.button (' + rawWrites.length + ' found)');
  check(/CBMay\.button\('POST \/api\/books-grants'[\s\S]{0,200}bg_give/.test(member) && /CBMay\.button\('POST \/api\/books-grants'[\s\S]{0,200}bg_invite/.test(member), 'books-grant-member.js: Give access and Invite a firm go through CBMay (a firm or staff seat never sees them)');
  check(!/Nobody can see your books yet/.test(member.slice(member.indexOf('function readView'), member.indexOf('function mayRead'))), 'the read of a seat that may not give access paints no "Nobody can see your books yet" (C-12)');
  check(/function peWhy\(e, fallback\) \{\s*if \(e && e\.status === 403\) CBMay\.refused\(e\)/.test(period), 'peWhy (the one sentence for a failed read or write on these screens) tells CBMay about a 403');
  check(/function phrased\(failure\) \{[^}]*CBMay\.refused\(/.test(read('app/books-grant-api.js')), "the grants screens' phrased() tells CBMay about a 403");
  check(/CBMay\.gate\('assets', 'GET \/assets'/.test(period) && /CBMay\.gate\('accruals', 'GET \/recurring'/.test(accruals), 'the asset register and the accruals read their gate from CBMay, not from a role test (an adviser who may read is no longer blocked: A1, A5, B1)');
  check(!/async function peAssetsView\(body\) \{\s*if \(!peOwner\(\)\)/.test(period) && !/async function peAccrualsView\(body\) \{\s*if \(!peOwner\(\)\)/.test(accruals), 'peAssetsView and peAccrualsView no longer open with peOwner()');
  ['accounts.html', 'network.html'].forEach((f) => { const s = pageText(f); check(s.indexOf('/app/cb-may.js') > 0 && s.indexOf('/app/cb-may.js') < s.indexOf('/app/books-grant-member.js'), f + ' loads cb-may.js before the grants screen'); });

  /* 4. the dated baseline of role tests: it may only shrink (30 Nov 2026: 11 and 21, counted with git grep -c on origin/develop) */
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.(js|html)$/.test(e.name) ? [path.join(dir, e.name)] : []));
  const lines = walk(path.join(root, 'public')).filter((f) => !/cb-may\.js$/.test(f)).flatMap((f) => fs.readFileSync(f, 'utf8').split('\n'));
  const roleSites = lines.filter((l) => /role === 'entity'/.test(l)).length;
  const ownerCalls = lines.reduce((n, l) => n + (l.match(/peOwner\(\)|bkIsOwner\(\)/g) || []).length, 0);
  check(roleSites <= 11, 'role === \'entity\' sites ' + roleSites + ' <= 11 (baseline 30 Nov 2026, may only shrink)');
  check(ownerCalls <= 17, 'peOwner()/bkIsOwner() occurrences ' + ownerCalls + ' <= 17 (the 21 call sites of 30 Nov by git grep -c lines, 17 occurrences by this count after the two screens moved; may only shrink)');
  console.log(failures ? failures + ' failed' : 'all passed');
  process.exitCode = failures ? 1 : 0;
})();
