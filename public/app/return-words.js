/**
 * app/return-words.js — THE ONE SENTENCE for returns past their day that are not closed in the books (27 Dec 2026).
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 * OWNS      CBReturnWords.sentence(count, oldest) · .short(count, oldest) (a narrow cell) · .lateWords(days) · .state()
 * CALLED BY app/place-todolist.js (the To do row) · app/books-practice-cells.js (the firm's client list) · the Risk page (the state words)
 * FLOW      the server's count and its oldest return { form, label, days_late } ──▶ words. Nothing is counted or dated here.
 * CARD      16-finance/books-todo
 */
(function (root) {
  'use strict';
  const plain = (words) => (root.tx ? root.tx(words) : words);
  const filled = (words, values) => (root.txf ? root.txf(words, values) : plain(words).replace(/\{(\w+)\}/g, (all, key) => values[key]));
  const known = (days) => days !== null && days !== undefined && days !== '';
  /** "128 days late"; empty when the server gave no count */
  function lateWords(days) {
    if (!known(days)) return '';
    return Number(days) === 1 ? plain('1 day late') : filled('{n} days late', { n: days });
  }
  const daysWords = (days) => (Number(days) === 1 ? plain('1 day') : filled('{n} days', { n: days }));
  /** "BAS Jul 2026": the return's own form and period */
  const nameOf = (oldest) => [oldest.form, oldest.label].filter(Boolean).join(' ');
  /** "5 BAS returns not closed, oldest 128 days late"; one return: "BAS Jul 2026 not closed, 128 days late" */
  function sentence(count, oldest) {
    const late = lateWords(oldest.days_late);
    if (Number(count) > 1) {
      const values = { n: count, form: oldest.form || '', late };
      return late ? filled('{n} {form} returns not closed, oldest {late}', values) : filled('{n} {form} returns not closed', values);
    }
    const values = { name: nameOf(oldest), late };
    return late ? filled('{name} not closed, {late}', values) : filled('{name} not closed', values);
  }
  /** the narrow form: "5 returns late, oldest 128 days" · "1 return late, 128 days" */
  function short(count, oldest) {
    const many = Number(count) > 1;
    const head = many ? filled('{n} returns late', { n: count }) : plain('1 return late');
    if (!known(oldest.days_late)) return head;
    const days = daysWords(oldest.days_late);
    return head + ', ' + (many ? filled('oldest {days}', { days }) : days);
  }
  root.CBReturnWords = { sentence, short, lateWords, state: () => plain('not closed in the books') };
})(typeof window === 'undefined' ? globalThis : window);
