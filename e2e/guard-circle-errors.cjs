'use strict';
/* OWNS: the auditor-circle ERROR CAPTURE measure (Athi 6 Dec: "100 percent error capture for the auditor circle"): lists every api()/apiRead()/fetch() call in the circle
   files and says whether its failure reaches the ONE renderer (scrErr card, toast, failWords/cbRefusalSaid line: data-cb-error-code), so N captured / M total = %.
   A call LEAKS when its failure is swallowed (empty catch, a catch that only logs or sets an empty value) or nothing handles it at all.
   CALLED BY: CI (node e2e/guard-circle-errors.cjs --leaks; exit 1 when the leaks rise above e2e/circle-errors.baseline.json); --table prints the per-file table for a PR body.
   FLOW: read the circle files, find each call, read its failure handler (.catch / 2nd then argument / catch block / apiRead state 'failed'), look for a painter in it. */
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'public', 'app');
/* the circle: bank (home, statements, answer sheet), books (ledgers, day book, trial balance, P&L, balance sheet), period (BAS/GST, month and year end), finance (who owes us, returns), practice (client list), CRM party pages */
const CIRCLE = /^(cap-bank[a-z-]*|bank-[a-z-]+|cap-books[a-z-]*|books-[a-z-]+|cap-period[a-z-]*|period-pick|cap-finance[a-z-]*|cap-crm-record[a-z-]*|cap-crm|day-book-kind|party-id)\.js$/;
/* a painter is anything that puts the failure's own words on the page (the one renderer's cbStampRefusal then stamps data-cb-error-code on them): scrErr, toast, and each screen's *Err / *Refus* / *Said / *Fail* / *Why / *Words helper; a quiet logger is NOT one */
const PAINTER = /scrErr|failWords|cbRefusalSaid|toast\s*\(|toastRefusal|friendlyErr|errWords|errLine|data-cb-error-code|\b(?!bkQuiet|cbQuiet)\w*(Err|Bad|Refus\w*|Said|Fail\w*|Why|Words)\w*\s*\(|\.message\b/;
const CALL = /(^|[^.\w$])(api|apiRead)\(\s*['"`\w]|[^.\w$]fetch\(/;

/** the text of the block that opens on line k, to its closing brace (at most 40 lines) */
function blockAt(lines, k) {
  let depth = 0, started = false;
  const out = [];
  for (let j = k; j < Math.min(lines.length, k + 40); j++) {
    const text = j === k ? lines[j].slice(Math.max(0, lines[j].search(/catch\s*(\(\s*\w*\s*\))?\s*\{/))) : lines[j]; /* the first line counts from its catch, not from the } before it */
    out.push(text);
    for (const ch of text) { if (ch === '{') { depth++; started = true; } else if (ch === '}') depth--; }
    if (started && depth <= 0) break;
  }
  return out.join('\n');
}

/** how the failure of the call on line i is handled: 'captured' or 'leak:<why>' */
function classify(lines, i) {
  const win = lines.slice(i, i + 18).join('\n');
  const before = lines.slice(Math.max(0, i - 12), i + 1).join('\n');
  if (/apiRead\(/.test(lines[i])) {
    const w = lines.slice(i, i + 30).join('\n');
    return /failed/.test(w) && PAINTER.test(w) ? 'captured' : 'leak:apiRead-failed-not-painted';
  }
  if (/\btry\s*\{/.test(before) && /await/.test(lines[i])) {
    for (let k = i; k < Math.min(lines.length, i + 40); k++) {
      if (/catch\s*(\(\s*\w*\s*\))?\s*\{/.test(lines[k])) return PAINTER.test(blockAt(lines, k)) ? 'captured' : 'leak:catch-not-painted';
    }
    return 'leak:no-catch';
  }
  const at = lines.slice(i, i + 18).findIndex((l) => /\.catch\s*\(/.test(l));
  if (at >= 0) return PAINTER.test(lines.slice(i + at, i + at + 8).join('\n')) ? 'captured' : 'leak:catch-not-painted';
  if (/CBAction\.run\(/.test(lines.slice(Math.max(0, i - 8), i + 1).join('\n'))) return 'captured'; /* a write inside the ONE action runner: its failure is painted by CBAction (failed words + the api's code) */
  const second =/\}\s*,\s*(function\s*)?\(?\s*\w*\s*\)?\s*(=>)?\s*\{/.exec(win);
  if (second) return PAINTER.test(win.slice(second.index, second.index + 700)) ? 'captured' : 'leak:onrejected-not-painted';
  return 'leak:nothing-handles-it';
}

/** every api call of every circle file with its verdict */
function measure() {
  const rows = [];
  for (const f of fs.readdirSync(dir).filter((n) => CIRCLE.test(n)).sort()) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    lines.forEach((raw, i) => {
      const code = raw.replace(/\s\/\/ .*$/, '');
      if (/^\s*(\/\/|\/?\*)/.test(raw) || /function\s+(api|apiRead)\(/.test(code) || !CALL.test(code)) return;
      rows.push({ file: f, line: i + 1, how: classify(lines, i), text: raw.trim().slice(0, 100) });
    });
  }
  return rows;
}

if (require.main === module) {
  const rows = measure(), leaks = rows.filter((r) => r.how !== 'captured');
  if (process.argv.includes('--table')) {
    const by = {};
    rows.forEach((r) => { const o = by[r.file] || (by[r.file] = { t: 0, l: 0 }); o.t++; if (r.how !== 'captured') o.l++; });
    Object.keys(by).forEach((f) => console.log('| ' + f + ' | ' + (by[f].t - by[f].l) + '/' + by[f].t + ' |'));
  }
  if (process.argv.includes('--all')) rows.filter((r) => r.how === 'captured').forEach((r) => console.log('CAPTURED ' + r.file + ':' + r.line + '  ' + r.text));
  if (process.argv.includes('--leaks')) leaks.forEach((r) => console.log(r.file + ':' + r.line + '  ' + r.how + '  ' + r.text));
  console.log('circle calls: ' + rows.length + ' · captured ' + (rows.length - leaks.length) + ' · leaking ' + leaks.length + ' · ' + (100 * (rows.length - leaks.length) / rows.length).toFixed(1) + '%');
  if (process.argv.includes('--count')) process.exit(0);
  /* per file: a file may never leak more than its baseline (a file not listed is held at 0); the waiting files sit in the baseline with their count until their open PR lands */
  const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'circle-errors.baseline.json'), 'utf8')).files;
  const now = {};
  leaks.forEach((r) => { now[r.file] = (now[r.file] || 0) + 1; });
  const over = Object.keys(now).filter((f) => now[f] > (base[f] || 0));
  over.forEach((f) => console.log('FAIL: ' + f + ' leaks ' + now[f] + ', baseline ' + (base[f] || 0)));
  if (over.length) process.exit(1);
  console.log('ok (' + leaks.length + ' leaks, all inside the per-file baseline)');
}
module.exports = { measure };
