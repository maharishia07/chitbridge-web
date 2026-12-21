/* Icon register guard (icon-clash-1216, the owner 16 Dec 2026): ONE ICON = ONE MEANING across the app, and every icon has words. Static - no browser.
 * OWNS      docs/design/ICON-REGISTER.md (the app's icon -> meaning table; docs/design/ICON-MAP.md keeps the till and the online shop; no icon sits in both).
 * CALLED BY .github/workflows/ci.yml (Offline guards).   node e2e/icon-register-guard.cjs [--write]
 *   R1  the register: an icon in two rows fails, an icon also in ICON-MAP.md fails, a meaning with two icons fails
 *   R2  the library's own glyphs (ui.js ICON): one glyph for two actions fails unless the register names them one meaning (close/cancel/clear, save/done, help/screenhelp)
 *   R3  the manifest (Home and the area switcher): no two areas wear one icon (a pillar and its own front door may), no area wears a register icon unless the register lists it as manifest:<id>
 *   R4  the Accounts rail (MENU_VIEWS): 27 views, 27 different drawings, none drawn 50% like another
 *   R5  icon-only buttons in the source: each carries aria-label AND title (the words); a RATCHET on e2e/icon-register-baseline.json (only falls; --write lowers it)
 * The measure behind these rules is e2e/scan-icon-clash.cjs (a browser, on a SIT box).  */
const fs = require('fs'), path = require('path');
const { pageText } = require('./lib/page-text.cjs');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
let fail = 0; const bad = (m) => { fail++; console.log('FAIL ' + m); };
const strip = (s) => String(s).replace(/️/g, '').trim();

/* R1 ---------------------------------------------------------------------------------------------------------------- */
const reg = ('\n' + read('docs/design/ICON-REGISTER.md')).split('\n## ').filter((x) => /^Register/.test(x)).join('\n');
const rows = reg.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*(icon|-)/.test(l)).map((l) => l.split('|').map((x) => x.trim())).filter((c) => c[1] && c[2]);
const byIcon = {}, byMeaning = {}, manifestOk = {};
rows.forEach((c) => {
  const icons = c[1].split(/\s+/).map(strip).filter(Boolean), meaning = c[2], where = c[3] || '';
  icons.forEach((i) => { (byIcon[i] = byIcon[i] || []).push(meaning); (where.match(/manifest:([\w-]+)/g) || []).forEach((m) => { (manifestOk[i] = manifestOk[i] || []).push(m.slice(9)); }); });
  (byMeaning[meaning] = byMeaning[meaning] || []).push(c[1]);
});
Object.keys(byIcon).forEach((i) => { if (byIcon[i].length > 1) bad('R1 icon ' + i + ' is in two register rows: ' + byIcon[i].join(' / ')); });
Object.keys(byMeaning).forEach((m) => { if (byMeaning[m].length > 1) bad('R1 "' + m + '" has two rows: ' + byMeaning[m].join(' , ')); });
const mapMd = read('docs/design/ICON-MAP.md').split('## Conflicts')[0];
const mapMeaning = {};
mapMd.split('\n').filter((l) => /^\|/.test(l)).map((l) => l.split('|').map((x) => x.trim())).forEach((c) => { const i = strip(c[2] || ''); if (i && c[1] !== 'meaning') mapMeaning[i] = c[1]; if (i && byIcon[i]) bad('R1 icon ' + i + ' is in both ICON-REGISTER.md (' + byIcon[i][0] + ') and ICON-MAP.md (' + c[1] + ')'); });
if (rows.length < 20) bad('R1 the register looks empty (' + rows.length + ' rows)');

/* R2 ---------------------------------------------------------------------------------------------------------------- */
const ui = read('public/app/ui.js');
const iconBlock = /var ICON = \{([\s\S]*?)\};/.exec(ui);
const SAME_MEANING = [['cancel', 'close', 'clear'], ['save', 'done'], ['help', 'screenhelp']];
if (!iconBlock) bad('R2 ui.js ICON table not found'); else {
  const pairs = [...iconBlock[1].matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], strip(m[2])]), g = {};
  pairs.forEach(([a, i]) => { (g[i] = g[i] || []).push(a); });
  Object.keys(g).forEach((i) => { if (g[i].length > 1 && !SAME_MEANING.some((s) => g[i].every((a) => s.indexOf(a) >= 0))) bad('R2 ui.js draws ' + i + ' for ' + g[i].join(' and ') + ' (two actions, one picture)'); });
  pairs.forEach(([a, i]) => { if (!byIcon[i] && !mapMeaning[i] && !/^</.test(i) && /[^\x00-\x7F]/.test(i) && a !== 'more') bad('R2 ui.js ICON.' + a + ' = ' + i + ' is not in ICON-REGISTER.md'); });
}

