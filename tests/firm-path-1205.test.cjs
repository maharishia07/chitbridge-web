/* tests/firm-path-1205.test.cjs — UNIT 04-network/ACC-176-AUDITOR-GRANT (the firm's path: register, people, client connects, access, assign; walk 5 Dec, W-19 · W-20 · W-22 · W-25)
 * Pure: a fake window, no browser. The browser side of W-20 is e2e/walk-books-grant.cjs step M3b.
 * MIN walk (section 1 drives the waiting strip on a fake window; the browser walk is e2e/walk-books-grant.cjs)
 * MIN cream-and-dark-1366-390 (the strip states no colour and no fixed width of its own)
 * MIN aa-contrast (no colour typed in the strip: the page's own token pair)
 * MIN could-not-read-words (a refused or failed read draws nothing, never a guess; a failed answer is said by CBAction)
 * MIN string-layer (its words go through tx) */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
let ok = 0;
const pass = (what) => { ok++; console.log('  ok  ' + what); };

/* 1. W-22: a business that asked the firm to connect is on the firm's Home, with Accept */
async function strip() {
  const calls = [];
  const host = { hidden: true, innerHTML: '', querySelectorAll: () => [] };
  const section = { querySelector: (sel) => (sel === '#bp_waiting' ? host : null) };
  const answers = {};
  const win = {
    esc, tx: (s) => s, CBBooksGrantAsks: { refusal: (f) => f, answerBody: (t) => t.body, answerText: { netApprove: { title: 'Accept?' }, netDecline: { title: 'Refuse?' } } }, CBPracticeKit: { practiceState: { data: { clients: [] } } }, CB_API: 'http://api',
    localStorage: { getItem: () => JSON.stringify({ token: 't' }) },
    fetch: (url, init) => { calls.push((init && init.method) + ' ' + url); const a = answers[url] || { status: 200, body: {} }; return Promise.resolve({ ok: a.status < 300, status: a.status, json: () => Promise.resolve(a.body) }); }
  };
  new Function('window', read('public', 'app', 'books-practice-mine.js').replace(/\}\)\(typeof window[^\n]*$/, '})(window);'))(win);
  const kit = win.CBPracticeKit;
  assert(/id="bp_waiting"/.test(kit.waitingHTML()), 'the section has the slot');
  pass('the practice section carries the waiting slot');
  answers['http://api/api/network/asks'] = { status: 200, body: { to_me: [{ edge_id: 'e1', name: 'Walk Shop', bridge_id: 'ws@x', country: 'AU' }], by_me: [] } };
  kit.paintWaiting(section); await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(host.hidden, false);
  assert(/Walk Shop/.test(host.innerHTML) && /data-bp-accept="e1"/.test(host.innerHTML) && /data-testid="practice-accept"/.test(host.innerHTML), host.innerHTML);
  assert(/Waiting for you/.test(host.innerHTML) && /Connecting gives no access/.test(host.innerHTML));
  pass('a waiting business is named with Accept and Refuse, and the line says connecting gives no access');
  const reads = calls.filter((c) => /asks/.test(c)).length;
  kit.paintWaiting(section); await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(calls.filter((c) => /asks/.test(c)).length, reads, 'the read is kept: a redraw of Home asks the server once');
  pass('a redraw of Home does not ask again (the firm-home call budget)');
  const host2 = { hidden: true, innerHTML: '', querySelectorAll: () => [] };
  const win2 = Object.assign({}, win, { fetch: () => Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({ code: 'OWNER_ONLY' }) }) });
  new Function('window', read('public', 'app', 'books-practice-mine.js').replace(/\}\)\(typeof window[^\n]*$/, '})(window);'))(win2);
  win2.CBPracticeKit.paintWaiting({ querySelector: () => host2 }); await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(host2.hidden, true); assert.strictEqual(host2.innerHTML, '');
  pass('a staff seat (the owner answers requests) draws nothing, and no guess');
  await staffSeatIsNotAsked(win);
}

/** a seat under the business never calls the owner's read (it answered 403 on every Home); the owner's own token still does */
async function staffSeatIsNotAsked(base) {
  const asksOf = async (claims) => {
    const asked = [], slot = { hidden: true, innerHTML: '', querySelectorAll: () => [] };
    const seat = Object.assign({}, base, { CBPracticeKit: { practiceState: { data: { clients: [] } } }, jwtPayload: () => claims, fetch: (url) => { asked.push(url); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ to_me: [], by_me: [] }) }); } });
    new Function('window', read('public', 'app', 'books-practice-mine.js').replace(/\}\)\(typeof window[^\n]*$/, '})(window);'))(seat);
    seat.CBPracticeKit.paintWaiting({ querySelector: () => slot }); await new Promise((r) => setTimeout(r, 20));
    return asked.length;
  };
  assert.strictEqual(await asksOf({ identity_id: 'p1', parent_entity_id: 'firm' }), 0, 'a staff seat makes no call');
  assert.strictEqual(await asksOf({ identity_id: 'firm' }), 1, 'the owner still asks once');
  pass('a staff seat never calls the owner\'s read; the owner still does');
}

