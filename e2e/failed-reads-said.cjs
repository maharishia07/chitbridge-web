'use strict';
/**
 * e2e/failed-reads-said.cjs: A FAILED READ IS SAID, NEVER SHOWN AS "NONE" (26 Dec 2026). One case per place: REP-91 (Home/MIS disputes and sent chits),
 * SET-100 (units of the catalogue; the default person), OPS-144 (required certificates). Each takes the page's own functions out of its source and runs
 * them with a read that fails: no browser, no server. NOT RUN YET.
 * OWNER     cb-qa
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const at = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8').replace(/\r\n/g, '\n');
const ADMIN = at('app/cap-admin.js'), SETUP = at('app/cap-catsetup.js'), APP = at('app.html');

/** the source of one top-level function: from its declaration to the first closing brace at the line start */
function fn(source, name) {
  const from = source.search(new RegExp('^(async )?function ' + name + '\\(', 'm'));
  assert.ok(from >= 0, name + ' not found');
  return source.slice(from, source.indexOf('\n}', from) + 2);
}

/** a page of stubs: the card records what it was given; `sent` collects every write */
function page(extra) {
  const nodes = {}, sent = [];
  const stubs = {
    UI: {}, sent, nodes,
    tx: (words) => words,
    esc: (words) => String(words),
    helpQ: () => '',
    cbQuiet: () => {},
    toast: () => {},
    scrErr: (error, subject, retry) => '<card about="' + subject + '" retry="' + retry + '">' + error.message + '</card>',
    catsetCard: (title, body) => body,
    catsetPaintDetail: () => {},
    document: { getElementById: (id) => nodes[id] || null },
  };
  return vm.createContext(Object.assign(stubs, extra));
}
const load = (context, ...sources) => { vm.runInContext(sources.join('\n'), context); return context; };
const run = (context, text) => vm.runInContext(text, context);
const broken = () => Promise.reject(new Error('the server answered 500'));

const CASES = {
  'OPS-144 required certificates': async () => {
    const list = { innerHTML: '' };
    const p = load(page({ apiEveryPage: broken }), 'var _SUPREQ = null, _SUPFAILED = null;', fn(APP, 'supReqLoad'), fn(APP, 'supReqHTML'));
    p.nodes.sup_req = list;
    await run(p, 'supReqLoad()');
    assert.ok(list.innerHTML.includes('retry="supReqLoad(true)"'), 'the failure card with Try again');
    assert.ok(!/None yet/.test(list.innerHTML), 'never "None yet"');
    assert.strictEqual(run(p, '_SUPREQ'), null, 'nothing is kept, so the next opening reads again');
  },
  'SET-100 units: a failed read holds no box, no rule and no language to save from': async () => {
    const p = load(page({ apiRead: () => Promise.resolve({ state: 'failed', data: null, error: new Error('500') }), CBCatalogue: { UNIT_KINDS: [] }, api: () => { throw new Error('nothing may be sent'); } }),
      'var _UNITSEL = null, _UNITFAILED = null, _UNITRULES = null, _LANGSEL = ["en", "ta"];', fn(SETUP, 'catsetUnitsLoad'), fn(SETUP, 'catsetUnitsHTML'));
    await run(p, 'catsetUnitsLoad()');
    const html = run(p, 'catsetUnitsHTML()');
    assert.ok(html.startsWith('<card about="your units"'), 'the card is the failure and nothing else');
    assert.strictEqual(run(p, '_UNITSEL'), null, 'not an empty list');
    assert.strictEqual(run(p, '_UNITRULES'), null, 'the rules are not an empty set');
    assert.strictEqual(run(p, '_LANGSEL.join()'), 'en,ta', 'the languages are not replaced by English alone');
  },
  'SET-100 default person: no choice and no Save': async () => {
    const p = load(page({ _CARD: '' }), fn(ADMIN, 'autoAssignCard'), fn(ADMIN, 'saveAutoAssign'),
      'var val = () => ""; var api = () => { throw new Error("nothing may be sent"); };');
    const html = run(p, 'autoAssignCard({ auto_assign_mode: "least_loaded" }, null)');
    assert.ok(/aa-people-unread/.test(html) && /Could not be read/.test(html) && /Try again/.test(html), 'said, with Try again');
    assert.ok(!/id="st_ada"/.test(html), 'no list to pick from');
    assert.ok(/onclick="saveAutoAssign\(\)" disabled/.test(html), 'Save is closed');
    assert.strictEqual(await run(p, 'saveAutoAssign()'), false, 'and sends nothing');
  },
  'REP-91 sent chits: no board of half the figures': async () => {
    const board = { innerHTML: '' };
    const p = load(page({
      api: (key) => (key === 'sent' ? broken() : Promise.resolve([])), apiEveryPage: () => Promise.resolve([]),
      misPeriod: () => 'all', misWindow: () => null,
    }), fn(ADMIN, '_loadMIS'));
    p.nodes.misbody = board;
    await run(p, '_loadMIS()');
    assert.ok(board.innerHTML.includes('retry="loadMIS(true)"'), 'the failure card with Try again');
    assert.ok(!p.UI._mis, 'no figures are kept');
  },
  'REP-91 disputes: not read is not "none"': async () => {
    const p = load(page({}), fn(ADMIN, 'misHeadline') + '\n' + ADMIN.match(/^const misTrustTile = .*$/m)[0]); /* the tile's words stand in their own line */
    const tile = run(p, 'misHeadline("trust", { suppliers: 2, open_disputes: null })');
    assert.strictEqual(tile.s, 'disputes could not be read');
    assert.strictEqual(tile.tone, 'warn');
    assert.ok(!/return \{\};\n\s*\}\),\n\s*apiEveryPage\('actors'/.test(ADMIN), 'the failed read is not an empty answer');
    assert.strictEqual((ADMIN.match(/m\.open_disputes === null \? '<span data-testid="mis-disputes-unread">/g) || []).length, 2, 'both boards say it where "No open disputes" stands');
  },
};

(async () => {
  let failed = 0;
  for (const [name, body] of Object.entries(CASES)) {
    try { await body(); console.log('PASS · ' + name); } catch (error) { failed += 1; console.log('FAIL · ' + name + ' · ' + error.message); }
  }
  console.log(Object.keys(CASES).length - failed + ' of ' + Object.keys(CASES).length + ' places say a failed read');
  process.exit(failed ? 1 : 0);
})();
