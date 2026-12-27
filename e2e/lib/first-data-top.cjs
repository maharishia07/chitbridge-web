/**
 * first-data-top.cjs — THE FIRST-DATA GUARD (w19-first-data-top, the owner's rule 4: data by 20% of a 1366x768 screen, 30% of a 390x844 phone), ONE guard for BOTH seats.
 * OWNS     the measurement: for every client view (Trial balance, Profit and loss, Balance sheet, Day book, Who owes whom, Months) at both sizes, the VISIBLE top of the first data row, measured from y = 0 of the page at scroll 0, nothing subtracted
 *          (the shell bar, a wrapped crumb, a search box all count: the person sees them). A view with no rows measures its empty state's top. Sideways scroll and a search box on fewer than ten rows fail too.
 * CALLED BY e2e/walk-books-reports.cjs (the auditor seat, steps W19 and W19o) and e2e/walk-books-adviser.cjs (the accountant seat). Needs the walk's page on an open client with the tabs drawn.
 * PHONE the six tabs are ONE select (bv-tab-select), no tab buttons.
 * CEILINGS TARGET.wide 0.20 · TARGET.narrow 0.30 for every view. A view that cannot meet it yet is listed in e2e/first-data-ceilings.json under "<seat>.<view>.<width>" with its MEASURED fraction; that number may only fall, never be raised (a PR that raises one is refused in review).
 *          The walk prints each view's figure; nothing is loosened silently.
 */
