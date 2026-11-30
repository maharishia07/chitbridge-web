/**
 * e2e/guard-crm-no-money-arithmetic.cjs — the WEB twin of api tests/crm-no-money-arithmetic.test.cjs (REQ-CRM-PARTY-MONEY rule 9, DESIGN-CRM-PARTY-MONEY section 5): the CRM screens do NO money arithmetic.
 * The books' reader makes every party money figure (api lib/books-dues partyDues, figuresOf, totalsOf); a screen paints it. Same rules R1 to R6 as the api guard, over public/app/cap-crm*.js:
 *   an operator next to a money word (a _minor name or the books' words) · a local assigned from a money read and then used with an operator (the group head, C4) · Math.abs / Math.sign on a money key ·
 *   .reduce over a money key · by-name money sites. FAILS (exit 1) on a NEW breach (no KNOWN entry: file + snippet) or a STALE KNOWN entry; the allow-list is EMPTY (coordinator only).
 *   A self-test inside it: every hostile line must fire, every clean line must not (PATTERN WEAKENED otherwise). It sits beside e2e/guard-browser-sum.cjs (the ratchet over every app file, which it does not replace).
 * Run: node e2e/guard-crm-no-money-arithmetic.cjs   (reads source only)
 */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ALLOW = []; /* { file, snippet, why } — empty; coordinator only */
const KNOWN = []; /* today's breaches with their gap id: none left in the web (C4 group head = the server's heads; C5 unbilled = the server's rec.unbilled) */
const REVIEWED = [ /* lines that carry a money word but make no party money figure; each reviewed by hand (cb-crm, 30 Nov); coordinator confirms */
  { file: 'public/app/cap-crm-assign.js', snippet: 'Number(reply.total) + (reply.walk_ins', why: 'a COUNT of rows (the headline), not money' },
  { file: 'public/app/cap-crm-groups-send.js', snippet: "(reply.refused_by || []).reduce(function (total, group)", why: 'a count of people not asked, not money' },
  { file: 'public/app/cap-crm-groups-send.js', snippet: 'return total + (Number(group.n) || 0);', why: 'a count of people, not money' },
  { file: 'public/app/cap-crm-privacy-register.js', snippet: 'Math.ceil(PRV.total / PRV.limit)', why: 'a page count' },
  { file: 'public/app/cap-crm-record.js', snippet: "crmKV('Points'", why: 'reward POINTS and a sentence joined with + (a string), not money' },
  { file: 'public/app/cap-crm-record.js', snippet: "crmKV('Credit limit'", why: 'a sentence built with + (a string) around the credit limit the server sent; nothing is added' },
  { file: 'public/app/cap-crm.js', snippet: 'return Math.abs(p.balance_minor || 0);', why: 'a SORT KEY (the Dues column orders by size); it makes no figure that is shown' }
];
const MONEY = String.raw`(?:\w*_minor\b|\w*balance\w*|\w*outstanding\w*|by_party|\w*debit\w*|\w*credit(?!_days)\w*|\bdr\b|\bcr\b|\bowed\w*|\w*_owed\b|\bowes\w*|\w*_owes\w*|\w*total\w*|\w*amount\w*)`;
const TOKEN = String.raw`[\w.\])\[(]*` + MONEY + String.raw`[\w.\])\[]*`;
const OP = String.raw`(?:\+=|-=|\*=|\/=|\+|\*|\/|-(?![>\-=]))`;
const R1 = [
  new RegExp(TOKEN + String.raw`\s*` + OP + String.raw`\s*[\w(.\[\-]`), /* money OP x */
  new RegExp(String.raw`[\w)\]]\s*` + OP + String.raw`\s*` + TOKEN), /* y OP money */
  new RegExp(String.raw`(?:^|[=(,:?&|]\s*)-\s*` + TOKEN) /* unary minus on money */
];
const R3 = new RegExp(String.raw`Math\.(?:abs|sign)\s*\([^)]*` + MONEY);
const R4 = /\b(?:SUM|AVG)\s*\(/i;
const R5 = new RegExp(String.raw`\.reduce\s*\(`);
const R6 = [/\boutstanding\.by_party\b/, /\(\s*cb\s*\|\|\s*0\s*\)\s*\+\s*\(/];

/** comments out (keeping line numbers); `blank` also empties the contents of '..' and ".." strings so a sentence is never read as arithmetic (SQL in template literals stays for R4) */
const noComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).split('\n').map((l) => l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')).join('\n');
const blank = (line) => line.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''");
const codeOnly = (line) => blank(line).replace(/`[^`]*`/g, (t) => (R4.test(t) ? t : '``')); /* a template with SQL keeps its text */

/** every rule over an array of lines → [{ line (1-based), rule, text }] */
function detect(lines) {
  const out = [], locals = new Map();
  lines.forEach((raw, i) => {
    const text = codeOnly(raw), mark = (rule) => out.push({ line: i + 1, rule, text: raw.trim().slice(0, 120) });
    const code = text.replace(/`[^`]*`/g, '``');
    if (R1.some((re) => re.test(code))) mark('R1');
    else if (R3.test(code)) mark('R3');
    else if (R4.test(text)) mark('R4');
    else if (R5.test(code) && lines.slice(i, i + 3).some((l) => new RegExp(MONEY).test(blank(l)))) mark('R5');
    else if (R6.some((re) => re.test(code))) mark('R6');
    else {
      const used = [...locals.keys()].find((name) => new RegExp(String.raw`\b` + name + String.raw`\s*` + OP + String.raw`|` + OP + String.raw`\s*` + name + String.raw`\b`).test(code));
      if (used && i - locals.get(used) < 60) mark('R2');
    }
    const assigned = code.match(/\b(?:var|let|const)\s+(\w+)\s*=[^;]*/);
    if (assigned && new RegExp(MONEY).test(assigned[0])) locals.set(assigned[1], i);
  });
  return out;
}

