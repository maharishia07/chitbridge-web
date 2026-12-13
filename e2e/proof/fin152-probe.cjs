process.argv.push('--remote-ok', '34-100-222-202.sslip.io', '--base', 'https://34-100-222-202.sslip.io', '--api', 'https://34-100-222-202.sslip.io', '--server', 'sit-au', '--as', 'cbt-au-retail');
/* FIN-152 on SIT: a bank sign-off whose period runs past the statement's last day is REFUSED (409 BANK_SIGNOFF_PAST_STATEMENT); a refusal writes nothing. */
const L = require('./lib.cjs'); const RS = require('../lib/real-stack.cjs');
(async () => {
  const shop = await L.ownShop(); const sess = JSON.parse(shop.session); const token = sess.token || sess.access_token || (sess.session && sess.session.token);
  const call = async (m, p, body) => { const r = await fetch(L.API + p, { method: m, headers: { 'content-type': 'application/json', 'x-device-id': RS.DEVICE, authorization: 'Bearer ' + token, 'x-forwarded-for': '10.79.9.9' }, body: body ? JSON.stringify(body) : undefined }); let b = null; try { b = await r.json(); } catch (_) { /* no body */ } return { status: r.status, b }; };
  const accts = await call('GET', '/api/books/accounts');
  const bank = ((accts.b && accts.b.accounts) || []).find((a) => a.role === 'bank' && !a.is_group);
  console.log('bank account:', bank && bank.code, bank && bank.name, 'accounts status', accts.status, 'token?', !!token);
  const body = { account: bank && bank.code, period_from: '2026-10-01', period_to: '2026-11-28', statement_end: '2026-10-25', opening_minor: 0, closing_bank_minor: 0, closing_books_minor: 0, difference_minor: 0, exceptions_minor: 0, unmatched_lines: 0, currency: 'AUD', file_hash: 'a'.repeat(64) };
  const r = await call('POST', '/api/books/bank/statements', body);
  console.log('POST past the statement ->', r.status, JSON.stringify(r.b).slice(0, 300));
})().catch((e) => console.log('FATAL', e.message));
