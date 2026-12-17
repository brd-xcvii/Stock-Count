/* Buffer Planner engine. Same rules as the "Buffer Planner" sheet:
   normal weekly demand = last 365 days of normal sales / 52
   busiest spell        = most sold in any run of (lead time) weeks in the last 730 days
   reorder point        = busiest spell x (1 + extra safety %), rounded up
   Hand counts extend the sales history: used = last count + arrived - new count - one-off orders. */
(function (root) {
  const DAY = 864e5;
  const toDay = s => Math.round(Date.UTC(+s.slice(0, 4), s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY);

  // counts: {'2026-12-24': {q: counted, a: arrived, o: one-off units, r: 1 if the count before was wrong, x: 1 if removed}}
  const sorted = counts => Object.keys(counts || {}).filter(d => counts[d] && !counts[d].x).sort().map(d => Object.assign({ d }, counts[d]));

  // Daily normal usage, oldest first. hist is null for an item with no Wiise history.
  function timeline(hist, counts) {
    let days = [];
    if (hist) { days = new Array(730).fill(0); for (const [i, v] of hist) days[i] += v; }
    const c = sorted(counts);
    for (let i = 1; i < c.length; i++) {
      if (c[i].r) continue; // the earlier count was wrong, so nothing can be learned from this gap
      const n = toDay(c[i].d) - toDay(c[i - 1].d);
      const used = Math.max(0, c[i - 1].q + (c[i].a || 0) - c[i].q - (c[i].o || 0));
      for (let k = 0; k < n; k++) days.push(used / n);
    }
    return days.slice(-730);
  }

  function weekly(days) {
    if (days.length < 7) return 0;
    const w = days.slice(-365), sum = w.reduce((a, b) => a + b, 0);
    return Math.max(0, w.length >= 365 ? sum / 52 : sum * 7 / w.length);
  }

  function busiest(days, weeks) {
    const L = Math.min(26, Math.max(1, Math.ceil(weeks))), cs = [0];
    for (const v of days) cs.push(cs[cs.length - 1] + v);
    let best = 0;
    for (let l = 1; l <= L; l++) {
      const span = 7 * l;
      for (let i = 0; i + span < cs.length; i++) best = Math.max(best, cs[i + span] - cs[i]);
    }
    if (days.length < 7 * L) best = Math.max(best, weekly(days) * L); // new item, short history
    return best * Math.max(1, weeks / 26);
  }

  function plan(item, rec, defaults) {
    rec = rec || {};
    const num = v => v !== '' && v != null && isFinite(v);
    const lead = num(rec.lead) ? +rec.lead : defaults.lead, safety = num(rec.safety) ? +rec.safety : defaults.safety;
    const days = timeline(item.h, rec.counts), wk = weekly(days), busy = busiest(days, lead);
    const calc = Math.ceil(+(busy * (1 + safety / 100)).toFixed(6)), manual = num(rec.min);
    const min = manual ? +rec.min : calc, c = sorted(rec.counts), last = c[c.length - 1];
    const stock = last ? last.q : item.bal;
    const status = !min ? 'none' : stock == null ? 'norecord' : stock < 0 ? 'count' : stock <= min ? 'low' : 'ok';
    const orders = item.n || 0;
    return {
      lead, safety, weekly: wk, busy, expected: wk * lead, min, calc, manual, buffer: Math.max(0, min - wk * lead),
      stock, last, status, days, evidence: orders >= 24 ? 'Good' : orders >= 12 ? 'Fair' : 'Thin'
    };
  }

  root.Engine = { plan, timeline, weekly, busiest, sorted, toDay };
})(typeof window === 'undefined' ? globalThis : window);