const HOSTILE = [['amount_minor: debit - credit'], ['get += b', 'var b = Number(item.balance_minor);'].reverse(), ['(x.balance_minor)+ y'], ['Math.abs(x.balance_minor) - 5'], ['-row.balance_minor'], ['a.cr - a.dr'], ['Number(x.total) + Number(y.total)'], ['out.by_party[pid] * -1'], ['un.minor += Number(e.amount_minor || 0);'], ['give -= b;', 'var b = Number(item.balance_minor || 0);'].reverse()];
const CLEAN = ['count + 1', 'var next = page * limit;', 'var credit_days = row.credit_days + 1;', "return tx('Net') + ' ' + label;", 'return a.localeCompare(b);'];
const weak = [];
HOSTILE.forEach((lines) => { if (!detect(lines).length) weak.push(lines.join(' / ')); });
CLEAN.forEach((line) => { if (detect([line]).length) weak.push('clean line fired: ' + line); });
if (weak.length) { weak.forEach((w) => console.log('  PATTERN WEAKENED  ' + w)); console.log('  FAIL  the guard self-test'); process.exit(1); }
const files = fs.readdirSync(path.join(ROOT, 'public', 'app')).filter((f) => /^cap-crm.*\.js$/.test(f)).map((f) => 'public/app/' + f);
const found = [];
files.forEach((file) => detect(noComments(fs.readFileSync(path.join(ROOT, file), 'utf8')).split(String.fromCharCode(10))).forEach((b) => found.push(Object.assign({ file }, b))));
const matches = (list, b) => list.find((k) => k.file === b.file && b.text.includes(k.snippet));
const live = found.filter((b) => !matches(ALLOW, b) && !matches(REVIEWED, b));
const known = (b) => matches(KNOWN, b);
console.log('  CRM web money-arithmetic breaches found: ' + live.length + ' in ' + files.length + ' files (self-test: ' + HOSTILE.length + ' hostile, ' + CLEAN.length + ' clean lines)');
live.forEach((b) => console.log('   ' + (known(b) ? known(b).gap : 'NEW') + '  ' + b.file + ':' + b.line + '  ' + b.rule + '  ' + b.text));
const fresh = live.filter((b) => !known(b)), stale = KNOWN.filter((k) => !live.some((b) => b.file === k.file && b.text.includes(k.snippet)));
if (fresh.length) console.log('  FAIL ' + fresh.length + ' NEW breach(es) not in the known list');
if (stale.length) console.log('  FAIL STALE known entries: ' + stale.map((k) => k.gap + ' ' + k.snippet).join(' | '));
console.log('  ' + (fresh.length + stale.length ? 'FAIL' : 'ok') + '  CRM screens do no money arithmetic (allow-list ' + ALLOW.length + ', known ' + KNOWN.length + ', reviewed ' + REVIEWED.length + ')');
process.exitCode = fresh.length + stale.length ? 1 : 0;
