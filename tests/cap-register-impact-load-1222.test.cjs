/* cap-register-impact-load-1222.test.cjs — T1: the Register's impact walk (cap-register-impact.js) LOADED and CALLED (22 Dec 2026, cov-05-1222)
 * OWNS      public/app/cap-register-impact.js: the walk's start and read (rgWalkPick, rgWalkLoad, rgWalkDir, rgWalkFrom), the label of the first box, the drawn graph
 *           (rgGraph, every coordinate worked by hand from its constants), the dangling dependencies and the whole panel (rgImpact), run in a vm under its REAL
 *           absolute file name (the run recorder credits a vm-loaded script only under an absolute path); the register's own helpers around it are stubbed.
 * CALLED BY the web CI run (node tests/cap-register-impact-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: expected values are literals worked by hand, never a copy of what the script printed. Not done here (inline in a .html): nothing.
 * CARD      03-operations-and-procurement/register
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 700));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'should not hold «' + part + '»');
const tick = () => new Promise((r) => setTimeout(r, 0));

/** the register's own globals around the file: the state, the scoped list, the paint, the band and the rail are stubs */
function page(state, extra) {
  const log = { api: [], paint: 0 };
  const box = Object.assign({
    console, esc, tx: (s) => s, txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n), txf: (s, o) => s.replace('{d}', o.d),
    RG: Object.assign({ report: { full: true }, sel: null, walkFrom: null, walk: null, walkBack: false }, state || {}),
    rgScoped: () => [], rgSubjectName: (id) => 'name of ' + id, rgWhy: (e, what) => 'WHY:' + what + ':' + e.message,
    rgPaint: () => { log.paint++; }, rgBand: (title, n) => '[band ' + title + ' ' + n + ']', rgRegisterRail: () => '<RAIL>',
    api: async (key, o) => { log.api.push([key, o]); return { hops: [{ depth: 0 }], depth_reached: 1 }; },
  }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, 'cap-register-impact.js');
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log };
}