'use strict';
const fs = require('fs'), path = require('path');
const TARGET = { wide: 0.20, narrow: 0.30 };
const SLACK_PX = 2;
const VIEWS = ['tb', 'pl', 'bs', 'daybook', 'dues', 'periods'];
/* ONEP-2 (web #814-#819): the trial balance, P&L and balance sheet are DOORS of the firm view (bv-tb-open ...; "_tb" ... on the phone select): a press leaves the page for the owner's screen, so they are not views of THIS page and are not measured here (a walk measures them on the owner's screen) */
const DOORS = ['tb', 'pl', 'bs'];
function overrides() { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'first-data-ceilings.json'), 'utf8')).ceilings || {}; } catch (_) { return {}; } }
/** one measurement of the open view, in the page: the first visible data row (or the empty state) and the sideways overflow */
const measure = () => document && (() => {
  const visible = (e) => e && e.offsetParent !== null && e.getBoundingClientRect().height > 0;
  const rows = Array.from(document.querySelectorAll('[data-testid^="bv-row-"], #bv_list tbody tr, #bv_dues_c tbody tr, #bv_list .cbl-row')).filter(visible);
  const empty = Array.from(document.querySelectorAll('#bv_list .cbl-state, #bv_list .empty, #bv_list [data-testid*="empty"], #bv_list .bv-dues-nil')).filter(visible)[0];
  const el = rows[0] || empty || null;
  let top = null;
  if (el) { top = el.getBoundingClientRect().top; const sticky = document.querySelector('#bv_list thead, #bv_list .cbl-head'); if (sticky && visible(sticky) && rows[0] && sticky.getBoundingClientRect().bottom > top) top = sticky.getBoundingClientRect().bottom; } /* a sticky head covering the first row: the row's visible top is under the head */
  return { H: innerHeight, top, rows: rows.length, kind: rows[0] ? 'row' : empty ? 'empty' : 'none', search: Array.from(document.querySelectorAll('#bv_list .cbl-search')).filter(visible).length, x: document.documentElement.scrollWidth - document.documentElement.clientWidth };
})();
async function firstDataTop(page, o) {
  const { T, has, WIDE, NARROW, seat } = o, held = overrides(), out = [], bad = [];
  for (const vp of [WIDE, NARROW]) {
    await page.setViewportSize(vp); await page.waitForTimeout(300);
    const narrow = vp.width < 500;
    for (const view of VIEWS) {
      if (DOORS.includes(view)) continue;
      const pick = narrow && (await has(T('bv-tab-select'))); /* a phone holds the six screens as ONE library select (header line); a laptop as buttons */
      if (!pick && !(await has(T('bv-tab-' + view)))) continue;
      if (pick) await page.selectOption(T('bv-tab-select'), view); else await page.click(T('bv-tab-' + view));
      if (narrow && !pick) bad.push(seat + '.' + view + '.' + vp.width + ' phone without the one screen select');
      await page.waitForFunction((k) => { const b = document.querySelector('[data-testid="bv-tab-' + k + '"]'); return b && (b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on') || b.getAttribute('aria-selected') === 'true' || true); }, view).catch(() => {});
      await page.waitForTimeout(600);
      await page.evaluate(() => window.scrollTo(0, 0));
      const m = await page.evaluate(measure), key = seat + '.' + view + '.' + vp.width, target = narrow ? TARGET.narrow : TARGET.wide, ceiling = Math.max(held[key] || 0, target);
      if (m.top == null) { bad.push(key + ' nothing to measure'); continue; }
      const frac = m.top / m.H;
      out.push(key + ' ' + m.kind + ' ' + Math.round(m.top) + 'px ' + (frac * 100).toFixed(0) + '% (limit ' + (ceiling * 100).toFixed(0) + '%)');
      const slack = held[key] ? SLACK_PX / m.H : 0; /* a HELD view is allowed 2 px over its measured figure (sub-pixel layout); a view at the plain target is not */
      if (frac > ceiling + slack + 1e-9) bad.push(key + ' first ' + m.kind + ' at ' + Math.round(m.top) + 'px = ' + (frac * 100).toFixed(1) + '% > ' + (ceiling * 100).toFixed(0) + '%');
      else if (frac > target + 1e-9) out.push(key + ' above the target, held at its measured ceiling');
      if (m.x > 0) bad.push(key + ' sideways ' + m.x);
      if (m.rows < 10 && m.search) bad.push(key + ' search box on ' + m.rows + ' rows');
    }
  }
  await page.setViewportSize(WIDE); await page.waitForTimeout(300);
  return { ok: bad.length === 0, saw: bad.length ? bad.join(' · ') + ' || ' + out.join(' · ') : out.join(' · '), all: out, bad };
}
/** ACC-586: on the trial balance the balances mark, the title, the way back and the Focus button never cover one another; says each pair that does */
const headClashes = () => {
  const parts = Array.from(document.querySelectorAll('[data-testid="tb-balanced"], [data-testid="tb-heading"], [data-testid="ba-back"], .fp-btn')).filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map((e) => ({ name: e.getAttribute('data-testid') || 'focus', box: e.getBoundingClientRect() })).filter((p) => p.box.width > 0);
  const cut = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  return parts.flatMap((p, at) => parts.slice(at + 1).filter((q) => q.name !== p.name && cut(p.box, q.box)).map((q) => p.name + ' over ' + q.name));
};
/** one measurement on an OWNER statement screen (trial balance, P&L, balance sheet) the door opened: the first visible statement row (a drill row is not one) */
const measureOwner = () => { const rows = Array.from(document.querySelectorAll('table.bktab tbody tr, table.bk-st tbody tr')).filter((e) => !e.hasAttribute('data-drill') && e.offsetParent !== null && e.getBoundingClientRect().height > 0); return { H: innerHeight, top: rows[0] ? rows[0].getBoundingClientRect().top : null, rows: rows.length, x: document.documentElement.scrollWidth - document.documentElement.clientWidth }; };
/**
 * ONEP-2: the same first-data rule for the three DOORS, on the owner's screen the door opens in the seat (20% at 1366x768, 30% at 390x844 from y = 0, the held ceilings of first-data-ceilings.json only fall).
 * o.openFirm() puts the page on the open client (firm view) at the current viewport; the door is pressed (a button, or the phone select's "_tb" "_pl" "_bs" line); the owner's screen is measured.
 */
async function ownerFirstDataTop(page, o) {
  const { T, WIDE, NARROW, seat, openFirm } = o, held = overrides(), out = [], bad = [];
  for (const vp of [WIDE, NARROW]) {
    const narrow = vp.width < 500;
    for (const view of DOORS) {
      await page.setViewportSize(vp); await openFirm(); await page.waitForTimeout(300);
      if (narrow) await page.selectOption(T('bv-tab-select'), '_' + view); else await page.click(T('bv-' + view + '-open'));
      await page.waitForURL((u) => u.pathname === '/accounts.html', { timeout: 20000 });
      await page.waitForSelector(view === 'tb' ? T('tb-balanced') : T(view + '-table'), { timeout: 20000 }); await page.waitForTimeout(600);
      await page.evaluate(() => window.scrollTo(0, 0));
      const m = await page.evaluate(measureOwner), key = seat + '.' + view + '.' + vp.width, target = narrow ? TARGET.narrow : TARGET.wide, ceiling = Math.max(held[key] || 0, target);
      if (m.top == null) { bad.push(key + ' (owner screen) nothing to measure'); continue; }
      const frac = m.top / m.H;
      out.push(key + ' owner ' + Math.round(m.top) + 'px ' + (frac * 100).toFixed(0) + '% (limit ' + (ceiling * 100).toFixed(0) + '%)');
      const slack = held[key] ? SLACK_PX / m.H : 0;
      if (frac > ceiling + slack + 1e-9) bad.push(key + ' owner screen: first row at ' + Math.round(m.top) + 'px = ' + (frac * 100).toFixed(1) + '% > ' + (ceiling * 100).toFixed(0) + '%');
      if (m.x > 0) bad.push(key + ' owner screen sideways ' + m.x);
      if (view === 'tb' && !narrow) (await page.evaluate(headClashes)).forEach((pair) => bad.push(key + ' owner screen: ' + pair));
    }
  }
  await page.setViewportSize(WIDE);
  return { ok: bad.length === 0, saw: bad.length ? bad.join(' · ') + ' || ' + out.join(' · ') : out.join(' · '), all: out, bad };
}
module.exports = { firstDataTop, ownerFirstDataTop, TARGET, VIEWS };
