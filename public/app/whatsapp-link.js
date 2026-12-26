/* app/whatsapp-link.js — THE ONE WHATSAPP ADDRESS: a number and the words, as the link to open (26 Dec 2026).
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      plain
 * OWNS      cbWhatsAppLink(digits, words, device)
 * CALLED BY cap-books-remind.js bkRemindToWhatsApp · cap-crm-groups-window.js (the share); accounts.html, crm.html, finance.html, tasks.html (script tag before cap-books.js)
 * FLOW      a computer ──▶ WhatsApp Web, with no page in between · a phone or tablet ──▶ wa.me, which opens the app
 * CARD      16-finance/cb-accounts
 * The device is read from what the browser says it is, never from the window's width: a narrow window on a computer is still a computer.
 */
'use strict';
(function (root) {
  /** an iPad says "Macintosh": its touch screen tells it apart from a Mac */
  function handheld(device) {
    var agent = String((device && device.userAgent) || '');
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(agent)) return true;
    return /Macintosh/.test(agent) && Number(device.maxTouchPoints) > 1;
  }
  root.cbWhatsAppLink = function (digits, words, device) {
    var text = encodeURIComponent(words);
    return handheld(device || root.navigator) ? 'https://wa.me/' + digits + '?text=' + text : 'https://web.whatsapp.com/send?phone=' + digits + '&text=' + text;
  };
})(typeof window !== 'undefined' ? window : globalThis);
