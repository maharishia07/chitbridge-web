/**
 * shop-privacy.js — CBShopPrivacy: the SHOPPER's own privacy sheet on the storefront (shop.html), beside My orders. T3-P3-CONSENT (2026-10-14).
 *
 * What it paints is the server's answer, GET /api/privacy/me (chitbridge-api routes/privacy.js, a storefront token only): what the shop holds
 * about this person (a null is said as "Not held"), the shop's country's law in its own words (lib/privacy.lawOf — DPDP · Privacy Act · PDPL,
 * or "no pack yet"; never a national default), consent for offers per channel (the server's code picks the chip; the button that CHANGES the
 * state is the only one drawn), the requests the law gives (`law.kinds` — the server's list, never a regex), and the requests already made.
 * A yes/no is ONE POST /me/consent (the same notePref the shop's staff write through); a copy / erasure is RECORDED (POST /me/requests) and
 * answered by the shop — erasure itself only through the platform's lifecycle path, never from this sheet.
 *
 *   CBShopPrivacy.open({ api, token, host, sheet(inner), done })   api = the api base · token = the order's session (memory only) · host = the
 *   sheet's element · sheet = shop.html's shopSheet · done = its Done button markup
 *
 * ⭐ REUSE: shop.html's sheet, tokens and classes (.sg · .meta); helpers.js esc (the ONE copy — loaded by shop.html before this file). ⭐ NEW PATH: no storefront screen showed a shopper their data.
 * The server decides: may_consent / may_request carry { may, code, why } — a refused button is greyed WITH its sentence, never hidden.
 *
 * OWNS      CBShopPrivacy: open (the shopper's privacy sheet) · reload (Try again) — the one storefront screen that shows a shopper their own data
 * CALLED BY shop.html (<script src>; shopPrivacy() calls CBShopPrivacy.open, only while the order's session is held) — no other page loads it
 * FLOW      shop.html My orders → CBShopPrivacy.open → GET /api/privacy/me → the sheet → POST /me/consent · /me/requests
 * CARD      11-crm-and-marketing/consent-and-privacy-requests
 */
