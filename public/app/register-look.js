/* register-look.js — THE DOOR AROUND THE REGISTER FORM for a person with no account yet: what you get on the left, five step marks above the form (drawing look-first 0101, 1 Jan 2027).
 * ID        SCR053
 * OWNER     cb-network
 * RISK      plain
 * OWNS      the left side (headline · three lines · one picture of a made-up shop's bank page) · the step marks · the page without the app's top bar while there is no account
 * CALLED BY public/app/register-form.js renderRegister — loaded with it by settings.html; app/register-look.css paints it
 * FLOW      renderRegister ──▶ step marks (regStepMarks) ──▶ no account yet: the door (left side, form on the right); signed in: the marks alone
 * CARD      28-platform-and-operations/register-form
 *
 * A signed-in owner who opens "New shop" keeps the app's own frame: only the step marks are added there.
 */
'use strict';
var REG_GETS = ['Make an invoice and see it in your books.', 'Bring in your bank statement and match it line by line.', 'See who owes you and what you owe, with the dates.'];

function regGetsHtml() {
  return '<ul class="reg-gets">' + REG_GETS.map(function (words) { return '<li>' + esc(tx(words)) + '</li>'; }).join('') + '</ul>';
}
function regBrandHtml() {
  return '<aside class="reg-brand" data-testid="reg-brand"><div class="reg-name"><span class="reg-logo">CB</span>ChitBridge</div><h2>' + esc(tx('Your shop and your books, in one place')) + '</h2>' + regGetsHtml() +
    '<figure class="reg-shot"><div><img src="/app/register-bank.png" alt="' + esc(tx('The bank page of a made-up plumbing shop: bank and books figures, then the lines to post')) + '"></div><figcaption>' + esc(tx('The bank page, made-up shop')) + '</figcaption></figure></aside>';
}
/** 1 details · 2 code · 3 set up · 4 mobile · 5 lock PIN; '' for a step outside the five */
function regStepMarks(state) {
  var number = { form: 1, otp: 2, setup: 3 }[state.step] || (state.step === 'second' ? (state.second && state.second.phase === 'lock' ? 5 : 4) : 0);
  if (!number) return '';
  return '<div class="reg-steps" data-testid="reg-steps" role="img" aria-label="' + esc(tx('Step {n} of 5').replace('{n}', String(number))) + '">' +
    [1, 2, 3, 4, 5].map(function (i) { return '<i class="' + (i <= number ? 'on' : '') + '"></i>'; }).join('') + '</div>';
}
/** no session on this device: the whole page is the door */
function regIsVisitor() {
  return typeof CBFrame === 'undefined' || !CBFrame.session || !CBFrame.session();
}
/** the painted card, inside the door for a visitor; on a phone the three lines follow the form on step 1 */
function regInDoor(state, card) {
  var visitor = regIsVisitor();
  if (document.body && document.body.classList) document.body.classList.toggle('reg-visitor', visitor);
  if (!visitor) return card;
  return '<div class="reg-door">' + regBrandHtml() + '<div class="reg-side">' + card + (state.step === 'form' ? '<div class="reg-after">' + regGetsHtml() + '</div>' : '') + '</div></div>';
}
