'use strict';
/* OWNS: the auditor-circle ERROR CAPTURE measure (the owner 6 Dec: "100 percent error capture for the auditor circle"): lists every api()/apiRead()/fetch() call in the circle
   files and says whether its failure reaches the ONE renderer (scrErr card, toast, failWords/cbRefusalSaid line: data-cb-error-code), so N captured / M total = %.
   A call LEAKS when its failure is swallowed (empty catch, a catch that only logs or sets an empty value) or nothing handles it at all.
   CALLED BY: CI (node e2e/guard-circle-errors.cjs --leaks; exit 1 when the leaks rise above e2e/circle-errors.baseline.json); --table prints the per-file table for a PR body.
   FLOW: read the circle files, find each call, read its failure handler (.catch / 2nd then argument / catch block / apiRead state 'failed'), look for a painter in it. */
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'public', 'app');
/* the circle: bank (home, statements, answer sheet), entries (the entry sheet), books (ledgers, day book, trial balance, P&L, balance sheet), period (BAS/GST, month and year end), finance (who owes us, returns), practice (client list), CRM party pages */
const CIRCLE = /^(cap-bank[a-z-]*|bank-[a-z-]+|cap-books[a-z-]*|cap-entry[a-z-]*|books-[a-z-]+|cap-period[a-z-]*|period-pick|cap-finance[a-z-]*|cap-crm-record[a-z-]*|cap-crm|day-book-kind|party-id)\.js$/;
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

