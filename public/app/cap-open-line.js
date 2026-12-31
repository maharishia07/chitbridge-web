/* app/cap-open-line.js — A LINE THAT OPENS: one line that says the matter, opened by a press for its words and buttons; the warning has a sign. Several matters are several lines, never stacked boxes (the owner, 31 Dec 2026).
 * ID        BKS014
 * OWNS      cbOpenLine(id, { head, soft, body, warn, testid }) → the line (a native details element: keyboard and screen reader come with it); what a person opened stays open when the page is drawn again
 * CALLED BY bank-one-asked.js (what the statement asks) · bank-signoff-other.js (the other statements, also for bank-flow-views.js)
 * ⭐ open-box.js (CBOpenBox) is the box of an opened LIST ENTRY; this is a single line above a list, so it is not that.
 * FLOW      a matter ──▶ one line, shut ──▶ opened by the person, kept open over a repaint
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      ui
 */
'use strict';
const CBOL_OPEN = new Set();
const CBOL_STYLE = '.cbol{border:1px solid var(--line);border-radius:10px;margin:6px 0;background:var(--card,#fffdf8)}.cbol>summary{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;padding:8px 12px;cursor:pointer;list-style:none}' +
  '.cbol>summary::-webkit-details-marker{display:none}.cbol>summary::after{content:"\\25B8";margin-inline-start:auto}.cbol[open]>summary::after{content:"\\25BE"}.cbol>div{padding:4px 12px 10px}.cbol>div>p{margin:4px 0 8px}' +
  '.cbol-warn>summary{background:color-mix(in srgb,var(--amber,#d9962b) 16%,transparent);border-radius:9px}.cbol-sign{font-size:18px;line-height:1}' +
  '.cbol-row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:0;padding:6px 0;border-bottom:1px solid var(--line)}.cbol-row>:first-child{flex:1 1 9em}';
function cbOpenLine(id, { head, soft, body, warn, testid }) {
  return '<details class="cbol' + (warn ? ' cbol-warn' : '') + '" data-cbol="' + esc(id) + '" data-testid="' + esc(testid || id) + '"' + (CBOL_OPEN.has(id) ? ' open' : '') + '><summary>' +
    (warn ? '<span class="cbol-sign" aria-hidden="true">⚠</span>' : '') + '<b>' + esc(head) + '</b>' + (soft ? ' <span>' + esc(soft) + '</span>' : '') + '</summary><div>' + body + '</div></details>';
}
if (typeof document !== 'undefined' && document.head) {
  document.head.insertAdjacentHTML('beforeend', '<style>' + CBOL_STYLE + '</style>');
  document.addEventListener('toggle', (event) => {
    const id = event.target && event.target.getAttribute && event.target.getAttribute('data-cbol');
    if (id) CBOL_OPEN[event.target.open ? 'add' : 'delete'](id);
  }, true);
}
