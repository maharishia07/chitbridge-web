/* tests/page-load-risk-page-1228.test.cjs — the Risk page not read: the one failure card with a Try again; a refusal keeps its way home.
 * OWNS      the proof of rkPageHtml's failure half in app/cap-books-risk.js
 * CALLED BY ci.yml
 * FLOW      rkPageHtml's own lines with the page's state set
 * CARD      21-compliance/risk
 * ID        BKS031
 * OWNER     cb-compliance
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-risk.js'), 'utf8').replace(/\r\n/g, '\n');
const from = source.indexOf('function rkPageHtml()'), to = source.indexOf('\n}', from) + 2;
assert.ok(from > 0 && to > from, 'rkPageHtml is where it was');
const ctx = { RISK: {}, tx: (words) => words, esc: String, scrErr: (failure, title, retry) => 'ERR|' + title + '|' + retry + '|' + failure.message };
vm.createContext(ctx);
vm.runInContext(source.slice(from, to), ctx);
const shown = (risk) => { ctx.RISK = risk; return vm.runInContext('rkPageHtml()', ctx); };
assert.ok(shown({ state: 'Could not be read', refused: false, error: { message: 'No connection' } }).endsWith('ERR|Risk & Compliance|rkLoad()|No connection'));
assert.ok(shown({ state: 'Could not be read', refused: false, error: null }).endsWith('|rkLoad()|Could not be read'), 'an answer that is not whole');
const refused = shown({ state: 'Not for you', refused: true, error: { message: 'Not for you' } });
assert.ok(refused.includes('href="index.html"') && !refused.includes('ERR|'));
console.log('page-load-risk-page-1228: ok');
