/* tests/connector-trace-lists-follow-pages.test.cjs: the connector lists and the trace batches (api answers ONE default page, PG finish batch 1, 4 Dec 2026) are read to the end by every screen.
 * HAND CASES: connectorList, connectorConns, connectorReceipts and traceBatches are each read through apiEveryPage over their rows key (connectors, connections, receipts, batches); no screen reads them with a bare api(key).
 * Reads the screen sources (the page loop itself is held by api-every-page). */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'public', 'app');
const files = fs.readdirSync(dir).filter((name) => name.endsWith('.js'));
const source = files.map((name) => fs.readFileSync(path.join(dir, name), 'utf8')).join('\n');
const READS = [['connectorList', 'connectors'], ['connectorConns', 'connections'], ['connectorReceipts', 'receipts'], ['traceBatches', 'batches']];
let fail = 0;
for (const [key, rows] of READS) {
  try {
    assert.ok(new RegExp("apiEveryPage\\(\\s*'" + key + "'\\s*,\\s*'" + rows + "'").test(source), key + ' is read through apiEveryPage over ' + rows);
    assert.ok(!new RegExp("\\bapi\\(\\s*'" + key + "'").test(source.replace(/\/\*[\s\S]*?\*\//g, '')), key + ' has no bare api() read');
    console.log('  ok  ' + key);
  } catch (e) { fail++; console.log('  FAIL ' + key + '\n      ' + e.message); }
}
console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
