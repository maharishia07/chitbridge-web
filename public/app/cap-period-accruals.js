/* app/cap-period-accruals.js — CB ACCOUNTS › Month & year end › Accruals & recurring. Split out of cap-period.js, code moved verbatim.
 * OWNS      the Accruals & recurring tab: the accrual rows and their reversal (peAccrualsView · peAccrBody · peAccrList · peAccrForm · peAccrSave · peAccrRev) and the recurring entries (peRec*), with PE_ACCR
 * CALLED BY public/accounts.html (script tag, after cap-period.js); accounts.html opens peAccrualsView from its Month & year end tab table
 * FLOW      Accruals tab → peAccrualsView → peAccrTab (Accruals | Recurring) → peAccrBody / peRecBody → the server's lists → a form → POST → the list paints again
 * CARD      14-accounting/periods-month-lock-year-close
 */
'use strict';
/* ═══ 3 · ACCRUALS & RECURRING ═════════════════════════════════════════════════════════════════════════════════════════
   Repeating entries: CRUD /recurring, post or skip a due one. Accruals: POST /accruals (comes back on the first day of the next month), POST /accruals/:ref/reverse.
   There is no list of accruals on the API yet: the page shows the ones that are DUE to turn back (the To-do feed's own list) and the ones made in this visit. */
/** the sentence a seat that may not close sees where the Close card would be (ACC-229, FW5-06): ONE helper, the only place the words are typed. WHO may act comes from the may answer (a refusal, or its own waiting / could-not-check words), the tax name from the pack, so the sentence and the greyed button cannot disagree */
/** the pack's own tax word (GST · VAT · Tax) from the one reader packWord; no tax name is typed in this file */
const peTaxWord = () => (typeof packWord === 'function' && packWord('taxName')) || tx('Tax');
const PE_CLOSE_KEY = 'POST /gst/close';
const peOwnerOnlyCloses = () => {
  const may = CBMay.of(PE_CLOSE_KEY);
  return may.ok ? '' : [CBMay.WAITING, CBMay.FAILED].includes(may.why) ? tx(may.why) : txf('Only the owner closes and pays {name}', { name: peTaxWord() });
};
const PE_FREQ = [
  ['monthly', 'Every month'],
  ['quarterly', 'Every 3 months'],
  ['yearly', 'Every year']
];
const PE_ACCR = [
  ['outstanding', 'Owed, not yet paid'],
  ['prepaid', 'Paid in advance'],
  ['accrued_income', 'Earned, not yet received'],
  ['income_in_advance', 'Received in advance']
];
/** the Repeating / Accruals page: the owner's two tabs (a seat that may not is told why), then the tab the person was on */
async function peAccrualsView(body) {
  const refused = await CBMay.gate('accruals', 'GET /recurring', tx('Only the owner sees repeating entries and accruals')); if (refused) {
    body.innerHTML = peNoOwner(refused);
    return;
  }
  body.innerHTML =
    '<div class="tabs" role="group">' +
    [
      ['rec', 'Repeating'],
      ['acc', 'Accruals']
    ]
      .map(
        (item) =>
          '<button data-cbsid="BKS016-B04" type="button" class="pe-tab" data-testid="pr-tab-' +
          item[0] +
          '" aria-pressed="' +
          (periodState.tab === item[0]) +
          '" onclick="peAccrTab(\'' +
          item[0] +
          '\')">' +
          esc(tx(item[1])) +
          '</button>'
      )
      .join('') +
    '</div>' +
    '<div id="pr_body"></div>';
  peAccrPaint();
}
function peAccrTab(t) {
  periodState.tab = t;
  document
    .querySelectorAll('[data-testid^="pr-tab-"]')
    .forEach((item) => item.setAttribute('aria-pressed', String(item.getAttribute('data-testid') === 'pr-tab-' + t)));
  peAccrPaint();
}
function peAccrPaint() {
  const b = peEl('pr_body');
  if (!b) return;
  if (periodState.tab === 'acc') peAccrBody(b);
  else peRecBody(b);
}

