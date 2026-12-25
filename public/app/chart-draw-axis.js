/* app/chart-draw-axis.js — CBDraw part: the value axis of a month chart — where it starts, where it ends and its round steps (25 Dec 2026).
 * OWNS      CBDraw.axis.scale(values, fromZero) → { low, high, step, ticks } in the values' own minor units · CBDraw.axis.labels(ticks, short) → one text for each tick, no two neighbours alike
 * ID        CHS009
 * OWNER     cb-ux-locale
 * RISK      ui (screen only; picks the ends and steps of a scale, adds no money)
 * CARD      26-reporting-mis-and-bi/charts
 * CALLED BY nothing yet: the month chart views are to read it; loaded after chart-draw-views.js
 * FLOW      a chart's values ──▶ scale ──▶ low, high, ticks
 *
 * Athi, 25 Dec: "also the chart hangs on the middle, there is no x / y bar 0 line?" · "it has to be a chart form with amounts in it" · "we don;t need to start from zero" ·
 * "depends on the size of the money, starting point can vary" · "here it can start from 50K, closest to the chart begining".
 * The rule: the step is 1, 2 or 5 times a power of ten, chosen from the spread so that there are about 4 to 6 lines. A line chart starts at the nearest multiple of the step below the lowest value
 * (one step lower when the lowest lies exactly on it, so no point sits on the floor), never below zero when every value is above it; where values cross or come near zero, zero is on the axis.
 * Columns and bars always start from zero (their length is the amount). Values all equal: a step above and below. Charts side by side that are compared are handed one list of values, so they share a scale.
 */
'use strict';
(function (root) {
  var INTERVALS = 5, NO_SPREAD = 100; /* about 4 to 6 lines; the step where there is nothing to measure it from (one unit of a two-decimal currency) */
  /** the first of 1, 2, 5 times a power of ten that is not under the size asked, never under one minor unit */
  function roundStep(size) {
    var unit = Math.pow(10, Math.floor(Math.log10(Math.max(size, 1))));
    return [1, 2, 5, 10].map(function (times) { return times * unit; }).filter(function (step) { return step >= size; })[0] || unit;
  }
  /** every line's value, from the low end to the high end; counted in steps, so no error piles up */
  function ticksOf(low, high, step) {
    var ticks = [];
    for (var at = 0; low + at * step <= high; at++) ticks.push(low + at * step); /* sum-ok: the places of the axis lines, no money total */
    return ticks;
  }
  function axisOf(low, high, step) {
    return { low: low, high: high, step: step, ticks: ticksOf(low, high, step) };
  }
  /** one figure, or the same figure everywhere: a step above and below it */
  function flat(value) {
    var step = value ? roundStep(Math.abs(value) / 10) : NO_SPREAD;
    var low = Math.floor((value - step) / step) * step;
    return axisOf(value > 0 ? Math.max(0, low) : low, Math.ceil((value + step) / step) * step, step);
  }
  /** columns and bars: from zero, up to the round step over the highest and down to the one under the lowest */
  function fromZeroScale(lowest, highest) {
    var low = Math.min(0, lowest), high = Math.max(0, highest), step = high > low ? roundStep((high - low) / INTERVALS) : NO_SPREAD;
    return axisOf(Math.floor(low / step) * step, high > low ? Math.ceil(high / step) * step : step, step);
  }
  function lineScale(lowest, highest) {
    var step = roundStep((highest - lowest) / INTERVALS), low = Math.floor(lowest / step) * step;
    if (low === lowest) low -= step;
    if (lowest >= 0 && low <= step) low = 0; /* zero is near: it goes on the axis (and nothing above zero takes the scale below it) */
    return axisOf(low, Math.ceil(highest / step) * step, step);
  }
  /** values = the chart's figures in minor units (null = a month with none); fromZero = columns or bars */
  function scale(values, fromZero) {
    var kept = (values || []).filter(function (value) { return value !== null && value !== undefined && isFinite(value); }).map(Number);
    if (!kept.length) return null;
    var lowest = Math.min.apply(null, kept), highest = Math.max.apply(null, kept);
    if (fromZero) return fromZeroScale(lowest, highest);
    return lowest === highest ? flat(lowest) : lineScale(lowest, highest);
  }
  /** short(minor, places) = the caller's short money text; a decimal more until no two neighbouring labels read the same */
  function labels(ticks, short) {
    var places = 1, texts;
    do {
      places += 1;
      texts = ticks.map(function (tick) { return short(tick, places); });
    } while (places < 6 && texts.some(function (text, at) { return text === texts[at + 1]; }));
    return texts;
  }
  root.CBDraw = root.CBDraw || {};
  root.CBDraw.axis = { scale: scale, labels: labels };
})(typeof window !== 'undefined' ? window : globalThis);