(async () => {
  await say('rgWalkLoad: nothing to walk from is no read; the walk is read from the chosen box in the chosen direction; a failure keeps its reason; the screen repaints', async () => {
    const none = page();
    await none.box.rgWalkLoad();
    assert.strictEqual(none.log.api.length, 0);
    assert.strictEqual(none.log.paint, 0);
    const p = page({ walkFrom: 'L1' });
    await p.box.rgWalkLoad();
    same(p.log.api[0], ['regWalk', { params: { from: 'L1' }, query: { backwards: '0' } }]);
    same(p.box.RG.walk, { hops: [{ depth: 0 }], depth_reached: 1 });
    assert.strictEqual(p.log.paint, 1);
    p.box.RG.walkBack = true;
    await p.box.rgWalkLoad();
    assert.strictEqual(p.log.api[1][1].query.backwards, '1');
    p.box.api = async () => { throw new Error('offline'); };
    await p.box.rgWalkLoad();
    same(p.box.RG.walk, { hops: [], err: 'WHY:failed:offline' });
    assert.strictEqual(p.log.paint, 3);
  });

  await say('rgWalkDir and rgWalkFrom: the direction flips and re-reads; choosing a box walks from it', async () => {
    const p = page({ walkFrom: 'L1' });
    p.box.rgWalkDir();
    assert.strictEqual(p.box.RG.walkBack, true);
    await tick();
    assert.strictEqual(p.log.api[0][1].query.backwards, '1');
    p.box.rgWalkDir();
    assert.strictEqual(p.box.RG.walkBack, false);
    p.box.rgWalkFrom('L9');
    assert.strictEqual(p.box.RG.walkFrom, 'L9');
    await tick();
    assert.strictEqual(p.log.api[p.log.api.length - 1][1].params.from, 'L9');
  });

  await say('rgWalkPick: the first entry that points somewhere starts the walk (its line, else its subject); a walk already chosen is kept; none to walk starts nothing', async () => {
    const list = [{ line_id: 'x' }, { subject_id: 'S2', edge: true }, { line_id: 'L3', edge: true }];
    const p = page({}, { rgScoped: () => list });
    p.box.rgWalkPick();
    assert.strictEqual(p.box.RG.walkFrom, 'S2');
    await tick();
    assert.strictEqual(p.log.api[0][1].params.from, 'S2');
    p.box.rgScoped = () => [{ line_id: 'L3', subject_id: 'S3', edge: true }];
    p.box.RG.walkFrom = null;
    p.box.rgWalkPick();
    assert.strictEqual(p.box.RG.walkFrom, 'L3');
    p.box.rgWalkPick();
    assert.strictEqual(p.log.api.length, 2, 'already chosen: no second read');
    const empty = page({}, { rgScoped: () => [{ line_id: 'L1' }] });
    empty.box.rgWalkPick();
    assert.strictEqual(empty.box.RG.walkFrom, null);
    assert.strictEqual(empty.log.api.length, 0);
  });

  await say('rgWalkLabel: "this" without a chosen subject, the subject\'s name, cut at 26 characters with an ellipsis', () => {
    const { box } = page();
    assert.strictEqual(box.rgWalkLabel(), 'this');
    box.rgSubjectName = () => 'a'.repeat(26);
    box.RG.sel = 's1';
    assert.strictEqual(box.rgWalkLabel(), 'a'.repeat(26));
    box.rgSubjectName = () => 'a'.repeat(27);
    assert.strictEqual(box.rgWalkLabel(), 'a'.repeat(26) + '…');
    box.rgSubjectName = () => '';
    assert.strictEqual(box.rgWalkLabel(), 'this');
  });

  await say('rgGraph: the root box, then each hop an arrow with its relation, a box with its label and owner/date; the box moves in by 14 a level to three; a severe hop is red', () => {
    const { box } = page();
    const hops = [
      { depth: 0, rel_type: 'waits_on', to_label: 'Pour slab', owner: 'Asha', needed_by: '2026-03-04T00:00:00Z', severity: 2 },
      { depth: 5, rel_type: 'blocks', body: 'x'.repeat(40), severity: 4 },
    ];
    const svg = box.rgGraph(hops);
    has(svg, '<svg viewBox="0 0 300 212" role="img" style="width:300px;max-width:100%;height:auto;color:var(--on-card)" aria-label="Impact walk">');
    has(svg, '<rect x="10" y="10" width="280" height="44" rx="8" fill="none" stroke="currentColor" stroke-width="2"/>');
    has(svg, '<text x="20" y="37" font-size="12" font-weight="700" fill="currentColor">this</text>');
    has(svg, '<line x1="24" y1="54" x2="24" y2="84" stroke="currentColor" stroke-width="1.5" opacity=".55" marker-end="url(#rgarrow)"/>');
    has(svg, '<text x="34" y="74" font-size="10" fill="currentColor" opacity=".7">waits on</text>');
    has(svg, '<rect x="10" y="84" width="280" height="44" rx="8" fill="none" stroke="currentColor" stroke-width="1.5"/>');
    has(svg, '<text x="20" y="103" font-size="11" fill="currentColor">Pour slab</text>');
    has(svg, '<text x="20" y="118" font-size="10" fill="currentColor" opacity=".65">Asha · 2026-03-04</text>');
    has(svg, '<line x1="66" y1="128" x2="66" y2="158"');
    has(svg, '<text x="76" y="148" font-size="10" fill="currentColor" opacity=".7">blocks</text>');
    has(svg, '<rect x="52" y="158" width="238" height="44" rx="8" fill="none" stroke="var(--disp)" stroke-width="1.5"/>');
    has(svg, '<text x="62" y="177" font-size="11" fill="currentColor">' + 'x'.repeat(30) + '…</text>');
    assert.strictEqual(svg.split('opacity=".65"').length - 1, 1, 'a hop with no owner and no date has no small line');
    has(svg, '<defs><marker id="rgarrow"');
    assert.ok(svg.endsWith('</svg>'));
    const one = box.rgGraph([{ depth: 1, rel_type: 'a_b_c', to_label: 'T', needed_by: '2026-01-02' }]);
    has(one, 'viewBox="0 0 300 138"');
    has(one, '>a b c</text>');
    has(one, '<rect x="24" y="84" width="266"');
    has(one, 'opacity=".65"> · 2026-01-02</text>');
    has(box.rgGraph([]), 'viewBox="0 0 300 64"');
  });

  await say('rgDangling: no sentences, no band; otherwise the count, why they cannot be walked, and each as a row', () => {
    const { box } = page();
    assert.strictEqual(box.rgDangling([]), '');
    const html = box.rgDangling([{ body: 'Wait for A & B' }, { body: 'Second' }]);
    assert.strictEqual(html, '[band Dependencies that name no target 2]<div style="font-size:var(--fs-1);color:var(--grey);padding:2px 0">These cannot be walked — they are sentences, not edges.</div><div class="raidrow"><div style="font-size:var(--fs-2)">🔗 Wait for A &amp; B</div></div><div class="raidrow"><div style="font-size:var(--fs-2)">🔗 Second</div></div>');
  });

  await say('rgImpact: needs the full register; with nothing pointing anywhere says so and lists the dangling ones; with edges offers the walk, the starts and the graph', () => {
    const off = page({ report: { full: false } });
    assert.strictEqual(off.box.rgImpact(), '<div class="rg-body"><div class="msgempty">The impact walk needs the full register (b185).</div></div>');
    const none = page({}, { rgScoped: () => [{ kind: 'dependency', body: 'Wait for A' }, { kind: 'risk', body: 'R', edge: false }] });
    const html = none.box.rgImpact();
    has(html, '<div class="rg-body"><RAIL><div class="msgempty">Nothing points anywhere yet, so there is no graph to walk.<br><span style="font-size:var(--fs-1)">A dependency becomes an edge when it names what it waits on.</span></div>[band Dependencies that name no target 1]');
    has(html, '🔗 Wait for A');
    lacks(html, 'walk-back');
    const list = [{ line_id: 'L1', particulars: 'Pour slab', edge: true }, { line_id: 'L1', edge: true }, { subject_id: 'S2', subject: 'Roof', edge: true }, { subject_id: 'S3', edge: true }, { kind: 'dependency', body: 'Loose' }];
    const walk = { hops: [{ depth: 0, rel_type: 'waits_on', to_label: 'T' }, { depth: 1, rel_type: 'blocks', to_label: 'U' }], depth_reached: 3, truncated: true };
    const p = page({ walk, walkFrom: 'S2' }, { rgScoped: () => list });
    const full = p.box.rgImpact();
    has(full, '<button data-cbsid="SCR007-B12" class="" data-testid="walk-back" onclick="rgWalkDir()">What this waits on</button>');
    has(full, '<button data-cbsid="SCR007-B13" class="on" onclick="rgWalkDir()">What waits on this</button>');
    has(full, '<button data-cbsid="SCR007-B14" class="" onclick="rgWalkFrom(&quot;L1&quot;)">Pour slab</button>');
    has(full, '<button data-cbsid="SCR007-B14" class="on" onclick="rgWalkFrom(&quot;S2&quot;)">Roof</button>');
    has(full, 'onclick="rgWalkFrom(&quot;S3&quot;)">this register</button>');
    assert.strictEqual(full.split('SCR007-B14').length - 1, 3, 'a box that is the start of two entries is offered once');
    has(full, '<div style="overflow-x:auto" data-testid="walk-graph"><svg viewBox="0 0 300 212"');
    has(full, '2 hops · 3 deep Stopped at the depth limit — there is more.</div>');
    has(full, '[band Dependencies that name no target 1]');
    p.box.RG.walkBack = true;
    p.box.RG.walk = { hops: [] };
    const back = p.box.rgImpact();
    has(back, '<button data-cbsid="SCR007-B12" class="on" data-testid="walk-back"');
    has(back, '<button data-cbsid="SCR007-B13" class="" onclick');
    has(back, '<div class="msgempty">Nothing on this path.</div>');
    lacks(back, 'walk-graph');
    const single = page({ walk: { hops: [{ depth: 0, rel_type: 'x', to_label: 'T' }] } }, { rgScoped: () => [{ line_id: 'L1', edge: true }] });
    const sOut = single.box.rgImpact();
    lacks(sOut, 'SCR007-B14');
    has(sOut, '1 hop · 0 deep</div>');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
