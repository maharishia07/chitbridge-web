/* page-live-1223.test.cjs — T1: every circle page paints again when the shop's data changed (FW7-01, tabsync-1223)
 * OWNS      (1) the guard: accounts, finance and crm each load page-live.js and call CBLive.attach in their own page script; core.js apiOnce calls CBLive.wrote after a saved write; one `pulse` endpoint row
 *           (2) the behaviour of public/app/page-live.js in a vm with a fake channel: a write in tab A repaints tab B once; a busy tab shows the notice and is not repainted; a hidden tab waits; a moved watermark repaints
 * CALLED BY the web CI run (node tests/page-live-1223.test.cjs)
 * RULE      no browser, no network; every expected value is worked by hand
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };

/* ── (1) the guard ── */
const PAGES = [['accounts.html', 'app/accounts-page-start.js'], ['finance.html', 'app/finance-page.js'], ['crm.html', 'app/crm-page.js']];

/* ── (2) the behaviour ── */
const bus = [];
class FakeChannel { constructor() { bus.push(this); } postMessage(d) { bus.filter((c) => c !== this).forEach((c) => c.onmessage && c.onmessage({ data: d })); } }
function tab(extra) {
  const timers = []; const listeners = {};
  const box = {
    console, BroadcastChannel: FakeChannel, Date,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: () => {}, setInterval: () => 0,
    CBOnePerson: { stored: () => ({ ent: 'E1' }) },
    SESSION: { token: 't' }, tx: (s) => s,
    document: { hidden: false, activeElement: null, querySelector: () => null, getElementById: () => null, scrollingElement: { scrollTop: 0 }, addEventListener: (n, f) => { listeners[n] = f; },
      createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }), body: { appendChild: () => { box.noticed++; } } },
    painted: 0, noticed: 0,
  };
  box.window = box; Object.assign(box, extra || {});
  vm.createContext(box);
  vm.runInContext(read('app/page-live.js'), box, { filename: 'page-live.js' });
  box.timers = timers; box.listeners = listeners;
  box.attach = () => box.CBLive.attach({ repaint: () => { box.painted++; } });
  return box;
}
const flush = (b) => { const due = b.timers.splice(0); due.forEach((t) => t.fn()); };

(async () => {
  for (const [html, script] of PAGES) {
    await say(html + ' loads page-live.js before core.js and ' + script + ' calls CBLive.attach', () => {
      const h = read(html);
      assert.ok(h.indexOf('/app/page-live.js') > 0 && h.indexOf('/app/page-live.js') < h.indexOf('/app/core.js'), 'page-live.js script tag');
      assert.ok(/CBLive\.attach\(\{\s*repaint:/.test(read(script)), 'CBLive.attach in ' + script);
    });
  }
  /* 25 Dec: crm.html took only `me` from CB_SHOP_EP, so api('pulse') was refused on the page and CRM never heard of a change on another device (circle C16, C18, C19) */
  for (const [html] of PAGES) {
    await say(html + ' registers the pulse endpoint CBLive asks', () => {
      const given = (/Object\.assign\(EP, ([^;]*)\);/.exec(read(html)) || [])[1] || '';
      assert.ok(/CB_SHOP_EP(,|$)/.test(given) || /pulse: CB_SHOP_EP\.pulse/.test(given), 'EP on this page: ' + given);
    });
  }
  await say('crm: an open party record repaints through its own loader (crmRecordOpen) in the page repaint', () => {
    const page = read('app/crm-page.js');
    assert.ok(/function crmLivePaint[\s\S]*crmRecordOpen\(CRM\.route\)/.test(page) && /CBLive\.attach\(\{ repaint: crmLivePaint/.test(page));
  });
  await say('core.js api() tells CBLive after a saved write, and exactly one pulse row exists', () => {
    assert.ok(/CBLive\.wrote\(key, reply\)/.test(read('app/core.js')));
    assert.ok(/pulse: \{ m: 'GET', p: '\/api\/chits\/pulse'/.test(read('app/accounts-shell.js')), 'the pulse row is on the shared books endpoints');
  });
  await say('a saved write in tab A repaints tab B once (a burst is one repaint) and never tab A', () => {
    bus.length = 0; const a = tab(), b = tab(); a.attach(); b.attach(); a.timers.length = 0; b.timers.length = 0;
    a.CBLive.wrote('billSave'); a.CBLive.wrote('billPay'); flush(b); flush(a);
    assert.strictEqual(JSON.stringify([a.painted, b.painted]), '[0,1]');
  });
  await say('writes that are not shop data (events ticket) tell nobody', () => {
    bus.length = 0; const a = tab(), b = tab(); a.attach(); b.attach(); a.timers.length = 0; b.timers.length = 0;
    a.CBLive.wrote('eventsTicket'); flush(b);
    assert.strictEqual(b.painted, 0);
  });
  await say('another shop in the same browser is ignored', () => {
    bus.length = 0; const a = tab(), b = tab({ CBOnePerson: { stored: () => ({ ent: 'E2' }) } }); a.attach(); b.attach(); b.timers.length = 0;
    a.CBLive.wrote('billSave'); flush(b);
    assert.strictEqual(b.painted, 0);
  });
  await say('a tab being edited is NOT repainted: the notice shows instead', () => {
    bus.length = 0; const a = tab(), b = tab({ CBUnsaved: { isDirty: () => true } }); a.attach(); b.attach(); b.timers.length = 0;
    a.CBLive.wrote('billSave'); flush(b);
    assert.strictEqual(JSON.stringify([b.painted, b.noticed]), '[0,1]');
  });
  await say('a hidden tab waits and paints when it is back in view', () => {
    bus.length = 0; const c = tab(), d = tab(); c.attach(); d.attach(); d.document.hidden = true; d.timers.length = 0;
    c.CBLive.wrote('billSave'); flush(d);
    assert.strictEqual(d.painted, 0);
    d.document.hidden = false; d.listeners.visibilitychange(); flush(d);
    assert.strictEqual(d.painted, 1);
  });
  await say('a moved pulse watermark repaints; unmoved and null do not; a hidden tab asks nothing', async () => {
    let w = '1.1.1.5'; let asks = 0;
    const b = tab({ api: async () => { asks++; return { w }; } }); b.attach();
    await b.CBLive.check(true); flush(b); assert.strictEqual(b.painted, 0); /* first reading: the baseline */
    await b.CBLive.check(true); flush(b); assert.strictEqual(b.painted, 0); /* unmoved */
    w = null; await b.CBLive.check(true); flush(b); assert.strictEqual(b.painted, 0); /* cannot tell */
    w = '2.2.2.6'; await b.CBLive.check(true); flush(b); assert.strictEqual(b.painted, 1);
    b.document.hidden = true; const before = asks; await b.CBLive.check(true); assert.strictEqual(asks, before);
  });
  console.log(failed ? failed + ' FAILED' : 'all ok');
  process.exit(failed ? 1 : 0);
})();
