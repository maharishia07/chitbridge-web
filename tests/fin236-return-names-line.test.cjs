/* tests/fin236-return-names-line.test.cjs — FIN-236 (31 Dec 2026): a returned cheque posted from the Bank page names the bank line it came back on, so the books can hold it. */
'use strict';
const assert = require('assert');
const POST = require('../public/app/cap-bank-post.js');
const LINE = 'bank:aaaaaaaaaaaaaaaaaaaaaaaa-2';
(async () => {
  let sent = null;
  const adapter = POST.adapter({ api: async (name, ask) => { sent = { name, ask }; return { ok: true, entry_no: 'MJ/1' }; }, modeOf: () => 'bank' });
  const post = typeof adapter === 'function' ? adapter : adapter.post;
  const got = await post({ ref: LINE, line: { date: '2026-10-26', narration: 'RETURNED CHQ' }, event: { type: 'cheque_dishonoured', party: { id: 'p' }, reverses: 'e1', date: '2026-10-26' } });
  assert.strictEqual(sent && sent.name, 'booksReverse', JSON.stringify(got));
  assert.strictEqual(sent.ask.body.bank_ref, LINE);
  console.log('fin236-return-names-line: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
