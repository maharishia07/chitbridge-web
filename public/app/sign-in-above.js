/* sign-in-above.js — the ONE signed-out pane of a small app: the page has no session, so its work area says "Sign in above" (the shell's sign-in window is the thing to use).
 * ID        SIA001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      signInAbove(host, testid, words): paints the pane through helpers.js emptyState(), inside a box that carries the page's own data-testid
 * CALLED BY operations-page.js · employees-page.js · network-page.js · catalogue-page.js · authority-forms-page.js · know-your-business-page.js (when CBFrame hands back no session); loaded after helpers.js
 * FLOW      frame.session has no token → signInAbove(host, 'ops-signin') → emptyState(↑, "Sign in above") inside <div data-testid>
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/ux-copy
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE.
 */
'use strict';
/** signInAbove(host, testid, words) → fills host with the shared empty pane; words defaults to "Sign in above" (employees embedded in the till says "Sign in first") */
function signInAbove(host, testid, words) {
  const said = words || 'Sign in above';
  host.innerHTML = '<div data-testid="' + testid + '">' + emptyState('↑', window.tx ? tx(said) : said) + '</div>';
}