async function peEntryKinds() {
  if (periodState.kinds) return periodState.kinds;
  const reply = await api('booksEvents');
  const picks = (reply && reply.picks) || {};
  periodState.picks = picks;
  periodState.kinds = ((reply && reply.events) || []).filter((e) => e.preview !== false && !e.route && e.kind !== 'journal' && (e.fields || []).length);
  return periodState.kinds;
}
/** the form fields the server lists for one repeating-entry kind */
function peKindFields(kind) {
  const kindRow = (periodState.kinds || []).filter((e) => e.kind === kind)[0];
  if (!kindRow) return '';
  return (kindRow.fields || [])
    .map((item) => (typeof item === 'string' ? { key: item, kind: item } : item))
    .filter((item) => item.key !== 'date')
    .map((item) => {
      const id = 'prf_' + item.key,
        labelText =
          item.label ||
          { class: 'What for', paid_from: 'Paid from', into: 'Came into', from: 'Taken from', to: 'Put into', amount: 'How much', narration: 'Note' }[
            item.key
          ] ||
          item.key;
      if (item.kind === 'amount') return peField(id, labelText, peAmt(id));
      if (item.kind === 'pick') {
        const opts = item.pick === 'mode' ? peModeList() : ((periodState.picks || {})[item.pick] || []).map((entry) => [entry.role || entry.code, entry.name]);
        return peField(id, labelText, peSel(id, [['', 'Choose…']].concat(opts), ''));
      }
      return peField(id, labelText, peInput(id, '', ''));
    })
    .join('');
}
function peRecKind() {
  const k = peVal('pr_kind');
  const box = peEl('pr_kfields');
  if (box) box.innerHTML = k ? peKindFields(k) : '';
}
async function peRecBody(node) {
  node.innerHTML =
    '<div class="supacts pe-bar">' +
    peBtn('pr-add-open', '＋ New repeating entry', 'peRecForm()', undefined, 'POST /recurring') +
    '</div><div id="pr_form" class="pe-slot"></div><div id="pr_out" class="pe-slot"></div><div id="bkl_rec" data-testid="recurring-list"></div>';
  await peRecList();
}
/** a list column that paints HTML and sorts on its own key */
function peColumn(key, label, prio, w, cell) {
  return { key: key, label: label, prio: prio, sort: key, w: w, html: true, cell: cell };
}
/** the repeating-entries list columns: name (with Stopped), next (with Due), how often, what, posts */
function peRecColumns(isDue) {
  return [
    peColumn('name', tx('Name'), 1, 230, (t) => esc(t.name) + (t.active ? '' : ' <span class="optchip">' + esc(tx('Stopped')) + '</span>')),
    peColumn('next', tx('Next'), 2, 190, (t) =>
      t.next_on
        ? esc(bkDate(t.next_on)) +
          (isDue(t) ? ' <span class="optchip" data-testid="rec-due-' + esc(t.recurring_id) + '">' + esc(tx('Due')) + '</span>' : '')
        : '—'
    ),
    peColumn('freq', tx('How often'), 3, 160, (t) => esc(tx((PE_FREQ.filter((item) => item[0] === t.frequency)[0] || [0, t.frequency])[1]))),
    peColumn('what', tx('What'), 4, 170, (t) => esc(tx(((t.event || {}).kind || (t.event || {}).type || '').replace(/_/g, ' ')))),
    peColumn('auto', tx('Posts'), 5, 160, (t) => esc(tx(t.auto ? 'By itself' : 'When I accept')))
  ];
}
/** the recurring entries as a list: every page read, then each row with its next date and its due mark */
async function peRecList() {
  const host = peEl('bkl_rec');
  if (!host) return;
  try {
    periodState.rec = peList(await CBPageMore.readAllPages(function (next, limit) { return api('perRecList', { query: { page: next || 1, limit: limit } }); }, 'recurring'), 'recurring'); /* PG-3: a page at a time, following `next` while `more` */
  } catch (e) {
    const words = peWhy(e, tx('Could not be read'));
    host.innerHTML = '<div class="' + (words.calm ? 'pe-calm' : 'pe-bad') + '" data-testid="pe-refused">' + (words.calm ? '⏳ ' : '') + esc(words.text) + '</div>';
    return;
  }
  const today = peYmd(new Date()),
    isDue = (t) => t.active && t.next_on && t.next_on <= today;
  CBList.reset && CBList.reset('recurring');
  CBList.mount(host, {
    key: 'recurring',
    t: tx,
    rows: () => periodState.rec,
    id: (t) => t.recurring_id,
    rowTid: (t) => 'rec-' + t.recurring_id,
    head: () => ({ notices: periodState.rec.filter(isDue).length ? [{ cls: 'warn', tid: 'pr-due', text: txf('{n} due', { n: periodState.rec.filter(isDue).length }) }] : [] }),
    defaultCols: 'top3', columns: peRecColumns(isDue),
    search: (t) => [t.name, t.frequency, t.next_on, (t.event || {}).kind].join(' '),
    sorts: [
      { key: 'next', label: tx('Next due'), cmp: (a, b) => String(a.next_on).localeCompare(String(b.next_on)) },
      { key: 'name', label: tx('Name'), cmp: (a, b) => String(a.name).localeCompare(String(b.name)) },
      { key: 'freq', label: tx('How often'), cmp: (a, b) => String(a.frequency).localeCompare(String(b.frequency)) }
    ],
    actions: [
      { id: 'post', icon: '✓', label: 'Post it', tid: 'rec-post', when: (t) => isDue(t) && CBMay.of('POST /recurring/:id/post').ok, run: (t) => peRecDo('perRecPost', t, 'Posted') },
      { id: 'skip', icon: '⤼', label: 'Skip this one', tid: 'rec-skip', when: (t) => isDue(t) && CBMay.of('POST /recurring/:id/skip').ok, run: (t) => peRecDo('perRecSkip', t, 'Skipped') },
      { id: 'auto', icon: '⚙', label: 'Post by itself / ask me', tid: 'rec-auto', when: (t) => t.active, run: (t) => peRecAuto(t) },
      { id: 'stop', icon: '■', label: 'Stop it', tid: 'rec-stop', when: (t) => t.active, run: (t) => peRecStop(t) }
    ],
    empty: { title: tx('No repeating entries yet') }
  });
}
/** Runs one repeating entry now, once. */
async function peRecDo(key, recurring, word) {
  await bkOnce('pe-rec-' + key + recurring.recurring_id, null, async () => {
    try {
      const r = (await api(key, { params: { id: recurring.recurring_id }, body: {} })) || {};
      const no = r.posted && (r.posted.entry_no || r.posted.no);
      peOk('pr_out', esc(tx(word)) + (no ? ' · ' + esc(no) : '') + ' — ' + esc(recurring.name));
      peRecList();
    } catch (e) {
      peBad('pr_out', e);
    }
  });
}
/** Switches a repeating entry to automatic, once. */
async function peRecAuto(recurring) {
  await bkOnce('pe-rec-auto' + recurring.recurring_id, null, async () => {
    try {
      await api('perRecPatch', { params: { id: recurring.recurring_id }, body: { auto: !recurring.auto } });
      peOk('pr_out', esc(tx(!recurring.auto ? 'It will post by itself' : 'It will ask you each time')));
      peRecList();
    } catch (e) {
      peBad('pr_out', e);
    }
  });
}
/** Asks, then stops a repeating entry. */
function peRecStop(recurring) {
  confirmAsk(
    tx('Stop this repeating entry?'),
    esc(txf('{n} stops. What it already posted stays.', { n: recurring.name })),
    tx('Stop it'),
    async () => {
      try {
        await api('perRecStop', { params: { id: recurring.recurring_id } });
        peOk('pr_out', esc(txf('{n} stopped', { n: recurring.name })));
        peRecList();
      } catch (e) {
        peBad('pr_out', e);
      }
    },
    true
  );
}
/** Opens the form for a new repeating entry. */
async function peRecForm() {
  try {
    await peEntryKinds();
  } catch (e) {
    return peBad('pr_out', e);
  }
  periodState.ref.rec = periodState.ref.rec || bkRef();
  peEl('pr_form').innerHTML =
    '<div class="pe-card" data-testid="pr-form"><div class="pe-form">' +
    peField('pr_name', 'Name', peInput('pr_name', '', tx('e.g. Shop rent'))) +
    peField(
      'pr_kind',
      'What happens',
      peSel('pr_kind', [['', 'Choose…']].concat(periodState.kinds.map((e) => [e.kind, e.words || e.kind])), '', ' onchange="peRecKind()"')
    ) +
    '<div id="pr_kfields" class="pe-sub-form"></div>' +
    peField('pr_freq', 'How often', peSel('pr_freq', PE_FREQ, 'monthly')) +
    peField('pr_next', 'First one on', peInput('pr_next', peYmd(new Date()), '', 'date')) +
    peField('pr_end', 'Last one on (optional)', peInput('pr_end', '', '', 'date')) +
    peField(
      'pr_auto',
      'Posts',
      peSel(
        'pr_auto',
        [
          ['0', 'When I accept'],
          ['1', 'By itself']
        ],
        '0'
      )
    ) +
    '</div><div class="supacts">' +
    peBtn('pr-save', 'Save', 'peRecSave(this)', undefined, 'POST /recurring') +
    peBtn('pr-cancel', 'Cancel', "peEl('pr_form').innerHTML=''", '', '-') +
    '</div><div id="pr_fout" class="pe-slot"></div></div>';
}
/** The entry a repeating entry posts each time, read from the form's fields of that kind; a refusal in words when an amount is not a number. */
function peRecEntryOf(kind) {
  const entryBody = { kind };
  const fields = ((periodState.kinds || []).filter((e) => e.kind === kind)[0] || {}).fields || [];
  for (const f0 of fields) {
    const field = typeof f0 === 'string' ? { key: f0, kind: f0 } : f0;
    if (field.key === 'date') continue;
    const value = peVal('prf_' + field.key);
    if (!value) continue;
    if (field.kind === 'amount') {
      const minor = bkMoneyMinor(value);
      if (isNaN(minor)) return { refusal: tx('The amount must be a number.') };
      entryBody.amount_minor = minor;
    } else entryBody[field.key] = value;
  }
  return { entryBody };
}
/** Checks and saves a new repeating entry. */
async function peRecSave(btn) {
  const kind = peVal('pr_kind');
  if (!peVal('pr_name') || !kind) return peBad('pr_fout', tx('Name it and say what happens each time.'));
  const { entryBody, refusal } = peRecEntryOf(kind);
  if (refusal) return peBad('pr_fout', refusal);
  const body = { name: peVal('pr_name'), event: entryBody, frequency: peVal('pr_freq'), next_on: peVal('pr_next'), auto: peVal('pr_auto') === '1' };
  if (peVal('pr_end')) body.end_on = peVal('pr_end');
  await bkOnce('pe-rec-add', btn, async () => {
    try {
      await api('perRecAdd', { body });
      periodState.ref.rec = null;
      peEl('pr_form').innerHTML = '';
      peOk('pr_out', esc(txf('{n} saved', { n: body.name })));
      peRecList();
    } catch (e) {
      peBad('pr_fout', e);
    }
  });
}