/* R3 ---------------------------------------------------------------------------------------------------------------- */
const man = JSON.parse(read('public/app/manifest.json'));
const DOORS = { sell: 'till', money: 'accounts', people: 'employees', labs: null, standards: 'standards', setup: null };   /* a pillar and its own front door: one meaning */
const MAP_OK = { '☑': ['tasks'], '▦': ['catalogue'], '⚙': ['setup'] };   /* the same meaning on purpose: To do = Tasks, all products = the Catalogue, Settings = Setup */
const worn = {};
const wear = (id, icon, kind) => { icon = strip(icon); (worn[icon] = worn[icon] || []).push({ id, kind }); };
man.entries.forEach((e) => e.icon && wear(e.id, e.icon, 'entry'));
man.home2.pillars.concat(man.home2.foundation).forEach((g) => g.icon && wear(g.id, g.icon, 'group'));
Object.keys(worn).forEach((i) => {
  const w = worn[i];
  const ids = [...new Set(w.map((x) => x.id))];
  const ok = ids.length === 1 || (ids.length === 2 && (DOORS[ids[0]] === ids[1] || DOORS[ids[1]] === ids[0]));
  if (!ok) bad('R3 manifest: ' + i + ' is worn by ' + ids.join(' and '));
  const owner = byIcon[i] ? byIcon[i][0] : mapMeaning[i];
  if (owner && !ids.every((id) => (manifestOk[i] || []).indexOf(id) >= 0 || (MAP_OK[i] || []).indexOf(id) >= 0)) bad('R3 manifest: ' + ids.join('/') + ' wears ' + i + ', which the register / ICON-MAP gives to "' + owner + '"');
});

/* R4 ---------------------------------------------------------------------------------------------------------------- */
{
  const html = pageText('accounts.html'), start = html.indexOf('const MENU_VIEWS = ['), end = html.indexOf('\n];\n', start);
  const V = require('vm').runInNewContext('(' + html.slice(start + 'const MENU_VIEWS = '.length, end + 2) + ')');
  const segs = (d) => new Set(d.match(/[MLHVZmlhvz][^MLHVZmlhvz]*/g) || []);
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
    if (V[i][2] === V[j][2]) bad('R4 rail: ' + V[i][0] + ' and ' + V[j][0] + ' are one drawing');
    const a = segs(V[i][2]), b = segs(V[j][2]), c = [...a].filter((x) => b.has(x)).length, jac = c / (a.size + b.size - c || 1);
    if (jac >= 0.5) bad('R4 rail: ' + V[i][0] + ' and ' + V[j][0] + ' are drawn ' + Math.round(jac * 100) + '% alike');
  }
}

/* R5 ---------------------------------------------------------------------------------------------------------------- */
const files = [].concat(fs.readdirSync(path.join(root, 'public/app')).filter((f) => /\.js$/.test(f)).map((f) => 'public/app/' + f), fs.readdirSync(path.join(root, 'public')).filter((f) => /\.html$/.test(f)).map((f) => 'public/' + f), ['index.html']);
const SKIP = /^public\/(till|shop|app|cart-design|design-mock|promo|offer-lab-next|screen-gallery|ui-standard|list-lab|shell-lab|signin-lab|country-lab)\.html$|^public\/app\/(cart|cap-testing|cart-design-page)\.js$/;   /* till + shop: ICON-MAP guard; workshop and mock pages: not product */
const counts = {};
files.filter((f) => !SKIP.test(f)).forEach((f) => {
  const src = read(f); let n = 0;
  const re = /<(button|a|span)\b([^<>]*)>\s*(?:['"]\s*\+\s*)?([^<>]{1,12})</g; let m;
  while ((m = re.exec(src))) {
    const text = m[3].replace(/['"+\s]/g, '').replace(/\\u[0-9a-f]{4}/gi, 'x');
    if (!text || /[A-Za-z0-9]/.test(text)) continue;
    if (m[1] === 'span' && !/role="button"/.test(m[2])) continue;
    if (!/aria-label|aria-labelledby/.test(m[2]) || !/\btitle=/.test(m[2])) n++;
  }
  if (n) counts[f] = n;
});
const BASE = path.join(__dirname, 'icon-register-baseline.json');
const total = Object.values(counts).reduce((a, b) => a + b, 0);
if (process.argv.includes('--write') || !fs.existsSync(BASE)) { fs.writeFileSync(BASE, JSON.stringify({ _what: 'R5 ratchet: icon-only buttons with no aria-label or no title, per file. Only falls. node e2e/icon-register-guard.cjs --write', counts }, null, 1) + '\n'); console.log('baseline written: ' + total + ' in ' + Object.keys(counts).length + ' files'); }
else {
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8')).counts;
  Object.keys(counts).forEach((f) => { if (counts[f] > (base[f] || 0)) bad('R5 ' + f + ': ' + counts[f] + ' icon-only buttons lack aria-label or title (baseline ' + (base[f] || 0) + ') - give each its words'); });
  const was = Object.values(base).reduce((a, b) => a + b, 0);
  if (total < was) console.log('note R5 fell ' + was + ' -> ' + total + ': run --write to lower the bar');
}
console.log(fail ? fail + ' FAILED' : 'ok icon register: ' + rows.length + ' rows, ' + Object.keys(worn).length + ' manifest icons, R5 icon-only without words ' + total);
process.exit(fail ? 1 : 0);
