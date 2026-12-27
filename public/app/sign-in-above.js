/* sign-in-above.js — the ONE signed-out pane of a small app: the page has no session, so its work area says "Sign in above" (the shell's sign-in window is the thing to use).
 * ID        SIA001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      signInAbove(host, testid, words): paints the pane through helpers.js emptyState(), inside a box that carries the page's own data-testid
 * CALLED BY employees-page.js · tasks-page.js, only when the page is embedded in the till (a page of its own shows the sign-in alone, page-frame.js); loaded after helpers.js
 * FLOW      embedded and no token → signInAbove(host, 'emp-signin', 'Sign in first') → emptyState inside <div data-testid>
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/ux-copy
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE.
 */
'use strict';
/** signInAbove(host, testid, words) → fills host with the shared empty pane; words defaults to "Sign in above" */
function signInAbove(host, testid, words) {
  const said = words || 'Sign in above';
  host.innerHTML = '<div data-testid="' + testid + '">' + emptyState('↑', window.tx ? tx(said) : said) + '</div>';
}
