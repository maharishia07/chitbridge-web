'use strict';
/**
 * money-input-guard.cjs â€” NO AMOUNT IS TYPED OUTSIDE THE ONE MONEY INPUT (M36 Â· R16 Â· T16 Â· invariant I17).
 *
 * â­ The unit is the money field (public/app/ui-money.js, CMP055-I05; cap-books.js keeps bkMoneyInput as a wrapper): the symbol, the decimals (CBMoney.decimals) and minor units out.
 *   A field a person types an amount into that is not that unit â€” a bare <input inputmode="decimal">, a type="number", an id or test id that says amount, or a HAND-DRAWN
 *   data-money input outside ui-money.js â€” fails the build here, in every file CB Accounts and CB CRM load. The unit's own field carries data-money="1" and lives in ui-money.js only.
 * â­ A minus sign in front of a shown balance is the other half (Dr/Cr and "you owe" words are the rule â€” bkDrCr, bkOwes): `bkMoney(-x)` and `'-' + bkMoney(` fail too.
 * â­ The guard proves itself: it plants a bare <input> and a minus in a copy and must fail on both, every run.
 *
 * Run: node e2e/money-input-guard.cjs        exit 1 on a bare amount
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const FILES = ['app/cap-books.js', 'app/cap-entry.js', 'app/cap-entry-lines.js', 'app/cap-period.js', 'app/cap-bank.js', 'app/cap-crm.js', 'app/cap-crm-record.js', 'app/cap-folders.js', 'app/accounts-shell.js', 'accounts.html', 'crm.html', 'app/crm-page.js'];

/** every finding in one source text: [{ line, why, text }] */
function scan(src, own) {
  const out = [];
  src.split(/\r?\n/).forEach((ln, i) => {
    const code = ln.replace(/^\s*(\/\/|\*|\/\*).*$/, '');                        /* a comment line is not a field */
    const re = /<input\b[^>]*>?/g; let m;
    while ((m = re.exec(code))) {
      const tag = m[0];
      if (/\bdata-money=/.test(tag)) {                                          /* the unit's own field: only ui-money.js draws one */
        if (!own) out.push({ line: i + 1, why: 'a hand-drawn money field â€” use bkMoneyInput or ui.field({ kind: "money" })', text: tag.slice(0, 110) });
        continue;
      }
      if (/type=["']?(file|checkbox|radio|date|search|password|email|tel|hidden)/.test(tag)) continue;
      const amountish = /inputmode=["']decimal["']|type=["']number["']|(?:id|data-testid)=["'][^"']*(?:amt|amount)(?![a-z])/i.test(tag);
      if (amountish) out.push({ line: i + 1, why: 'a bare amount field â€” use bkMoneyInput', text: tag.slice(0, 110) });
    }
    if (/bkMoney\(\s*-/.test(code) || /['"][-âˆ’]['"]\s*\+\s*bkMoney\(/.test(code)) out.push({ line: i + 1, why: 'a minus sign on a balance â€” use bkDrCr or bkOwes', text: code.trim().slice(0, 110) });
  });
  return out;
}

let fail = 0;
const ok = (c, m) => { console.log((c ? '  ok  ' : '  XX  ') + m); if (!c) fail++; };

for (const f of FILES) {
  const p = path.join(PUB, f); if (!fs.existsSync(p)) { ok(false, f + ' is missing'); continue; }
  const r = scan(fs.readFileSync(p, 'utf8'));
  ok(r.length === 0, f + ': every amount field is the money unit' + (r.length ? '\n' + r.map((x) => '        line ' + x.line + ' Â· ' + x.why + ' Â· ' + x.text).join('\n') : ''));
}
const real = fs.readFileSync(path.join(PUB, 'app/ui-money.js'), 'utf8'), books = fs.readFileSync(path.join(PUB, 'app/cap-books.js'), 'utf8');
ok(scan(real, true).length === 0, 'app/ui-money.js: its own data-money field is the unit, not a finding');
ok(real.includes('data-money="1"') && real.includes('function inputHtml(') && books.includes('function bkMoneyInput(') && books.includes('CBUiMoney.input('), 'the unit exists: ui-money.js builds a data-money field, bkMoneyInput is its wrapper');
ok(real.includes('CBLocale.symbol') && real.includes('CBMoney.decimals'), 'the unit takes its symbol from CBLocale and its decimals from CBMoney');
ok(real.includes('fieldLibrary().marks()') && real.includes('fieldLibrary().parse(') && !/function (marksOf|parse)\(/.test(real), 'the unit reads its marks and the number from the field library (one source), no copy');

/* the guard proves itself: a planted bare input and a planted minus must both be found */
const planted = '<div>' + '\n' + "  + '<input class=\"inp\" id=\"x_amt\" inputmode=\"decimal\">'" + '\n' + "  + bkMoney(-5)" + '\n' + "  + '<input type=\"number\" data-testid=\"cost\">'";
const pr = scan(planted);
ok(pr.filter((x) => /bare amount/.test(x.why)).length === 2 && pr.filter((x) => /minus/.test(x.why)).length === 1, 'PLANTED: a bare <input inputmode="decimal">, a type="number" and a minus on a balance are all caught (' + pr.length + ' findings)');
ok(scan("+ bkMoneyInput({ id: 'a' })").length === 0 && scan('<input class="mi-in" data-money="1" inputmode="decimal">').length === 1 && scan('<input class="mi-in" data-money="1" inputmode="decimal">', true).length === 0, 'PLANTED: a hand-drawn data-money input outside ui-money.js is caught; inside it, and a call to the unit, are not findings');

/* â­ W-20 (walk 2 Dec, CUR-1): a BARE AMOUNT on a circle screen reads as no money. ONE enforcer: bkbFig has no bare mode (it is bkMoney, the one formatter);
   this guard fails if a bare path comes back (a symbol-stripping regex, a 'named' flag) or any circle screen formats an amount by hand (toFixed/toLocaleString/Intl on a
   minor-unit division) outside the one formatter. CSV exports say `csv-ok` on the line (plain decimals are the file format). */
const CIRCLE = /^(cap-(bank|books|finance|crm|attention)|bank-|books-|accounts-|crm-|finance-)/;
const figSrc = fs.readFileSync(path.join(PUB, 'app/cap-bank.js'), 'utf8').split('function bkbFig(')[1].split('\n}\n')[0];
ok(/bkMoney\(/.test(figSrc) && !/named|\.exec\(|\.replace\(/.test(figSrc), 'bkbFig is bkMoney alone: no bare mode, no symbol stripping');
const HAND = /(Math\.pow\(10|\/\s*pow\b)[^\n]*\.toFixed\(|\.toFixed\([^)]*\)[^\n]*(Math\.pow\(10|pow)|toLocaleString\([^)]|Intl\.NumberFormat/;
function handFormatted(src) {
  return src.split(/\r?\n/).filter((ln) => !/^\s*(\/\/|\*|\/\*)/.test(ln) && !/csv-ok/.test(ln) && HAND.test(ln)).length;
}
const HAND_OK = { 'app/cap-books.js': 6, 'app/cap-books-cheques.js': 1 }; /* today's: CSV exports, bkMoney's own fallback, moneyText (carries its code); only falls */
for (const n of fs.readdirSync(path.join(PUB, 'app')).filter((n) => CIRCLE.test(n) && /\.js$/.test(n))) {
  const c = handFormatted(fs.readFileSync(path.join(PUB, 'app', n), 'utf8')), allowed = HAND_OK['app/' + n] || 0;
  ok(c <= allowed, 'app/' + n + ': hand-formatted amounts ' + c + ' (allowed ' + allowed + ') - use bkMoney / fmtMoney, the one formatter');
}
ok(handFormatted('x = (m / Math.pow(10, 2)).toFixed(2)') === 1 && handFormatted('x = (m / pow).toFixed(2) // csv-ok') === 0, 'PLANTED: a hand-formatted amount is counted, a csv-ok one is not');

/* walk 30 Dec, row 27: an amount asked in a box with no currency and no example. The tag scan above cannot see a box whose attributes are joined from strings, so on the circle screens a decimal
   keypad or a number type written anywhere outside a comment is a finding: a sum goes through bkMoneyInput, and a count or a day asks for inputmode="numeric" */
const BARE = /inputmode=\\?["']decimal\\?["']|type=\\?["']number\\?["']/;
const bareBoxes = (src) => src.split(/\r?\n/).filter((ln) => !/^\s*(\/\/|\*|\/\*)/.test(ln) && !/data-money/.test(ln) && BARE.test(ln)).length;
for (const n of fs.readdirSync(path.join(PUB, 'app')).filter((n) => CIRCLE.test(n) && /\.js$/.test(n))) {
  const c = bareBoxes(fs.readFileSync(path.join(PUB, 'app', n), 'utf8'));
  if (c) ok(false, 'app/' + n + ': ' + c + ' box(es) take a figure without the money input (bkMoneyInput)');
}
ok(bareBoxes("field('interest', words, ' inputmode=\"decimal\"')") === 1 && bareBoxes("'<input type=\"number\">'") === 1 && bareBoxes("' inputmode=\"numeric\"'") === 0, 'PLANTED: a decimal keypad joined on as a string is caught, a numeric one (a day) is not');

console.log(fail ? '\nmoney-input-guard: FAIL' : '\nmoney-input-guard: PASS');
process.exit(fail ? 1 : 0);