/* accruals */
async function peAccrBody(node) {
  node.innerHTML =
    '<div class="supacts pe-bar">' +
    peBtn('pc-add-open', '＋ New accrual', 'peAccrForm()', undefined, 'POST /accruals') +
    '</div><div id="pc_form" class="pe-slot"></div><div id="pc_out" class="pe-slot"></div><div id="bkl_accr" data-testid="accruals-list"></div>';
  let list = [],
    readFailed = null;
  try {
    const todo = peList(await api('booksTodo'), 'items').filter((item) => item.kind === 'accrual_reversals_due')[0];
    list = (todo && todo.items) || [];
  } catch (failure) {
    readFailed = failure; /* a failed read never says "nothing due" (EL-12 M8): the page says it could not read */
    cbRefusalSaid(failure, tx('Could not read what is due to turn back. Try again.')); /* the line peBad paints below carries the api's code */
    if (typeof cbQuiet === 'function') cbQuiet('period:accruals-todo', failure);
  }
  const seen = {};
  periodState.accr.forEach((item) => {
    seen[item.ref] = 1;
  });
  periodState.accrDue = list.map((item) => ({ ref: item.ref, kind: '', reverses_on: item.due, posted_on: item.posted_on, due: true }));
  periodState.accrDue.forEach((item) => {
    if (seen[item.ref]) {
      const m = periodState.accr.filter((a) => a.ref === item.ref)[0];
      m.due = true;
    }
  });
  peAccrList();
  if (readFailed) peBad('pc_out', readFailed, tx('Could not read what is due to turn back. Try again.'));
}
const peAccrRows = () => periodState.accr.concat((periodState.accrDue || []).filter((item) => !periodState.accr.some((a) => a.ref === item.ref)));
/** the accruals list columns: reference, kind, when it turns back (with Due or Turned back), entry number */
function peAccrColumns(isDue) {
  return [
    peColumn('ref', tx('Reference'), 1, 200, (a) => '<span class="mono">' + esc(a.ref) + '</span>'),
    peColumn('kind', tx('Kind'), 3, 220, (a) => (a.kind ? esc(tx((PE_ACCR.filter((item) => item[0] === a.kind)[0] || [0, a.kind])[1])) : '—')),
    peColumn('back', tx('Turns back on'), 2, 190, (a) =>
      esc(bkDate(a.reverses_on)) +
      (a.reversed
        ? ' <span class="optchip">' + esc(tx('Turned back')) + '</span>'
        : isDue(a)
          ? ' <span class="optchip" data-testid="accr-due-' + esc(a.ref) + '">' + esc(tx('Due')) + '</span>'
          : '')
    ),
    peColumn('no', tx('Entry'), 4, 150, (a) => (a.entry_no ? '<span class="mono">' + esc(a.entry_no) + '</span>' : '—'))
  ];
}
/** the accruals list header: how many reversals are due, as a warning notice */
function peAccrHead(isDue) {
  return () => ({
    notices: peAccrRows().filter(isDue).length
      ? [{ cls: 'warn', tid: 'pc-due', text: txf('{n} due to turn back', { n: peAccrRows().filter(isDue).length }) }]
      : []
  });
}
/** Paints the accruals list with the due reversals marked. */
function peAccrList() {
  const host = peEl('bkl_accr');
  if (!host) return;
  const today = peYmd(new Date()),
    isDue = (a) => a.reverses_on && a.reverses_on <= today && !a.reversed;
  CBList.reset && CBList.reset('accruals');
  CBList.mount(host, {
    key: 'accruals',
    t: tx,
    rows: peAccrRows,
    id: (a) => a.ref,
    rowTid: (a) => 'accr-' + a.ref,
    head: peAccrHead(isDue),
    defaultCols: 'top3', columns: peAccrColumns(isDue),
    search: (a) => [a.ref, a.kind, a.entry_no].join(' '),
    sorts: [
      { key: 'back', label: tx('Turns back on'), cmp: (a, b) => String(a.reverses_on).localeCompare(String(b.reverses_on)) },
      { key: 'ref', label: tx('Reference'), cmp: (a, b) => String(a.ref).localeCompare(String(b.ref)) }
    ],
    actions: [{ id: 'rev', icon: '↩', label: 'Turn it back now', tid: 'accr-reverse', when: (a) => isDue(a) && CBMay.of('POST /accruals/:ref/reverse').ok, run: (a) => peAccrRev(a) }],
    empty: { title: tx('Nothing due to turn back') }
  });
}
/** Opens the form for a new accrual. */
async function peAccrForm() {
  try {
    await peEntryKinds();
  } catch (e) {
    return peBad('pc_out', e);
  }
  periodState.ref.accr = periodState.ref.accr || bkRef();
  const classes = ((periodState.picks || {}).expense_class || [])
    .map((item) => [item.code || item.role, item.name])
    .concat(((periodState.picks || {}).income_class || []).map((item) => [item.code || item.role, item.name]));
  peEl('pc_form').innerHTML =
    '<div class="pe-card" data-testid="pc-form"><div class="pe-form">' +
    peField('pc_ref', 'Reference', peInput('pc_ref', '', tx('e.g. ELEC-2026-09'))) +
    peField('pc_kind', 'Kind', peSel('pc_kind', PE_ACCR, 'outstanding')) +
    peField('pc_class', 'Which expense or income', peSel('pc_class', [['', 'Choose…']].concat(classes), '')) +
    peField('pc_amt', 'How much', peAmt('pc_amt')) +
    peField('pc_date', 'At month end', peInput('pc_date', peMonthEnd(1), '', 'date')) +
    '</div><div class="supacts">' +
    peBtn('pc-save', 'Save', 'peAccrSave(this)', undefined, 'POST /accruals') +
    peBtn('pc-cancel', 'Cancel', "peEl('pc_form').innerHTML=''", '', '-') +
    '</div><div id="pc_fout" class="pe-slot"></div></div>';
}
/** Checks and saves a new accrual. */
async function peAccrSave(btn) {
  const minor = bkMoneyMinor(peVal('pc_amt'));
  if (!peVal('pc_ref') || !peVal('pc_class') || isNaN(minor)) return peBad('pc_fout', tx('Give it a reference, pick the expense or income, and say how much.'));
  const body = { ref: peVal('pc_ref'), kind: peVal('pc_kind'), class: peVal('pc_class'), amount_minor: minor, date: peVal('pc_date'), client_ref: periodState.ref.accr };
  await bkOnce('pe-accr', btn, async () => {
    try {
      const reply = (await api('perAccrue', { body })) || {};
      periodState.ref.accr = null;
      peEl('pc_form').innerHTML = '';
      periodState.accr = periodState.accr.filter((item) => item.ref !== body.ref).concat([{ ref: body.ref, kind: body.kind, reverses_on: reply.reverses_on, entry_no: reply.entry_no }]);
      peOk('pc_out', esc(txf('Saved · {no} · turns back on {d}', { no: reply.entry_no || '', d: bkDate(reply.reverses_on) })));
      peAccrList();
    } catch (e) {
      peBad('pc_fout', e);
    }
  });
}
/** Reverses one accrual, once. */
async function peAccrRev(accrual) {
  await bkOnce('pe-accr-rev' + accrual.ref, null, async () => {
    try {
      const reply = (await api('perAccrueRev', { params: { ref: accrual.ref }, body: { client_ref: 'accr-rev-' + accrual.ref } })) || {};
      periodState.accr.forEach((x) => {
        if (x.ref === accrual.ref) x.reversed = true;
      });
      periodState.accrDue = (periodState.accrDue || []).filter((x) => x.ref !== accrual.ref);
      peOk('pc_out', esc(txf('Turned back · {no}', { no: reply.entry_no || '' })));
      peAccrList();
    } catch (e) {
      peBad('pc_out', e);
    }
  });
}