(function (root) {
  'use strict';
  if (root.CBShopPrivacy) return;
  var STATE = { o: null, d: null, busy: false };
  var CHANNEL_NAME = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'E-mail', phone: 'Phone', chitbridge: 'ChitBridge' };
  var ORDER = ['whatsapp', 'sms', 'email', 'phone', 'chitbridge'];
  var KIND = {
    access: 'A copy of my data',
    correct: 'Correct my data',
    erase: 'Erase my data',
    withdraw: 'Withdraw consent',
    nominate: 'Name a nominee',
    grievance: 'Raise a grievance'
  };
  var OUT = { done: 'Done', partly: 'Partly done', refused: 'Refused' };
  var WORD = {
    CONSENT: ['Yes', 'ok'],
    NO_CONSENT: ['Not asked', ''],
    CONSENT_WITHDRAWN: ['Withdrawn', 'no'],
    SAID_NO: ['No', 'no'],
    OPTED_OUT: ['Stopped', 'no'],
    LEGITIMATE_USE: ['Allowed', '']
  };
  var dayWords = function (iso) {
    if (!iso) return '';
    var date = new Date(iso);
    return isNaN(date) ? '' : CBShopTime.date(iso, { day: 'numeric', month: 'short', year: 'numeric' });
  };
  var BTN =
    'border:1px solid var(--accent,#3F66A6);border-radius:9px;padding:7px 12px;background:var(--card,#fff);color:var(--accent,#3F66A6);font-weight:700;font-size:13px;cursor:pointer';
  var OFF_STYLE =
    'border:1px solid var(--line,#e7e3d8);border-radius:9px;padding:7px 12px;background:var(--card,#fff);color:var(--ink-3,#8A8374);font-weight:700;font-size:13px;cursor:not-allowed';
  var CHIP = {
    '': 'background:var(--panel,#F3EFE6);color:var(--ink-2,#3a4048)',
    ok: 'background:var(--ok-soft,#E8F4ED);color:var(--ok-2,#0D4A2B)',
    no: 'background:var(--disp-soft,#FBEAE3);color:var(--disp,#8E3517)'
  };

  function req(method, path, body) {
    var opts = STATE.o;
    return fetch(opts.api + path, {
      method: method,
      headers: Object.assign({ Authorization: 'Bearer ' + opts.token }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    }).then(function (reply) {
      return reply.json().then(function (j) {
        return { status: reply.status, j: j || {} };
      });
    });
  }
  var head = function (t) {
    return '<div class="sg" style="font-weight:800;font-size:17px;margin-bottom:6px" data-testid="shop-priv-title">' + esc(t) + '</div>';
  };
  /** One titled section block. */
  var section = function (title, inner, testId) {
    return (
      '<div style="margin-top:14px" data-testid="' +
      testId +
      '"><div style="font-weight:700;font-size:13.5px;margin-bottom:4px">' +
      esc(title) +
      '</div>' +
      inner +
      '</div>'
    );
  };
  /** A chip showing a privacy status in words. */
  var chip = function (value, testId) {
    var word = WORD[(value || {}).code] || ['Unknown', ''];
    return (
      '<span style="display:inline-block;padding:1px 9px;border-radius:999px;font-size:12px;font-weight:700;' +
      CHIP[word[1]] +
      '" title="' +
      esc((value || {}).why || '') +
      '" data-testid="' +
      testId +
      '" data-code="' +
      esc((value || {}).code || '') +
      '">' +
      esc(word[0]) +
      '</span>'
    );
  };
  /** A small action button with its data and optional reason. */
  var btn = function (label, data, testId, reason) {
    return (
      '<button type="button" ' +
      data +
      ' data-testid="' +
      testId +
      '" style="' +
      (reason ? OFF_STYLE : BTN) +
      '"' +
      (reason ? ' disabled aria-disabled="true" title="' + esc(reason) + '"' : '') +
      '>' +
      esc(label) +
      '</button>'
    );
  };
  /** Paints an error message into the sheet. */
  var paintErr = function (msg) {
    var opts = STATE.o;
    opts.host.innerHTML = opts.sheet(
      head('Your privacy') +
        '<div class="meta" data-testid="shop-priv-err" style="color:var(--disp,#b4453f)">' +
        esc(msg) +
        '</div><div style="display:flex;gap:8px;margin-top:14px"><button data-cbsid="CMP009" type="button" onclick="CBShopPrivacy.reload()" style="' +
        BTN +
        ';flex:1">Try again</button>' +
        opts.done +
        '</div>'
    );
  };

  /** the "what the shop holds" rows: each field with its value, or "Not held" in italics */
  function heldRows(data) {
    return (data.held || [])
      .map(function (item) {
        return (
          '<div style="display:flex;gap:10px;font-size:13px;padding:3px 0;border-top:1px dashed var(--line,#e7e3d8)" data-testid="shop-priv-held-' +
          esc(item.key) +
          '"><span style="flex:0 0 42%;color:var(--ink-2,#3a4048)">' +
          esc(item.label) +
          '</span><span style="flex:1' +
          (item.value ? '' : ';color:var(--ink-2,#3a4048);font-style:italic') +
          '">' +
          esc(item.value || 'Not held') +
          '</span></div>'
        );
      })
      .join('');
  }
  /** one row per channel: its name, how the shop may market on it, and the Yes or No button (greyed with the reason when the person may not change it) */
  function offerRows(data, whyC) {
    var consentMay = (data.consent && data.consent.may) || {};
    return ORDER.map(function (item) {
      var verdict = (consentMay[item] || {}).marketing || { code: 'NO_CONSENT' };
      var badge = verdict.may
        ? btn('No', 'data-cbsid="SHP001-B28" data-priv="consent" data-ch="' + item + '" data-v="0"', 'shop-priv-no-' + item, whyC)
        : btn('Yes', 'data-cbsid="SHP001-B29" data-priv="consent" data-ch="' + item + '" data-v="1"', 'shop-priv-yes-' + item, whyC);
      return (
        '<div style="display:flex;align-items:center;gap:8px;font-size:13px;padding:4px 0;border-top:1px dashed var(--line,#e7e3d8)" data-testid="shop-priv-ch-' +
        item +
        '"><span style="flex:1">' +
        esc(CHANNEL_NAME[item]) +
        '</span>' +
        chip(verdict, 'shop-priv-chip-' + item) +
        badge +
        '</div>'
      );
    }).join('');
  }
  /** the "Ask the shop" buttons (one per request kind the law names) and the answer-within note */
  function askSection(lawBlock, whyR) {
    var kinds = (lawBlock.kinds || Object.keys(KIND)).filter(function (item) {
      return KIND[item];
    });
    var askButton =
      '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
      kinds
        .map(function (item) {
          return btn(KIND[item], 'data-cbsid="SHP001-B30" data-priv="request" data-kind="' + item + '"', 'shop-priv-ask-' + item, whyR);
        })
        .join('') +
      '</div>' +
      (whyR ? '<div class="meta" data-testid="shop-priv-ask-why">' + esc(whyR) + '</div>' : '') +
      '<div class="meta" style="margin-top:6px">' +
      esc('The shop answers within ' + (lawBlock.due_days || 30) + ' days. Erasure runs through our lifecycle path.') +
      '</div>';
    return askButton;
  }
  /** the person's earlier requests: kind, and the outcome or the due date; nothing when there are none */
  function requestRows(data) {
    var reqs = (data.requests && data.requests.requests) || [];
    var made = reqs.length
      ? reqs
          .map(function (item) {
            return (
              '<div style="display:flex;gap:8px;font-size:13px;padding:3px 0;border-top:1px dashed var(--line,#e7e3d8)" data-testid="shop-priv-req"><span style="flex:1">' +
              esc(KIND[item.kind] || item.kind) +
              '</span><span style="color:var(--ink-2,#3a4048)">' +
              esc(item.answered_at ? (OUT[item.outcome] || 'Answered') + ' · ' + dayWords(item.answered_at) : 'Due ' + dayWords(item.due_at)) +
              '</span></div>'
            );
          })
          .join('')
      : '';
    return made;
  }
  /** why the person may not do this: nothing when they may, else the server's reason (or "Not available yet.") */
  function whyNot(permission) {
    var may = permission || { may: true };
    return may.may ? '' : may.why || 'Not available yet.';
  }
  /** the line about the law that applies: its short name and consent rule, or the server's note when none is known */
  function lawWords(lawBlock) {
    return lawBlock.known ? '<b>' + esc(lawBlock.short || lawBlock.law) + '</b> · ' + esc(lawBlock.consent || '') : esc(lawBlock.note || '');
  }
  /** paint the privacy sheet: what the shop holds, the offers (consent per channel), Ask the shop, and the earlier requests */
  function paint() {
    var opts = STATE.o,
      data = STATE.d,
      lawBlock = data.law || {},
      shop = (data.shop && data.shop.name) || 'this shop';
    var lawLine = lawWords(lawBlock);
    var held = heldRows(data);
    var whyC = whyNot(data.may_consent);
    var offers = offerRows(data, whyC);
    var whyR = whyNot(data.may_request);
    var askButton = askSection(lawBlock, whyR);
    var made = requestRows(data);
    var msg = '<div class="meta" id="shop_priv_msg" role="status" data-testid="shop-priv-msg" style="min-height:1em"></div>';
    opts.host.innerHTML = opts.sheet(
      head('Your privacy') +
        '<div class="meta" data-testid="shop-priv-law">' +
        lawLine +
        '</div>' +
        section('What ' + shop + ' holds', held, 'shop-priv-held') +
        section('Offers from ' + shop, offers + (whyC ? '<div class="meta" data-testid="shop-priv-consent-why">' + esc(whyC) + '</div>' : ''), 'shop-priv-offers') +
        section('Ask the shop', askButton, 'shop-priv-ask') +
        (made ? section('Your requests', made, 'shop-priv-made') : '') +
        msg +
        '<div style="display:flex;margin-top:14px">' +
        opts.done +
        '</div>'
    );
    opts.host.onclick = onClick;
  }
  function onClick(event) {
    var node = event.target.closest && event.target.closest('[data-priv]');
    if (!node || node.disabled || STATE.busy) return;
    var action = node.getAttribute('data-priv'),
      msg = function (s) {
        var element = root.document.getElementById('shop_priv_msg');
        if (element) element.textContent = s;
      };
    STATE.busy = true;
    var prefix =
      action === 'consent'
        ? req('POST', '/api/privacy/me/consent', { channel: node.getAttribute('data-ch'), purpose: 'marketing', allowed: node.getAttribute('data-v') === '1' })
        : req('POST', '/api/privacy/me/requests', { kind: node.getAttribute('data-kind') });
    prefix.then(function (reply) {
      STATE.busy = false;
      if (reply.status === 201) {
        return load(action === 'consent' ? 'Noted.' : 'Recorded. The shop will answer.');
      }
      msg(typeof bodyWords === 'function' ? bodyWords(reply.j, 'Could not save that. Try again.') : 'Could not save that. Try again.'); /* reviews11 GF-19: the problem's own words, never raw markup or a stack */
    }).catch(function () {
      STATE.busy = false;
      msg('Network problem. Try again.');
    });
  }
  function load(note) {
    var opts = STATE.o;
    opts.host.innerHTML = opts.sheet(head('Your privacy') + '<div class="meta" data-testid="shop-priv-loading">Loading…</div>');
    return req('GET', '/api/privacy/me')
      .then(function (reply) {
        if (reply.status !== 200) return paintErr(typeof bodyWords === 'function' ? bodyWords(reply.j, 'Could not read your privacy page.') : 'Could not read your privacy page.');
        STATE.d = reply.j;
        paint();
        if (note) {
          var node = root.document.getElementById('shop_priv_msg');
          if (node) node.textContent = note;
        }
      })
      .catch(function () {
        paintErr('Network problem. Try again.');
      });
  }
  function open(o) {
    STATE.o = o;
    return load();
  }
  root.CBShopPrivacy = {
    open: open,
    reload: function () {
      return load();
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
