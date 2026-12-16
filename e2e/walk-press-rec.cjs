/**
 * e2e/walk-press-rec.cjs — THE PRESS RECORDER ON A KNOWN PAGE (MAP-new-1, both directions).
 * @type: system
 * OWNS      the pass test of e2e/lib/press-rec.cjs: one stamped button pressed, one popup opened, one button left alone = exactly those two events, both inside a PASSED step;
 *           the same press inside a FAILED step carries ok=false; a press right before a page change stays on its own step; no visible words and no typed value reach the file;
 *           the walk behaves the same with the recorder off (PRESS_REC=0: same step results).
 * CALLED BY the walks workflow (the shard runner takes every e2e walk file by name)  ·  by hand, on a box or CI only
 * OWNER     cb-qa
 * CARD      qa/readability-guard
 */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const W = require('./lib/walk.cjs');
const PAGE1 = '<!doctype html><title>t</title><button data-cbsid="ZZZ001-B01" id="a">Pay Acme 1,200</button><button data-cbsid="ZZZ001-B02" id="b">Left alone</button><button id="w">Close it</button>'
  + '<input id="f" name="memo"><a id="go" href="/p2" data-cbsid="ZZZ001-B03">Next</a>'
  + '<script>document.getElementById("a").onclick=function(){var d=document.createElement("div");d.setAttribute("role","dialog");d.setAttribute("data-pop","POP999");d.setAttribute("aria-label","Pay now");document.body.appendChild(d)}</script>';
const PAGE2 = '<!doctype html><title>t2</title><button data-cbsid="ZZZ002-B01" id="c">Second page</button><button id="m">Open modal</button>'
  + '<script>document.getElementById("m").onclick=function(){var d=document.createElement("div");d.setAttribute("role","dialog");d.setAttribute("data-pop","host");d.innerHTML="<h3>Return</h3>";document.body.appendChild(d);setTimeout(function(){var t=document.createElement("span");t.setAttribute("data-testid","popup-code");t.textContent="POP998·";d.appendChild(t)},30)}</script>';
const SEEN = (rec, f) => rec.events.filter(f);
async function main() {
  const w = await W.start('walk-press-rec');
  const base = 'http://rec.test';
  await w.ctx.route(base + '/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: r.request().url().endsWith('/p2') ? PAGE2 : PAGE1 }));
  await w.page.goto(base + '/p1');
  await w.step('P1', 'press one stamped button, it opens a popup, one button is left alone', async () => { await w.page.click('#a'); await w.page.fill('#f', 'secret memo text'); w.checked('closed', 'POP999'); w.checked('saved-read-back', 'ZZZ001-B01'); w.checked('nonsense', 'ZZZ001-B02'); return { ok: true, saw: 'popup open' }; });
  await w.step('P2', 'a step that FAILS after a press', async () => { await w.page.click('#w'); w.checked('refusal-code', 'ZZZ001-B02'); return { ok: false, saw: 'forced fail' }; });
  await w.step('P3', 'a press right before a page change', async () => { await w.page.click('#go'); await w.page.waitForURL('**/p2'); return { ok: true, saw: 'moved' }; });
  await w.step('P4', 'a press on the second page', async () => { await w.page.click('#c'); return { ok: true, saw: 'pressed' }; });
  await w.step('P5', 'a modal() dialog (data-pop host) is credited by the code its popup-code tag shows', async () => { await w.page.click('#m'); await w.page.waitForSelector('[data-testid="popup-code"]'); return { ok: true, saw: 'modal open' }; });
  const bad = await w.finish(); const results = w.results.map((r) => r.id + ':' + r.ok + ':' + r.saw).join('|');
  await w.close();
  const f = path.join(__dirname, 'shots', 'press-walk-press-rec.json');
  if (process.env.PRESS_REC === '0') { console.log('RESULTS ' + results); process.exit(0); }
  const raw = fs.readFileSync(f, 'utf8'), rec = JSON.parse(raw), fails = [];
  const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ' · ' + m); if (!c) fails.push(m); };
  const credit = (e) => e.ok === true && (e.k === 'press' || e.k === 'popup');
  ok(SEEN(rec, (e) => e.step === 'P1' && e.k === 'press' && e.sid === 'ZZZ001-B01').length === 1 && SEEN(rec, (e) => e.step === 'P1' && e.k === 'popup' && e.pop === 'POP999').length === 1, 'P1: one press by stamp, one popup by its code');
  ok(SEEN(rec, (e) => e.sid === 'ZZZ001-B02').length === 0, 'the button left alone is not recorded');
  ok(SEEN(rec, (e) => e.step === 'P1' && credit(e)).length === 2, 'the passed step credits exactly 2 (a press and a popup)');
  ok(SEEN(rec, (e) => e.step === 'P2' && e.k === 'press').length === 1 && SEEN(rec, (e) => e.step === 'P2' && credit(e)).length === 0, 'the failed step credits 0');
  ok(SEEN(rec, (e) => e.k === 'press' && e.sid === 'ZZZ001-B03').length === 1 && SEEN(rec, (e) => e.sid === 'ZZZ001-B03').every((e) => e.step === 'P3'), 'the press just before the page change stays on its own step');
  ok(SEEN(rec, (e) => e.sid === 'ZZZ002-B01').length === 1 && SEEN(rec, (e) => e.sid === 'ZZZ002-B01').every((e) => e.step === 'P4'), 'the press on the next page is on the next step');
  ok(SEEN(rec, (e) => e.k === 'fill').length === 1 && !/secret memo|Acme|Pay now|Close it|1,200/.test(raw), 'a fill is noted; no typed value and no visible words are in the file');
  const PR = require('./lib/press-rec.cjs'); let threw = false; try { PR.hook(null, 'x'); PR.hook({}, 'y'); PR.checked(null, 'closed', 'x'); PR.checked({}, 'closed', 'x'); } catch (_) { threw = true; }
  ok(SEEN(rec, (e) => e.k === 'popup' && e.step === 'P5' && e.pop === 'POP998').length === 1, 'P5: a modal() popup (data-pop host) is recorded by the code of its popup-code tag, once');
  const chk = (e) => e.k === 'check';
  ok(SEEN(rec, (e) => chk(e) && e.step === 'P1' && e.ok === true).map((e) => e.how + ':' + e.ref).join('|') === 'closed:POP999|saved-read-back:ZZZ001-B01', 'P1: two checks recorded with their how and code; an unknown how is dropped');
  ok(SEEN(rec, (e) => chk(e) && e.step === 'P2').length === 1 && SEEN(rec, (e) => chk(e) && e.step === 'P2').every((e) => e.ok === false), 'a check inside a FAILED step carries ok=false (counts 0)');
  ok(!/Acme|secret memo/.test(JSON.stringify(SEEN(rec, chk))), 'a check holds a how and a code, no words');
  ok(!threw, 'a recorder that cannot start prints one line and never throws into the walk');
  const same = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { PRESS_REC: '0' }), encoding: 'utf8', windowsHide: true });
  const theirs = ((/RESULTS (.*)/.exec(same.stdout || '') || [])[1] || '').trim();
  ok(same.status === 0 && theirs === results, 'recorder off: the same step results');
  process.exit(fails.length || bad !== 1 ? 1 : 0);
}
main().catch((e) => { console.log('walk-press-rec stopped: ' + (e && e.stack || e)); process.exit(1); });