/* 2. W-22 root cause: books-practice-mine.js was never loaded by index.html (the One Home fold, 21 Nov), so Add a client and the one line were never drawn.
      THE GUARD: every module whose header says it is called by index.html is a script tag there, and mine.js comes before books-practice.js */
function loaded() {
  const html = read('index.html'), dir = path.join(root, 'public', 'app');
  const missing = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).filter((f) => /CALLED BY[^\n]*index\.html \(script tag/.test(read('public', 'app', f).slice(0, 4000))).filter((f) => !html.includes('/app/' + f));
  assert.deepStrictEqual(missing, [], 'modules that say index.html loads them but it does not: ' + missing.join(', '));
  const net = require('../e2e/lib/page-text.cjs').pageText('network.html'); /* requirement 23 (30 Dec): the client list moved from Home to the Network page */
  assert(net.indexOf('/app/books-practice-mine.js') > 0 && net.indexOf('/app/books-practice-mine.js') < net.indexOf('/app/books-practice.js'), 'mine.js is loaded before books-practice.js');
  assert(net.indexOf('/app/books-grant-asks.js') > 0 && net.indexOf('/app/books-grant-asks.js') < net.indexOf('/app/books-practice-mine.js'), 'the Requests view helper is loaded before the Home strip');
  assert(/answerText\.netApprove/.test(read('public', 'app', 'books-practice-mine.js')) && !/They are told you did not accept/.test(read('public', 'app', 'books-practice-mine.js')), 'the strip reads the Requests view words, none of its own');
  pass('index.html loads every module that names it as its caller, books-practice-mine.js before books-practice.js');
  const practice = read('public', 'app', 'books-practice.js');
  assert(/practiceKit\.waitingHTML/.test(practice) && /practiceKit\.paintWaiting\(section\)/.test(practice));
  pass('the practice section draws the waiting strip and fills it after each draw');
}

/* 3. W-19: the owner reaches the people from the avatar menu on every page */
function people() {
  const avatar = read('public', 'app', 'avatar.js');
  assert(/function upItemsHtml/.test(avatar) && /data-testid="nav-people"/.test(avatar) && /PEOPLE_HREF = '\/employees\.html'/.test(avatar));
  assert(/if \(showSettings\)\s*list\.push\('<a.*nav-people/.test(avatar), 'People stands beside Settings: the owner, on every page that gives Settings');
  pass('the avatar menu has People (owner only, beside Settings) linking /employees.html');
}

/* 4. W-20: Give access never confirms without the yes, and a refusal stays in the open sheet */
function giveAccess() {
  const src = read('public', 'app', 'books-grant-member.js');
  assert(/data-testid="bg-foot"[^>]*position:sticky/.test(src), 'the yes, the answer and the button are one foot that stays in view');
  assert(/if \(!body\.consent \|\| \(adviser && !body\.posting\)\) return sayInSheet/.test(src), 'no confirm without the yes');
  assert(/onFail: sayInSheet/.test(src) && /function sayInSheet\(said\) \{[\s\S]*?out\.textContent = said/.test(src), 'a refusal is written into the sheet');
  pass('Give access: the yes and the answer stay in view, no confirm without the yes, a refusal stays in the sheet');
}

/* 5. W-26: the whole person row is the press target (the name text took the click and did nothing) */
function personRow() {
  const src = read('public', 'app', 'assign-bar.js'), row = src.slice(src.indexOf('function personRow'), src.indexOf('function popoverBody'));
  const spans = (row.match(/<span[^>]*>/g) || []);
  assert(spans.length >= 2 && spans.every((tag) => /pointer-events:none/.test(tag)), 'every word inside the row ignores the pointer, so the row button is always the target: ' + spans.join(' '));
  assert(/ev\.target\.closest\('\[data-as-pick\],\[data-as-pool\]'\)/.test(src), 'the popover resolves the press to the row');
  pass('a press on the name of a person is a press on the row');
}

/* 6. W-31: the Leans-on-us count is who is linked, never a readiness row (the trade-proof row said 'wait' and was counted: a shop with one firm read 2) */
function sidesCount() {
  const win = { document: undefined };
  new Function('window', read('public', 'app', 'sides.js').replace(/\}\)\(typeof window[^\n]*$/, '})(window);'))(win);
  const use = [{ key: 'trade', rows: [{ id: 'nobody', s: 'empty' }] }, { key: 'act', rows: [{ id: 'firm:0' }] }, { key: 'cite', rows: [{ id: 'filings', s: 'later' }, { id: 'proof', s: 'wait' }] }, { key: 'inherit', rows: [{ id: 'inherit', s: 'later' }] }];
  assert.strictEqual(win.CBSides.countOf(use), 1, 'one connected firm reads 1');
  assert.strictEqual(win.CBSides.countOf([{ key: 'act', rows: [{ id: 'firm:0' }, { id: 'actor:0' }] }, { key: 'cite', rows: [{ id: 'proof', s: 'wait' }] }]), 2, 'a firm and a staff seat read 2');
  pass('the sides count skips the readiness rows: one firm reads 1');
}

(async () => {
  personRow(); sidesCount(); await strip(); loaded(); people(); giveAccess();
  console.log(ok + ' ok');
})().catch((e) => { console.error(e); process.exit(1); });
