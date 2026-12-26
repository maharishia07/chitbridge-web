/**
 * e2e/lib/circle-panel.cjs — the circle walk's side panel: the standard walk panel docked right 25%, the app 75% on the left.
 * OWNS      dock() and say(text) of e2e/walk-circle-fresh.cjs (show mode only; a box has no toolset beside, so the panel is then empty)
 * CALLED BY e2e/walk-circle-fresh.cjs
 */
'use strict';
const fs = require('fs'), path = require('path');
/* the one with the speed selector, else the standard one */
const PANEL_FILE = [path.join(__dirname, '..', 'walk-panel.js'), 'C:/dev/.wt/showwalk-docs/toolset/walk-mocks/walk-panel.js', 'C:/dev/toolset/walk-mocks/walk-panel.js'].find((file) => fs.existsSync(file) && /wspeed/.test(fs.readFileSync(file, 'utf8'))) || 'C:/dev/toolset/walk-mocks/walk-panel.js';
const PANEL_SRC = fs.existsSync(PANEL_FILE) ? fs.readFileSync(PANEL_FILE, 'utf8') : '';
const PANEL_CODE = 'window.__walkPaint=function(){(function(fetch){' + PANEL_SRC + ';})(window.fetch.bind(window))};window.__walkPaint();';

/** in the page: the speed and the place of the panel are kept, and the app is held to 75% of the width */
function placeApp(dwellMs) {
  try { if (!localStorage.walk_speed_ms) localStorage.walk_speed_ms = String(dwellMs); } catch (_) {}
  try { localStorage.walk_geom = JSON.stringify({ l: Math.round(innerWidth * 0.75), t: 0, w: Math.round(innerWidth * 0.25), h: innerHeight }); } catch (_) {}
  if (document.getElementById('__walkdock')) return;
  const style = document.createElement('style');
  style.id = '__walkdock';
  style.textContent = 'html{width:75vw !important;overflow-x:hidden !important}#__walkbanner{display:none !important}';
  document.documentElement.appendChild(style);
}
/** in the page: the panel takes the right 25% */
function placePanel() {
  const panel = document.getElementById('walkpanel');
  if (panel) Object.assign(panel.style, { left: '75vw', top: '0', width: '25vw', height: '100vh', right: 'auto', bottom: 'auto', borderRadius: '0' });
}

/** every caption, PASS/FAIL and what it saw goes in the panel; off() true = the app is measured alone (C24/C25 at 390), so the panel stays away */
module.exports = function circlePanel(page, { dwellMs, off }) {
  const dock = async () => {
    if (off()) return;
    try {
      await page.evaluate(placeApp, dwellMs);
      if (await page.evaluate(() => !!document.getElementById('walkpanel') || !document.body)) return;
      await page.evaluate(PANEL_CODE);
      await page.evaluate(placePanel);
    } catch (_) { /* navigating - the next call docks it */ }
  };
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) setTimeout(dock, 900); });
  const say = async (text) => {
    await dock();
    await page.evaluate((words) => { if (window.walkSay) window.walkSay(words); }, text).catch(() => {});
  };
  return { dock, say };
};