/** the line without comments and quoted strings, so a brace inside words is not a block */
const bare = (raw) => raw.replace(/\/\*.*?\*\//g, '').replace(/\s\/\/ .*$/, '').replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`/g, '""');
/** the call on line i, when it sits inside a try block of its own function: the index of that try's catch line (-1 = a try with no catch); null when it is not inside a try */
function catchOf(lines, i) {
  if (/\btry\s*\{[^{}]*\}\s*catch\b/.test(bare(lines[i]))) return i; /* try { await x(); } catch (e) { … } on one line */
  let depth = 0, crossed = 0, found = false;
  for (let k = i - 1; k >= Math.max(0, i - 250) && !found; k--) {
    const text = bare(lines[k]);
    for (let c = text.length - 1; c >= 0; c--) {
      if (text[c] === '}') depth++;
      else if (text[c] === '{') {
        if (depth > 0) { depth--; continue; }
        const head = text.slice(0, c);
        if (/\btry\s*$/.test(head)) { found = true; break; }
        if (/\bfunction\b[^{}]*$|=>\s*$/.test(head)) return null; /* the function's own body ends the search: a try outside it is not this call's */
        crossed++;
      }
    }
  }
  if (!found) return null;
  depth = 0;
  for (let k = i; k < Math.min(lines.length, i + 400); k++) {
    const text = bare(lines[k]);
    for (let c = 0; c < text.length; c++) {
      if (text[c] === '{') depth++;
      else if (text[c] === '}') depth--;
      else if (depth === -(crossed + 1) && /^catch\b/.test(text.slice(c))) return k;
    }
    if (depth < -(crossed + 1)) return -1;
  }
  return -1;
}

/** how the failure of the call on line i is handled: 'captured' or 'leak:<why>' */
function classify(lines, i) {
  let stop = lines.findIndex((l, k) => k > i && k < i + 18 && (CALL.test(l.replace(/\s\/\/ .*$/, '')) || /^(async\s+)?function\s/.test(l))); /* a top-level function below is another body: its .catch is not this call's */
  if (stop < 0) stop = i + 18; /* a handler belongs to this call, not to the next call below it */
  const win = lines.slice(i, stop).join('\n');
  if (/apiRead\(/.test(lines[i])) {
    const w = lines.slice(i, i + 30).join('\n');
    return /failed/.test(w) && PAINTER.test(w) ? 'captured' : 'leak:apiRead-failed-not-painted';
  }
  if (/[^.\w$]fetch\(/.test(lines[i]) && /cbRefusal(Read|Error)\(/.test(win)) return 'captured'; /* a raw fetch whose refusal is built into the coded error (cbRefusalRead: the one shared way, held by guard-raw-fetch.cjs) */
  let from = i; while (from > 0 && i - from < 45 && !/^(async\s+)?function\s/.test(lines[from])) from--; /* back to the top-level function that holds this call */
  if (/CBAction\.run\(/.test(lines.slice(from, i + 1).join('\n'))) return 'captured'; /* a write inside the ONE action runner: its failure is painted by CBAction (failed words + the api's code) */
  const awaited = /await/.test(lines[i]) || /await\s+Promise\.all/.test(lines.slice(Math.max(0, i - 3), i).join('\n'));
  const caught = awaited && !/\.catch\s*\(/.test(lines[i]) ? catchOf(lines, i) : null;
  if (caught !== null) { /* inside a try: the verdict is its catch block's, wherever in the body the call sits */
    if (caught < 0) return 'leak:no-catch';
    const handler = blockAt(lines, caught);
    return PAINTER.test(handler) ? 'captured' : /\bthrow\b/.test(handler) ? 'leak:no-catch' : 'leak:catch-not-painted'; /* a catch that only rethrows hands the failure to the caller, like no catch */
  }
  const at = lines.slice(i, stop).findIndex((l) => /\.catch\s*\(/.test(l));
  if (at >= 0) return PAINTER.test(lines.slice(i + at, i + at + 8).join('\n')) ? 'captured' : 'leak:catch-not-painted';
  const second = /\.then\s*\(/.test(win) ? /\}\s*,\s*(function\s*)?\(?\s*\w*\s*\)?\s*(=>)?\s*\{/.exec(win) : null; /* only a .then( can have a second handler: two object arguments side by side are not one */
  if (second) return PAINTER.test(win.slice(second.index, second.index + 700)) ? 'captured' : 'leak:onrejected-not-painted';
  return 'leak:nothing-handles-it';
}

/** the name of the function the line sits in (nearest declaration above it), or null */
function enclosing(lines, i) {
  for (let k = i; k >= Math.max(0, i - 120); k--) {
    const m = /^\s*(?:async\s+)?function\s+(\w+)\s*\(/.exec(lines[k]) || /^\s*(?:const|var|let)\s+(\w+)\s*=\s*(?:async\s*)?(?:function\b|\([^()]*\)\s*=>|\w+\s*=>)/.exec(lines[k]); /* a const is a function only when an arrow or function follows: "const log = (await api(" is a value */
    if (m) return m[1];
  }
  return null;
}

/** a failure nobody handles on the spot goes UP: it is captured when the function has callers and every one of them captures it (a caller that paints, or hands it up again, to a depth of 3) */
function viaCallers(book, file, i, depth) {
  const name = enclosing(book[file], i);
  if (!name || depth > 3) return false;
  const call = new RegExp('(^|[^.\\w$])' + name + '\\s*\\(|\\bCB[A-Za-z]+\\.' + name + '\\s*\\('); /* a call by its own name, or through the module that exports it (CBBooksActing.prepare(...)) */
  const sites = [];
  Object.keys(book).forEach((f) => book[f].forEach((raw, j) => {
    if (/^\s*(\/\/|\/?\*)/.test(raw) || !call.test(raw.replace(/\s\/\/ .*$/, '')) || /function\s+\w+\s*\(/.test(raw) && raw.indexOf('function ' + name) >= 0) return;
    if (f === file && enclosing(book[f], j) === name) return; /* its own body */
    sites.push([f, j]);
  }));
  return sites.length > 0 && sites.every(([f, j]) => verdict(book, f, j, depth + 1) === 'captured');
}

/** the verdict of one call: its own handler, else its callers' (one instrument: no list of exceptions by hand) */
function verdict(book, file, i, depth) {
  const how = classify(book[file], i);
  return /^leak:(nothing-handles-it|no-catch)$/.test(how) && viaCallers(book, file, i, depth) ? 'captured' : how;
}

/** every api call of every circle file with its verdict */
function measure() {
  const rows = [], book = {};
  fs.readdirSync(dir).filter((n) => CIRCLE.test(n)).sort().forEach((f) => { book[f] = fs.readFileSync(path.join(dir, f), 'utf8').split('\n'); });
  Object.keys(book).forEach((f) => {
    book[f].forEach((raw, i) => {
      const code = raw.replace(/\s\/\/ .*$/, '');
      if (/^\s*(\/\/|\/?\*)/.test(raw) || /function\s+(api|apiRead)\(/.test(code) || !CALL.test(code)) return;
      rows.push({ file: f, line: i + 1, how: verdict(book, f, i, 0), text: raw.trim().slice(0, 100) });
    });
  });
  return rows;
}

/* NAMED PLACES outside the circle files (26 Dec, REP-91 · SET-100 · OPS-144): in each, a failed read was shown as "none". Held by name, not by the per-file
   baseline (those two big files have many calls of their own). `never` = the swallowing shape that may not come back; `says` = what must stay. */
const PLACES = [
  { row: 'REP-91', file: 'app/cap-admin.js', never: /api\('sent'\)\.catch|api\('disputeQueue'\)\.catch\(function \(\) \{\s*return \{\};/, says: /mis-disputes-unread[\s\S]*mis-disputes-unread/ },
  { row: 'SET-100', file: 'app/cap-admin.js', never: /apiEveryPage\('actors', 'actors'\)\s*\.then\(\(reply\) => \(reply \|\| \[\]\)\.map\(mapApiActor\)\)\s*\.catch\(\(\) => \[\]\)/, says: /aa-people-unread/ },
  { row: 'SET-100', file: 'app/cap-catsetup.js', never: /_UNITSEL = \[\];/, says: /scrErr\(_UNITFAILED/ },
  { row: 'OPS-144', file: 'app.html', never: /_SUPREQ = \[\];/, says: /scrErr\(_SUPFAILED/ },
];
function places() {
  return PLACES.filter((p) => { const text = fs.readFileSync(path.join(dir, '..', p.file), 'utf8'); return p.never.test(text) || !p.says.test(text); }).map((p) => p.row + ' ' + p.file);
}

if (require.main === module) {
  const hidden = places();
  hidden.forEach((p) => console.log('FAIL: ' + p + ' shows a failed read as "none" again'));
  if (hidden.length) process.exitCode = 1;
  const rows = measure(), leaks =rows.filter((r) => r.how !== 'captured');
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
