/* cap-dispute-service-load-1222.test.cjs — T1: the disputes screen and the service clock, LOADED and CALLED (22 Dec 2026, cov-cap-1222)
 * OWNS      public/app/cap-dispute.js (the roster helpers, the banner, the queue through CBDispute.mount) and public/app/cap-service.js (the duration word, the two clocks, a pause row, the open and the response).
 * CALLED BY the web CI run (node tests/cap-dispute-service-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never a copy of what the script printed. Each module runs in a vm under its REAL absolute file name (the run recorder credits nothing else).
 *           Nothing inline in a page is needed by these two files.
 * CARD      03-disputes-service-and-register/service-request-sla-pause
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const escJs = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const txf = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '{' + k + '}'));
/** a vm context has its own Object/Array: compare by value */
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 400));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'should not hold «' + part + '» in ' + String(html).slice(0, 400));
const later = () => new Promise((resolve) => setImmediate(resolve));
function run(file, extra) {
  const box = Object.assign({ console, esc, escJs, tx: (s) => s, txf, setTimeout, clearTimeout }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return box;
}
const RAIDA_KINDS = { risk: { icon: '⚠️', label: 'Risk' }, issue: { icon: '🔴', label: 'Issue' }, action: { icon: '➡️', label: 'Action' } };
const RAIDA_ENDINGS = { resolved: { label: 'Resolved' }, accepted: { label: 'Accepted' }, action: { label: 'Action' } };

(async () => {
  /* ───────── the disputes ───────── */
  const baseD = (extra) => Object.assign({ nm: (name, fallback) => name || fallback, cap: (s) => s.charAt(0).toUpperCase() + s.slice(1), chitIsSelf: (id) => id === 'me', UI: { dispSel: null, folder: 'task', disputeOpen: 0, adv: {} }, EP: {} }, extra || {});
  const PARTIES = [{ role: 'party', entity_id: 'me', display_name: 'Me Shop' }, { role: 'party', entity_id: 'x', display_name: "O'Neil", dispute_status: 'open' }, { role: 'party', entity_id: 'y', display_name: 'Done Co', dispute_status: 'resolved' }, { role: 'watcher', entity_id: 'w', display_name: 'Watcher' }];

  await say('dispute roster: the resolve buttons go to the open parties only, with the name carried quote-safe; no split gives one chit-wide Resolve; the raiser line names who is you', () => {
    const logged = [];
    const d = run('cap-dispute.js', baseD({ cblog: (level, words) => logged.push(level + ': ' + words) }));
    const parties = d.disputeParties({ participants: PARTIES });
    assert.strictEqual(parties.map((p) => p.entity_id).join(), 'x,y');
    const buttons = d.disputeResolveBtns(parties, 'c1', 'd1', true);
    assert.strictEqual(buttons.split('<button').length - 1, 1);
    has(buttons, "onclick=\"resolveDispute('c1','d1','x','O%27Neil')\">Resolve O'Neil</button>");
    has(buttons, 'class="db-res"');
    assert.strictEqual(d.disputeResolveBtns(parties, 'c1', 'd1', false), '');
    const single = d.disputeResolveBtns([], 'c1', 'd1', true, 'big');
    has(single, "class=\"big\" data-testid=\"dispute-resolve-open\" onclick=\"resolveDispute('c1','d1')\">Resolve</button>");
    const dispute = { raised_by_display_name: 'Acme', participants: PARTIES };
    assert.strictEqual(d.disputeRoster(dispute, parties, true), "Acme (raiser) (you) · Me Shop (you) · O'Neil · Done Co");
    assert.strictEqual(d.disputeRoster(dispute, parties, false), "Acme (raiser) · Me Shop (you) · O'Neil · Done Co");
    d.disputeLogFailure('raise', { message: 'boom' });
    d.disputeLogFailure('raise', null);
    same(logged, ['warn: disputes: raise — boom', 'warn: disputes: raise — no answer']);
  });

  await say('disputeBanner: counts the open ones and names the both-signed proof; resolved ones alone say so; none says nothing', () => {
    const d = run('cap-dispute.js', baseD());
    const open = { dispute_id: 'd1', status: 'open', category: 'quality', participants: PARTIES };
    const done = { dispute_id: 'd2', status: 'resolved', category: 'payment', participants: PARTIES };
    const html = d.disputeBanner({ proof: 'ok', disputes: [open, open, done] });
    has(html, '2 disputes open on this record');
    has(html, '⚖️ both-signed record');
    has(html, '<optgroup label="OPEN">');
    has(html, '<optgroup label="CLOSED">');
    has(html, "Payment · with O'Neil, Done Co · ✓ resolved");
    has(d.disputeBanner({ disputes: [done] }), 'Disputes (resolved)');
    lacks(d.disputeBanner({ disputes: [open] }), 'both-signed');
    has(d.disputeBanner({ disputes: [open] }), '1 dispute open on this record');
    assert.strictEqual(d.disputeBanner({ disputes: [] }), '');
    assert.strictEqual(d.disputeBanner(null), '');
  });

  await say('CBDispute.mount: the queue is read a page at a time, the count bar and the pager say the totals, a pager press reads the next page, a changed filter reads page 1 again', async () => {
    const asked = [], cfgs = [], host = {}, els = {}, list = { refresh() {}, destroy() {} };
    const element = (id) => els[id] || (els[id] = { innerHTML: '' });
    const reply = { rows: [{ dispute_id: 'd7', chit_id: 'c7', status: 'open', mine: true, auto_subject: 'Bill 12', category: 'quality', others: [{ display_name: 'Beta' }, {}], reason: 'Two short', created_at: '2026-10-03T08:00:00Z', resolution_note: '' }], total: 120, counts: { open: 3, resolved: 1 } };
    const opened = [];
    const d = run('cap-dispute.js', baseD({
      document: { getElementById: element },
      api: async (key, opts) => { asked.push([key, JSON.parse(JSON.stringify(opts.query))]); return reply; },
      CBList: { mount: (hostEl, cfg) => { cfgs.push(cfg); return list; } },
      CBLocale: { date: (ts) => String(ts).slice(0, 10) },
      CBSheet: { open: (id) => opened.push(id) }
    }));
    const el = element('host');
    await d.CBDispute.mount(el);
    same(asked[0], ['disputeQueue', { status: 'open', sort: 'old', page: 1, limit: 50 }]);
    has(els.dp_bar.innerHTML, '<span class="tk-count" data-testid="dp-count"><b>3</b> open · 1 resolved</span>');
    const cfg = cfgs[0];
    assert.strictEqual(cfg.columns.map((c) => c.key).join(), 'what,where,with,why,when,note');
    assert.strictEqual(cfg.defaultCols.join(), 'what,where,with');
    const row = reply.rows[0];
    const cell = (key) => cfg.columns.filter((c) => c.key === key)[0].cell(row);
    assert.strictEqual(cell('what'), '<b>Bill 12</b> <span class="sub">Quality</span>');
    assert.strictEqual(cell('where'), '<span class="tag amber" data-testid="dp-word-d7">Open</span> <span class="sub">You raised</span>');
    assert.strictEqual(cell('with'), 'Beta, a party');
    assert.strictEqual(cell('why'), 'Two short');
    assert.strictEqual(cell('when'), '2026-10-03');
    const resolved = { dispute_id: 'd8', status: 'resolved', mine: false };
    assert.strictEqual(cfg.columns[1].cell(resolved), '<span class="tag green" data-testid="dp-word-d8">Resolved</span> <span class="sub">Against you</span>');
    assert.strictEqual(cfg.columns[2].cell(resolved), 'everyone on the chit');
    assert.strictEqual(cfg.columns[0].cell({ purpose: 'A walk' }), '<b>A walk</b> <span class="sub">Other</span>');
    assert.strictEqual(cfg.columns[0].cell({}), '<b>Chit</b> <span class="sub">Other</span>');
    /* 120 rows at 50 a page = 3 pages; on page 1 Back is off */
    const pager = cfg.remote.foot();
    has(pager, '<span class="sub" data-testid="dp-page">Page 1 of 3</span>');
    has(pager, 'data-testid="dp-prev" disabled');
    lacks(pager, 'data-testid="dp-next" disabled');
    assert.strictEqual(cfg.remote.total(), 120);
    el.onclick({ target: { closest: () => ({ disabled: false, getAttribute: () => '1' }) } });
    await later();
    assert.strictEqual(asked[1][1].page, 2);
    el.onclick({ target: { closest: () => null } });
    await later();
    assert.strictEqual(asked.length, 2);
    cfg.remote.onQuery({ q: ' fan ', filt: { status: 'resolved', side: 'mine' }, sort: { key: 'new' } });
    await later();
    const q = asked[2][1];
    assert.strictEqual(q.status + '/' + q.side + '/' + q.sort + '/' + q.q + '/' + q.page, 'resolved/mine/new/fan/1');
    cfg.onOpen(row);
    same(opened, ['c7']);
  });

  await say('CBDispute.mount: a refused or failed read is said in words with a retry; an unset server says so; a row with no sheet is logged', async () => {
    const els = {}, logged = [];
    const element = (id) => els[id] || (els[id] = { innerHTML: '' });
    let outcome = { fail: { status: 404, message: 'x' } };
    const d = run('cap-dispute.js', baseD({
      document: { getElementById: element }, cblog: (level, words) => logged.push(level + ': ' + words),
      api: async () => { if (outcome.fail) throw outcome.fail; return outcome.ok; }, CBList: { mount: () => ({ refresh() {}, destroy() {} }) }
    }));
    const el = element('host');
    await d.CBDispute.mount(el);
    has(el.innerHTML, 'data-testid="dp-fail"');
    has(el.innerHTML, "Couldn't find the disputes");
    assert.ok(typeof els.dp_retry.onclick === 'function');
    outcome = { fail: new Error('offline') };
    await d.CBDispute.mount(el);
    has(el.innerHTML, "Couldn't read the disputes. Check the connection and try again.");
    assert.strictEqual(logged[logged.length - 1], 'error: disputes: the queue could not be read — offline');
    outcome = { ok: { code: 'DISPUTES_NOT_SET_UP' } };
    await d.CBDispute.mount(el);
    has(el.innerHTML, 'Disputes are not set up on this server yet.');
    d.CBDispute.open({ chit_id: 'c1', dispute_id: 'd1' });
    assert.strictEqual(logged[logged.length - 1], 'error: disputes: the chit sheet is not on this page');
  });

  /* ───────── the service clock ───────── */
  const S = (extra) => run('cap-service.js', Object.assign({ CBLocale: { datetime: (v) => 'DT:' + v }, modal: () => {}, closeModal() {}, toast() {}, MSG: { fail: (v, e) => v + ': ' + e.message } }, extra || {}));

  await say('svcDur: minutes under an hour, hours with minutes under a day, days with hours; the sign is dropped, nothing is zero', () => {
    const s = S();
    assert.strictEqual(s.svcDur(0), '0m');
    assert.strictEqual(s.svcDur(undefined), '0m');
    assert.strictEqual(s.svcDur(45 * 60000), '45m');
    assert.strictEqual(s.svcDur(60 * 60000), '1h');
    assert.strictEqual(s.svcDur(90 * 60000), '1h 30m');
    assert.strictEqual(s.svcDur(24 * 3600000), '1d');
    assert.strictEqual(s.svcDur(25 * 3600000), '1d 1h');
    assert.strictEqual(s.svcDur(-3600000), '1h');
  });

  await say('svcChip: the tone picks the colours, the text is escaped, no tone is the flat blue', () => {
    const s = S();
    const bad = s.svcChip('late', 'bad');
    has(bad, 'color:var(--disp);background:var(--danger-tint)');
    has(s.svcChip('a<b', 'ok'), 'color:var(--ok-2);background:var(--ok-tint)');
    has(s.svcChip('a<b', 'ok'), '>a&lt;b</span>');
    has(s.svcChip('x', 'warn'), 'var(--warn-2)');
    has(s.svcChip('x'), 'var(--blue-2)');
  });

  await say('svcClockBlock: no target says nothing is late; one view while the sides agree; both numbers side by side only when the contested one changes the outcome', () => {
    const s = S();
    has(s.svcClockBlock({ has_target: false }, {}), 'No priority set yet');
    const agreed = { respond_ms: 600000, respond_breached: false, resolve_ms: 7200000, resolve_breached: true, resolve_target_ms: 3600000 };
    const one = s.svcClockBlock({ has_target: true, as_agreed: agreed, contested_changes_outcome: false, disputed_pauses: 1 }, {});
    has(one, '>10m</div>');
    has(one, '>2h</div>');
    has(one, '>1h</div>');
    has(one, 'resolve breached');
    has(one, '1 pause rejected');
    lacks(one, 'response breached');
    lacks(one, 'The two sides do not agree');
    const both = s.svcClockBlock({ has_target: true, as_agreed: agreed, contested_changes_outcome: true, disputed_pause_ms: 5400000, contested: { resolve_ms: 1800000, resolve_breached: false } }, {});
    has(both, 'The two sides do not agree — 1h 30m of paused time is rejected');
    has(both, 'as agreed · every pause honoured');
    has(both, 'contested · rejected pauses removed');
    has(both, '>30m</div>');
    has(both, 'within target');
    has(both, 'breached');
  });

  await say('svcPauseRow: the other side\'s unanswered pause can be accepted or rejected, my own open one can only be ended, an answered one has no buttons', () => {
    const s = S();
    const theirs = s.svcPauseRow({ pause_id: 'p1', reason: 'late_part', paused_from: 'T1', paused_to: 'T2', accepted: null, mine: false, claimed_by_name: 'Acme', note: 'waiting' });
    has(theirs, 'late part');
    has(theirs, 'DT:T1 → DT:T2');
    has(theirs, 'claimed by Acme');
    has(theirs, 'not answered');
    has(theirs, "svcAnswer('p1',true)");
    has(theirs, "svcAnswer('p1',false)");
    has(theirs, '>waiting</div>');
    lacks(theirs, 'svcEndPause');
    const mine = s.svcPauseRow({ pause_id: 'p2', reason: 'x', paused_from: 'T1', paused_to: null, accepted: null, mine: true });
    has(mine, 'running');
    has(mine, 'still paused');
    has(mine, 'claimed by you');
    has(mine, "svcEndPause('p2')");
    lacks(mine, 'svcAnswer');
    const answered = s.svcPauseRow({ pause_id: 'p3', reason: 'x', paused_from: 'T1', paused_to: 'T2', accepted: false, mine: false });
    has(answered, 'rejected');
    lacks(answered, 'svcAnswer');
    has(answered, 'claimed by the other party');
  });

  await say('svcOpen: the reading panel first, then the untracked chit offers the pickers and the Start button, a tracked one the clock with its pauses and buttons, a refused read says why', async () => {
    const shown = [];
    let reply = { tracked: false, impacts: ['Low', 'High'], urgencies: ['Slow'] };
    let fail = null;
    const s = S({ modal: (html, flag, opts) => shown.push([html, opts && opts.pop]), api: async () => { if (fail) throw fail; return reply; } });
    await s.svcOpen('c1');
    has(shown[0][0], 'reading…');
    assert.strictEqual(shown[0][1], 'POP079');
    has(shown[1][0], 'Track as a service request');
    has(shown[1][0], '<option value="High">High</option>');
    has(shown[1][0], '<option value="Slow">Slow</option>');
    has(shown[1][0], 'Start the clock');
    assert.strictEqual(shown[1][1], 'POP207');
    reply = { tracked: true, clock: { has_target: false, priority: 'P2' }, record: { impact: 'High', urgency: 'Low' }, pauses: [{ pause_id: 'p1', reason: 'x', paused_from: 'T1', paused_to: null, mine: true }] };
    await s.svcOpen('c1');
    const clock = shown[3][0];
    has(clock, 'P2</span>');
    has(clock, 'High impact · Low urgency · running');
    has(clock, 'Pauses (1)');
    lacks(clock, 'Pause the clock');
    has(clock, 'Mark responded');
    has(clock, 'svcResolveAsk()');
    reply = { tracked: true, clock: { has_target: false, responded: true, resolved: true, paused_now: false }, record: {}, pauses: [] };
    await s.svcOpen('c1');
    const done = shown[5][0];
    has(done, 'None — the clock has run continuously.');
    has(done, '>resolved</div>');
    lacks(done, 'Mark responded');
    lacks(done, 'svcResolveAsk');
    lacks(done, 'svcPauseAsk');
    fail = new Error('no clock here');
    await s.svcOpen('c1');
    has(shown[shown.length - 1][0], 'no clock here');
    fail = { message: '' };
    await s.svcOpen('c1');
    has(shown[shown.length - 1][0], 'Could not read the service clock.');
  });

  await say('svcRespond: records the response for the open chit, says so, and reads the clock again', async () => {
    const calls = [], toasts = [];
    const s = S({ toast: (t) => toasts.push(t), api: async (key, opts) => { calls.push([key, opts.params.id]); return { tracked: false }; } });
    s.SVC.id = 'c5';
    await s.svcRespond();
    same(calls, [['svcRespond', 'c5'], ['svcGet', 'c5']]);
    same(toasts, ['Response recorded']);
    const failing = S({ toast: (t) => toasts.push(t), api: async () => { throw new Error('nope'); } });
    await failing.svcRespond();
    assert.strictEqual(toasts[1], 'record the response: nope');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
