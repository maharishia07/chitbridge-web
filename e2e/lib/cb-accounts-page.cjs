/* cb-accounts-page.cjs: how the accounts walk (e2e/cb-accounts.cjs) finds and presses the parts of the Ledgers page. No check stands here: a check stays in the walk.
 * OWNS: the one place that knows where the list button, the open ledger's name, its figures line and the folded head controls are.
 * CALLED BY: e2e/cb-accounts.cjs */
'use strict';

/* the one-row Ledgers head (app/ledger-row.js): the open ledger's name stands in a box that can be typed in, the figures line shows its closing and holds the whole line as its tooltip, and ☰ in front of the name shows or hides the list */
const LIST_BUTTON = '[data-testid="lr-list"]';

/** the open ledger's name, as a person reads it in the head */
const ledgerTitle = (p) => p.evaluate(() => {
  const name = document.querySelector('.cbl-title h1'), box = name && name.querySelector('[data-testid="lp-box"]');
  return box ? box.value : ((name && name.textContent) || '').trim();
});

/** the open ledger's whole figures line: opening, the period, closing */
const ledgerSum = (p) => p.evaluate(() => {
  const line = document.querySelector('[data-testid="lg-sum"]');
  return line ? (line.title || line.textContent).replace(/\s+/g, ' ').trim() : '';
});

/** bring the list of ledgers back where it is shut */
const showList = async (p) => {
  if (await p.locator(LIST_BUTTON).isVisible()) await p.click(LIST_BUTTON);
  await p.waitForTimeout(200);
};

/** the Ledgers head folds its tools into ONE View chip at every width (foldHead), so the Columns gear is one step inside it */
const openCols = async (p, kind) => {
  const gear = '[data-testid="cols-btn-' + kind + '"]';
  if (!(await p.locator(gear).isVisible())) await p.click('[data-testid="cbl-view-menu-' + kind + '"]');
  await p.click(gear);
};

/** two or more head notes (the figures + a notice, or an agreed-up-to date) fold into ONE chip at every width: its popover holds them, so a check that reads a note opens the chip first */
const openNotes = async (p, kind, tid) => {
  const note = '[data-testid="' + tid + '"]', chip = '[data-testid="cbl-notes-' + kind + '"]';
  await p.waitForSelector(note + ', ' + chip, { timeout: 8000 });
  if (!(await p.locator(note).isVisible())) await p.click(chip);
  await p.waitForSelector(note, { timeout: 8000 });
};

module.exports = { LIST_BUTTON, ledgerTitle, ledgerSum, showList, openCols, openNotes };
