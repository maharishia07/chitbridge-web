/* tests/msc-013-crm-late-count.test.cjs: MSC-013 (money standard, class A). The CRM "follow-ups overdue" alert is the server's late count of the WHOLE set (GET /followups late);
 * the page never counts late rows itself. When the server sends none the alert is left as it was.
 * HAND CASE: the server says 5 follow-ups are late in all, the page holds 2 rows (page 1 of 3): the alert is 5. A reply with no `late`: the alert stays at what it was (4), not the 2 counted from the rows.
 * CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-crm.js'), 'utf8');
function part(name) { const m = new RegExp('^(?:async )?function ' + name + '\\(', 'm').exec(src); assert.ok(m, 'found ' + name); const rest = src.slice(m.index); return rest.slice(0, rest.search(/\n}\n/) + 3); }
let pass = 0, fail = 0;
const queue = [];
const t = (name, fn) => queue.push([name, fn]);
async function join(reply, before) {
  const ctx = { console, tx: (s) => s, toast() {}, cbRefusalSaid: (e, w) => w, crmOwner: () => true, crmFuFrom: (x) => x, CRM: { alerts: { followups_overdue: before } }, crmFuRead: async () => reply };
  vm.createContext(ctx);
  vm.runInContext(part('crmFuJoin'), ctx);
  await vm.runInContext('crmFuJoin', ctx)([{ party_id: 'a' }, { party_id: 'b' }], {});
  return ctx.CRM.alerts.followups_overdue;
}
const rows = [{ party_id: 'a', due_at: '2026-12-01', late: true }, { party_id: 'b', due_at: '2026-12-02', late: true }];
t('the server counts 5 late in all (the page holds 2 rows): the alert is 5', async () => assert.strictEqual(await join({ followups: rows, late: 5 }, 0), 5));
t('the server counts 0 late: the alert is 0, not a count of the rows', async () => assert.strictEqual(await join({ followups: rows, late: 0 }, 4), 0));
t('no late in the reply: the alert stays at what it was (4), never the 2 counted from the rows', async () => assert.strictEqual(await join({ followups: rows }, 4), 4));
t('the join holds no filter of late rows into a count', () => assert.ok(!/followups_overdue:\s*[\s\S]{0,80}\.filter\(/.test(part('crmFuJoin'))));
(async () => {
  for (const [name, fn] of queue) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.message).split('\n')[0]); } }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
