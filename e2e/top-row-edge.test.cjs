'use strict';
/* a dropdown beside the right edge (app/top-row.js, place): opened, the page is no wider and no taller than closed, and the whole popup stands on the screen */
const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');

const app = (file) => path.join(__dirname, '..', 'public', 'app', file);

(async () => {
  const browser = await chromium.launch();
  try {
    for (const size of [{ width: 1138, height: 722 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport: size });
      await page.setContent('<style>html,body{margin:0;height:100%}.main{height:100%;overflow:auto}#row{display:flex;justify-content:flex-end;padding:8px 6px}</style><div class="main"><div id="row"></div></div>');
      await page.addScriptTag({ content: 'window.esc=(t)=>String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");window.tx=(t)=>t;' });
      for (const file of ['list-ctl-css.js', 'list-ctl-click.js', 'list-ctl-wire.js', 'list-ctl.js', 'top-row.js']) await page.addScriptTag({ path: app(file) });
      await page.evaluate(() => {
        const row = document.getElementById('row');
        row.innerHTML = window.CBTopRow.html({ testid: 'edge', menus: [
          { key: 'more', label: 'More', said: 'More', value: '', testid: 'edge-more', plain: true, options: [['a', 'Add a statement'], ['b', 'Print'], ['c', 'Download']] },
          { key: 'box', label: 'Compare', testid: 'edge-box', panel: '<div style="width:320px">A panel</div>' },
        ] });
        window.CBTopRow.bind(row.firstElementChild, { pick: () => {}, remove: () => {} });
      });
      const sizes = () => page.evaluate(() => {
        const main = document.querySelector('.main');
        return [document.documentElement.scrollWidth, document.documentElement.scrollHeight, main.scrollWidth, main.scrollHeight];
      });
      for (const id of ['edge-more', 'edge-box']) {
        const closed = await sizes();
        await page.click('[data-testid="' + id + '"]');
        const open = await sizes();
        assert.deepStrictEqual(open, closed, id + ' at ' + size.width + ': the page grew, ' + closed + ' to ' + open);
        const popup = await page.evaluate(() => {
          const at = Array.from(document.querySelectorAll('[data-cbtr-menu]')).filter((one) => !one.hidden)[0].getBoundingClientRect();
          return { left: at.left, right: at.right };
        });
        assert.ok(popup.left >= 0 && popup.right <= size.width, id + ' at ' + size.width + ': popup off the screen ' + JSON.stringify(popup));
        console.log('PASS ' + id + ' at ' + size.width + ': ' + closed.join('/') + ' open and closed, popup ' + Math.round(popup.left) + '..' + Math.round(popup.right));
        await page.keyboard.press('Escape');
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((failure) => {
  console.error('FAIL ' + failure.message);
  process.exit(1);
});
