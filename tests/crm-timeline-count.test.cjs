/**
 * tests/crm-timeline-count.test.cjs - FW-04 (Fable walk 18 Dec): the party card said "5 entries" over six real ones and showed no "See all",
 * because the count was the length of the five rows shown. The count is the timeline read's own total; a cut list says so and links on.
 * Both directions: the walk's 6-row case (5 shown + "6 entries" + "See all 6") and a 1-row control (no link). Run: node tests/crm-timeline-count.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const NL = String.fromCharCode(10);
const rec = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-crm-record.js'), 'utf8').replace(/\r\n/g, NL);
/* just the named functions, cut out of the page's own file - no second copy of the logic lives in this test */
const fn = (name) => {
  const i = rec.indexOf('function ' + name + '('); assert(i >= 0, name + ' not found');
  return rec.slice(i, rec.indexOf(NL + '}' + NL, i) + 2);
};
const start = rec.indexOf('var CRM_TL_HEAD'); assert(start >= 0, 'CRM_TL_HEAD not found');
const headVar = rec.slice(start, rec.indexOf(NL, start));
globalThis.tx = (s) => s; globalThis.txf = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]); globalThis.esc = (s) => String(s);
globalThis.crmPlural = (n, a, b) => n + ' ' + (n === 1 ? a : b); globalThis.crmKey = () => 'k1';
globalThis.crmSec = (id, title, fact, body) => fact + '|' + body;
globalThis.crmEntriesFrom = (r) => (r.entries || []).slice();
eval([headVar, fn('crmTlCount'), fn('crmRecordTimelineKeep'), fn('crmTlCountSaid'), fn('crmTlSeeAll'), fn('crmTimelineSec')].join(NL) + NL + 'globalThis.keep = crmRecordTimelineKeep; globalThis.sec = crmTimelineSec;');
const readOf = (n, more) => ({ entries: Array.from({ length: n }, (_, i) => ({ id: 'e' + i })), total: n, next_before: more ? '2026-01-01T00:00:00Z' : null });
const card = (read) => { const r = {}; keep(r, read, false); const out = []; sec(out, { party_id: 'p' }, r); return { r, html: out[0] }; };
/* the walk's case: six entries, five shown */
let c = card(readOf(6));
assert.strictEqual(c.r.timeline_head.length, 5, 'five rows shown');
assert(/^5 of 6 entries\|/.test(c.html), 'the count says how many of the real six are shown: ' + c.html);
assert(/crm-tl-all/.test(c.html) && /See all 6/.test(c.html), 'a cut list says "See all 6": ' + c.html);
/* control: one entry, nothing cut, no link */
c = card(readOf(1));
assert(/^1 entry\|/.test(c.html) && !/crm-tl-all/.test(c.html), 'one row: its count, no See all: ' + c.html);
/* exactly five: nothing is hidden, no link */
assert(!/crm-tl-all/.test(card(readOf(5)).html), 'five of five needs no See all');
/* GUARD (both ways): whenever the card shows fewer rows than the read holds, the head says "of N" and links on; when it shows all, neither */
for (let n = 1; n <= 30; n++) {
  const k = card(readOf(n)), cut = k.r.timeline_head.length < n;
  assert.strictEqual(/ of \d+ entries\|/.test(k.html), cut, n + ' rows: "of N" exactly when cut: ' + k.html);
  assert.strictEqual(/crm-tl-all/.test(k.html), cut, n + ' rows: See all exactly when cut');
}
/* the read itself was cut: an honest "N+" and a plain See all */
c = card(readOf(100, true));
assert(/^100\+ entries\|/.test(c.html) && /See all</.test(c.html), 'a cut read says 100+: ' + c.html);
console.log('crm-timeline-count: ok');
