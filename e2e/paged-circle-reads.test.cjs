'use strict';
// @type: unit
/**
 * paged-circle-reads.test.cjs — the auditor-circle lists that used to ask ONE page now reach every row (lanePagedCircle1214, 14 Dec 2026).
 * WHY       paid-sales picker of a bank refund asked limit 50 and stopped; the adviser's Who owes whom asked no page and showed the first 100 parties; the "Who looked" log and the focus popup were cut without a word.
 * HAND CASES a customer with 230 paid sales (pages of 100: 100 + 100 + 30) → the picker holds 230 distinct refs, 3 asks, and asks `page` 1,2,3; 50 sales → 1 ask; 0 → none;
 *           books-grant-view.js reads Who owes whom through CBPageMore.readAllChecked and network.html loads page-more.js before it; the log asks a named limit and says when a full page came back; the focus popup says "newest N of M".
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * Run: node e2e/paged-circle-reads.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const ctx = { console, setTimeout }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(app('page-more.js'), ctx, { filename: 'page-more.js' });
vm.runInContext(app('cap-bank-post.js'), ctx, { filename: 'cap-bank-post.js' });
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };

/** a stand-in books api: n paid sales, answered page + total + limit like GET /books/party/:id/bills */
function serverOf(n) {
  const asked = [];
  const api = async (key, o) => {
    asked.push(o.query.page);
    const limit = Number(o.query.limit), page = Number(o.query.page || 1), from = (page - 1) * limit;
    const bills = [];
    for (let i = from; i < Math.min(n, from + limit); i++) bills.push({ ref: 'S' + i, bill_no: 'INV-' + i, amount_minor: 100 + i });
    return { bills, total: n, page, limit };
  };
  return { api, asked };
}
(async () => {
  for (const [n, asks] of [[230, 3], [50, 1], [100, 1], [101, 2], [0, 1]]) {
    const s = serverOf(n), sales = await ctx.CBBankPost.adapter({ api: s.api }).paidSales('P1');
    t(n + ' paid sales: every one reachable, once', sales.length === n && new Set(sales.map((x) => x.ref)).size === n, sales.length);
    t(n + ' paid sales: ' + asks + ' ask(s)', s.asked.length === asks, s.asked);
  }
  const view = app('books-grant-view.js'), html = fs.readFileSync(path.join(__dirname, '..', 'public', 'network.html'), 'utf8');
  t('adviser Who owes whom is read to the end and checked against total', /report\.k !== 'dues'[\s\S]{0,200}readAllChecked\([\s\S]{0,300}'parties'/.test(view));
  t('network.html loads page-more.js before books-grant-view.js', html.indexOf('/app/page-more.js') > 0 && html.indexOf('/app/page-more.js') < html.indexOf('/app/books-grant-view.js'));
  const member = app('books-grant-member.js');
  t('"Who looked" asks a named limit and says when a full page came back', /LOOKS_ASKED = 100/.test(member) && /looksCut = [^;]*>= LOOKS_ASKED/.test(member) && /bg-looks-cut/.test(member));
  t('the focus popup says the newest N of M from the reply total', /focus-ledger-cut/.test(app('cap-books-focus.js')) && /Number\(reply\.total\)/.test(app('cap-books-focus.js')));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
