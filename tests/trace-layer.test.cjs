'use strict';
/* tools/graph/trace.cjs layerOf: which §7 minimums a module is held to follows its layer.
 * The Tally connector folder is the till's own code (counter layer: walk, offline-sync-once, country-bill, vendored-byte-equal), but
 * tools/tally-connector/prove.js is a dev proof script — it needs a live api and CB_TOKEN, ships to no shop and is not the till — so it
 * takes the tool layer (a unit test). Run: node tests/trace-layer.test.cjs */
const assert = require('assert');
const { layerOf } = require('../tools/graph/trace.cjs');
let n = 0;
const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };

ok(layerOf('api', 'tools/tally-connector/prove.js') === 'tool', 'api tools/tally-connector/prove.js is a tool (dev proof script)');
ok(layerOf('api', 'tools/tally-connector/till.js') === 'counter', 'api tools/tally-connector/till.js stays counter');
ok(layerOf('api', 'tools/tally-connector/core.js') === 'lib' && layerOf('api', 'tools/tally-connector/adapters/zoho.js') === 'lib', 'the adapters and core.js carry money and tax on a customer PC: lib (a test per rule, the refusal path, fail closed)');
ok(layerOf('api', 'tools/tally-connector/fake-zoho.js') === 'tool' && layerOf('api', 'tools/tally-connector/fake-tally.js') === 'tool', 'a stand-in server ships to no shop: tool');
ok(layerOf('api', 'tools/tally-connector/adapters/prove.js') === 'lib' && layerOf('api', 'tools/tally-connector/counter-bill.js') === 'counter', 'a same-named file under adapters is an adapter; a file the rule does not name stays counter');

/* a test reaches what it STARTS: a stand-in server is spawned by path, never required */
const { spawnedNames } = require('../tools/graph/test-links.cjs');
const { lex } = require('../tools/graph/scan.cjs');
ok(spawnedNames(lex("spawn(process.execPath, [path.join(DIR, 'fake-zoho.js'), port])")).join() === 'fake-zoho.js', 'a file named inside spawn( is read');
ok(spawnedNames(lex("fork('./worker.cjs')")).join() === 'worker.cjs', 'and inside fork(');
ok(spawnedNames(lex("const other = 'fake-zoho.js'; spawn('git', ['status']); read('x.js')")).length === 0, 'a name outside the call, or in another call, is not');
ok(layerOf('api', 'tools/other-script.cjs') === 'tool', 'other api tools stay tool');
ok(layerOf('api', 'routes/chits.js') === 'route' && layerOf('api', 'lib/books.js') === 'lib', 'route and lib are unchanged');

/* the no-dom layer (4 Dec 2026, PG finish): a public/ script with no DOM access and no call into the ui library draws nothing, so it is not held to the ui minimums (walk, theme, contrast) — and one that does draw still is */
const { drawsNothing, minimumsOf } = require('../tools/graph/trace.cjs');
const WORDS = "function label(kind) { return ({ fixed: 'Fixed — one declared amount' }[kind]) || kind; } // the sentence names a document and an innerHTML; they are words, not calls\nwindow.CBWords = { label: label };";
const DOM = "function paint(id) { document.getElementById(id).innerHTML = '<b>x</b>'; }";
const LIBRARY = "function ask(text) { return CBConfirm.ask(text); } // never names the document, but the library paints for it";
const BUILDER = "function row(name) { return '<div class=\"row\">' + name + '</div>'; }"; /* never touches the DOM, but another module injects what it returns: ui output */
const TEMPLATE = 'function chip(text) { return `<span>${text}</span>`; }';
const HELPER = "function show(box) { return ui.field({ box: box }); }";
ok(layerOf('web', 'public/app/x-words.js', WORDS) === 'no-dom', 'a script with no DOM access and no ui-library call is the no-dom layer');
ok(layerOf('web', 'public/app/x-paint.js', DOM) === 'ui', 'a script that touches the DOM stays ui');
ok(layerOf('web', 'public/app/x-ask.js', LIBRARY) === 'ui', 'a script that never names the DOM but calls a shared ui helper that paints (CBConfirm) stays ui');
ok(layerOf('web', 'public/app/x-row.js', BUILDER) === 'ui', 'a module that builds markup in a string (<div class=...>) stays ui: its output is drawn, so contrast, theme and copy apply');
ok(layerOf('web', 'public/app/x-chip.js', TEMPLATE) === 'ui', 'markup in a template literal stays ui');
ok(layerOf('web', 'public/app/x-field.js', HELPER) === 'ui', 'ui.field(...) is a call into the library too: ui');
ok(layerOf('web', 'public/app/x-words.js') === 'ui', 'no text given: the path decides, as before (ui)');
ok(layerOf('web', 'public/page.html', WORDS) === 'ui', 'an html page is never the words layer');
ok(layerOf('api', 'lib/books.js', WORDS) === 'lib' && layerOf('web', 'public/cb-sw.js', WORDS) === 'tool', 'api and the service worker keep their layers');
ok(drawsNothing(WORDS) && !drawsNothing(DOM) && !drawsNothing(LIBRARY) && !drawsNothing(BUILDER), 'drawsNothing agrees');
ok(minimumsOf('no-dom', [], {}).missing.join() === 'unit-test', 'the no-dom layer asks for a unit test that reaches the module');
ok(minimumsOf('ui', [], {}).missing.length === 5, 'the ui layer still asks its five minimums');
console.log('\n  ' + n + ' checks, all green');
