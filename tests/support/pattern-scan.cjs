'use strict';
/**
 * tests/support/pattern-scan.cjs (web) — the code SHAPES of four root-cause patterns (the owner 29 Nov 2026: fix the pattern, not the symptom).
 * OWNS      the scans over public/app: PA one sentence or one money format written in two files · PB a list cut narrower than its headline · PC one function asking the api for two as-at days · PD an id shown where words belong
 * CALLED BY tests/patterns-guard.test.cjs (the guard) · by hand: node tests/support/pattern-scan.cjs [PA|PB|PC|PD] prints every occurrence
 * CARD      capability/patterns (PM/sim-year/PATTERNS-2026-11-29.md holds the verdict of each occurrence; the api twin is chitbridge-api tests/support/pattern-scan.cjs)
 * NOTE      a regex over lines, on purpose: no parser, so a new shape is one more entry in SHAPES. The one money-in-words reader is the adopted locale engine (CBLocale.money) through helpers.js fmtMoney / cap-books.js bkMoney.
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const APP = ['public', 'app'];

function appFiles(root) {
  const dir = path.join(root, ...APP);
  return fs.readdirSync(dir).filter((name) => /\.js$/.test(name) && !/^strings-|locale\.browser|engine|\.min\./.test(name)).map((name) => path.join(dir, name));
}
const rel = (root, file) => path.relative(root, file).split(path.sep).join('/');
const squeeze = (text, n) => text.trim().replace(/\s+/g, ' ').slice(0, n || 110);
const isComment = (line) => /^\s*(\/\/|\*|\/\*)/.test(line);
const BLOCK_START = /^(?:  )?(?:async function |function |const \w+ = (?:async )?\(|[\w.]+ = (?:async )?function)/;
function blocks(lines) {
  const out = [];
  let start = 0;
  lines.forEach((line, i) => { if (BLOCK_START.test(line)) { out.push([start, i]); start = i; } });
  out.push([start, lines.length]);
  return out;
}

/* PA: (1) one sentence a person reads, written whole in two files (the second writer drifts: "No receipt" / "no source");
       (2) money written by hand (toFixed(2), toLocaleString, Intl, a symbol glued to a figure) instead of the one reader. */
const SENTENCE = /(['"`])((?:(?!\1)[^\\\n]){24,120})\1/g;
const MONEY_SHAPES = [/\.toFixed\(\s*2\s*\)/, /\.toLocaleString\(/, /Intl\.NumberFormat/, /['"`](A\$|₹|AED |AUD |INR )['"`]\s*\+/];
function scanPA(root) {
  const by = {}, out = [];
  for (const file of appFiles(root)) {
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (isComment(line)) return;
      let m; SENTENCE.lastIndex = 0;
      while ((m = SENTENCE.exec(line))) {
        const s = m[2];
        if (!/^[A-Z][a-z]+( [A-Za-z0-9'.,:;()—·%-]+){4,}/.test(s) || /[<>{}$=\/\\]/.test(s) || /SELECT|FROM/.test(s)) continue;
        (by[s] = by[s] || []).push({ file: rel(root, file), line: i + 1 });
      }
      if (MONEY_SHAPES.some((re) => re.test(line))) out.push({ shape: 'PA', file: rel(root, file), line: i + 1, text: squeeze('money by hand: ' + line, 120) });
    });
  }
  Object.keys(by).forEach((s) => {
    if (new Set(by[s].map((hit) => hit.file)).size > 1) by[s].forEach((hit) => out.push({ shape: 'PA', file: hit.file, line: hit.line, text: 'sentence in two files: ' + s.slice(0, 80) }));
  });
  return out;
}

/* PB: a list cut to N (slice(0, N)) in the same function as a money figure, with no remainder said */
const CUT = /\.slice\(\s*0\s*,\s*[A-Za-z0-9_.]+\s*\)/;
/** the key a cut list is handed out under: the last `name:` or `name =` before the slice */
const keyBefore = (line) => { const head = line.slice(0, line.search(CUT)); let key = null, m; const re = /(\w+)\s*(?::|=)(?![=>])/g; while ((m = re.exec(head))) key = m[1]; return key; };
const LISTKEY = /^(rows|entries|lines|bills|items|list|accounts|invoices|parties|clients|recent|top|ledgers|chips|shown)$/;
function scanPB(root) {
  const out = [];
  for (const file of appFiles(root)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (const [a, b] of blocks(lines)) {
      const text = lines.slice(a, b).join('\n');
      if (!/_minor\b/.test(text) || /more|remainder|rest|others/i.test(text)) continue;
      for (let i = a; i < b; i++) {
        const key = !isComment(lines[i]) && CUT.test(lines[i]) && keyBefore(lines[i]);
        if (key && LISTKEY.test(key)) out.push({ shape: 'PB', file: rel(root, file), line: i + 1, text: squeeze(lines[i]) });
      }
    }
  }
  return out;
}

/* PC: one function asks the api for the same figure at two different as-at days (asOf: a ... asOf: b) */
function scanPC(root) {
  const out = [];
  for (const file of appFiles(root)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (const [a, b] of blocks(lines)) {
      const days = [];
      for (let i = a; i < b; i++) {
        if (isComment(lines[i])) continue;
        const m = /\basOf\s*:\s*([A-Za-z_][\w.]*(?:\([^()]*\))?)/.exec(lines[i]);
        if (m) days.push({ i, day: m[1].replace(/\s+/g, '') });
      }
      if (days.length >= 2 && new Set(days.map((d) => d.day)).size >= 2) out.push({ shape: 'PC', file: rel(root, file), line: days[0].i + 1, text: squeeze(days.map((d) => 'asOf:' + d.day).join(' ')) });
    }
  }
  return out;
}

/* PD: an id-named value printed as the words a person reads: "name || id" fallback in text, an id between tags, textContent = id */
const IDN = '[A-Za-z_][\\w.]*(?:_id|uuid)';
const PD_SHAPES = [
  new RegExp(">['\"]?\\s*\\+\\s*esc\\w*\\(\\s*" + IDN + "\\s*\\)\\s*\\+\\s*['\"]?\\s*<|>\\$\\{\\s*esc\\w*\\(\\s*" + IDN + "\\s*\\)\\s*\\}\\s*<"),
  new RegExp('esc\\w*\\(\\s*[\\w.]+\\s*\\|\\|\\s*' + IDN + '\\s*\\)'),
  new RegExp('(textContent|innerText)\\s*=\\s*' + IDN + '\\b')
];
function scanPD(root) {
  const out = [];
  for (const file of appFiles(root)) {
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (isComment(line)) return;
      if (PD_SHAPES.some((re) => re.test(line))) out.push({ shape: 'PD', file: rel(root, file), line: i + 1, text: squeeze(line) });
    });
  }
  return out;
}

const SHAPES = { PA: scanPA, PB: scanPB, PC: scanPC, PD: scanPD };
const fingerprint = (hit) => hit.shape + ' ' + hit.file + ' :: ' + hit.text;
function scanAll(root, only) {
  return Object.keys(SHAPES).filter((k) => !only || only === k).flatMap((k) => SHAPES[k](root || ROOT));
}
module.exports = { SHAPES, scanAll, fingerprint, scanPA, scanPB, scanPC, scanPD, ROOT };

if (require.main === module) {
  const hits = scanAll(ROOT, process.argv[2]);
  hits.forEach((hit) => console.log(hit.file + ':' + hit.line + '  [' + hit.shape + '] ' + hit.text));
  console.error('count', hits.length);
}
