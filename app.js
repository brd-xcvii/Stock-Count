'use strict';
{
const $ = id => document.getElementById(id), app = $('app'), bar = $('bar');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => { s = String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s; };
const fmt = (n, d = 0) => n == null ? '–' : (+n).toLocaleString('en-AU', { maximumFractionDigits: d });
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const nice = s => new Date(+s.slice(0, 4), s.slice(5, 7) - 1, +s.slice(8, 10)).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const when = s => { const n = Engine.toDay(today()) - Engine.toDay(s); return nice(s) + (n === 0 ? ' (today)' : n === 1 ? ' (yesterday)' : n > 1 ? ` (${n} days ago)` : ''); };
const I = {
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.7l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.3 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  code: '<svg viewBox="0 0 150 88" fill="none" stroke="currentColor" stroke-linecap="square" aria-hidden="true"><path stroke-width="5" d="M3 22V3h19M128 3h19v19M147 66v19h-19M22 85H3V66"/><path stroke-width="4" d="M26 20v48M62 20v48M92 20v48M124 20v48"/><path stroke-width="8" d="M39 22v44M78 22v44M110 22v44"/><path stroke-width="2" d="M50 19v50M69 19v50M101 19v50"/></svg>'
};
let base = [], items = new Map(), recs = {}, defaults = { lead: 8, safety: 10 }, ready = true, base0 = [];
let typed = {}, pending = '', flash = '', asking = null;

// ---------- data
function rebuild() {
  items = new Map(base.map(b => [b.id, b]));
  for (const [id, r] of Object.entries(recs)) if (r.isNew && !items.has(id)) items.set(id, { id, part: r.part, desc: r.desc, bal: null, h: null, n: 0, speed: 'New' });
}
const desc = it => recs[it.id]?.desc || it.desc;
const plan = it => Engine.plan(it, recs[it.id], defaults);
function lookup(code) {
  const n = norm(code); if (!n) return null;
  for (const [id, r] of Object.entries(recs)) if (items.has(id) && (r.barcodes || []).some(b => norm(b) === n)) return items.get(id);
  for (const it of items.values()) if (norm(it.part) === n) return it;
  return null;
}
function search(q, max = 8) {
  const words = q.toUpperCase().split(/\s+/).map(w => w.replace(/[^A-Z0-9.]/g, '')).filter(Boolean); if (!words.length) return [];
  const out = [];
  for (const it of items.values()) { const hay = it.part.toUpperCase() + ' ' + norm(it.part) + ' ' + desc(it).toUpperCase(); if (words.every(w => hay.includes(w))) out.push(it); }
  return out.slice(0, max);
}
const KEY = 'stockcount.v1', failText = e => e?.name === 'QuotaExceededError' ? 'Not saved. This phone has run out of storage.' : 'Not saved. This browser is blocking storage. Turn off private browsing and try again.';
function readStore() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && typeof s.items === 'object' && s.items ? s : { items: {} }; } catch { return { items: {} }; } }
function useStore(s) {
  recs = s.items; defaults = { lead: +s.defaults?.lead || 8, safety: +(s.defaults?.safety ?? 10) }; rebuild();
}
function writeStore(s) { localStorage.setItem(KEY, JSON.stringify(s)); useStore(s); }
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a?.[k] || {}, b[k]) : b[k]; return o; };
async function saveItem(it, data) { // always starts from what is stored, so a second open tab is never overwritten
  const s = readStore(); data = { part: it.part, ...data }; if (!data.counts) data.u = Date.now();
  s.items = { ...s.items, [it.id]: merge(s.items[it.id] || {}, data) }; writeStore(s);
  navigator.storage?.persist?.().catch(() => { });
}
// Adds a backup to this phone: the newest entry wins for each item and day.
function combine(a, b) {
  const out = { ...a, items: { ...a.items } };
  for (const [id, r] of Object.entries(b.items)) {
    const m = out.items[id]; if (!m) { out.items[id] = r; continue; }
    const counts = { ...m.counts }; for (const [d, c] of Object.entries(r.counts || {})) if (!counts[d] || (c.t || 0) > (counts[d].t || 0)) counts[d] = c;
    const n = (r.u || 0) > (m.u || 0) ? { ...m, ...r } : { ...r, ...m };
    out.items[id] = { ...n, counts, barcodes: [...new Set([...(m.barcodes || []), ...(r.barcodes || [])])] };
  }
  if (b.defaults && (b.defaults.u || 0) > (a.defaults?.u || 0)) out.defaults = b.defaults;
  return out;
}
function checkBackup(b) {
  const bad = () => { throw Error('That file is not a Stock Count backup.'); };
  if (b?.app !== 'stock-count' || !b.items || typeof b.items !== 'object') bad();
  for (const [id, r] of Object.entries(b.items)) {
    if (!/^[a-z0-9-]+$/.test(id) || !r || typeof r.part !== 'string' || r.barcodes && !Array.isArray(r.barcodes)) bad();
    for (const [d, c] of Object.entries(r.counts || {})) if (!/^\d{4}-\d\d-\d\d$/.test(d) || !c || !c.x && !Number.isFinite(c.q)) bad();
  }
  return b;
}

// ---------- files in and out
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const canSend = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
function download(f) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'Saved to your downloads: ' + f.name; }
async function send(f) { try { await navigator.share({ files: [f], title: f.name }); return 'Done.'; } catch (e) { return e.name === 'AbortError' ? '' : download(f); } }
// iPhones save files through the share sheet ("Save to Files"), everything else downloads.
const give = f => isApple && canSend(f) ? send(f) : Promise.resolve(download(f));

// ---------- scanning
const scanBtn = (id, cls, text, icon = '') => `<button class="${cls}" id="${id}">${icon}${text}</button>`;
const wireScan = (id, done) => { $(id).onclick = () => Scanner.open({ title: 'Scan barcode', onCode: done }); };
function found(code) {
  const it = lookup(code); if (it) return go('item-' + it.id, true);
  pending = code; go('link', true);
}

// ---------- screens
const go = (h, force) => { if (location.hash.slice(1) === h) { if (force) show(); } else location.hash = h; };
function top(title, back, right = '') {
  bar.innerHTML = (back ? `<button class="ico" id="back" aria-label="Back">${I.back}</button>` : '') + `<b style="flex:1">${esc(title)}</b>` + right;
  if (back) $('back').onclick = () => go(back);
}
const rowsHtml = list => list.map(([it, right]) => `<button class="row" data-id="${esc(it.id)}"><b>${esc(it.part)}</b><span>${esc(desc(it))}</span><i>${esc(right ?? '')}</i></button>`).join('');
const wireRows = (el, fn) => el.querySelectorAll('.row').forEach(b => b.onclick = () => fn(items.get(b.dataset.id)));

function home() {
  top('Stock Count', '', `<button class="ico" id="cog" aria-label="Settings for all items">${I.cog}</button>`);
  $('cog').onclick = () => go('defaults');
  app.innerHTML = `<div class="stack">${scanBtn('scan', 'scan', 'Scan barcode', I.code)}
    <div><label class="f" for="q">Or type a part number or name</label><input id="q" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search"></div></div>
    <div class="list" id="hits"></div><div class="stack" style="margin-top:24px"><button id="rep">Count report and export</button><button id="lab">Part barcodes</button></div>${backupNudge()}`;
  wireScan('scan', found);
  if ($('nudge')) $('nudge').onclick = () => go('defaults');
  const q = $('q'); q.value = typed.q || '';
  const draw = () => { const l = search(q.value); $('hits').innerHTML = rowsHtml(l.map(i => [i])) || (q.value.trim().length > 1 ? '<p class="soft" style="padding:12px 2px">No match. Press Enter to add this code.</p>' : ''); wireRows($('hits'), it => go('item-' + it.id)); };
  q.oninput = () => { typed.q = q.value; draw(); };
  q.onkeydown = e => { if (e.key !== 'Enter' || !q.value.trim()) return; const v = q.value.trim(), hits = search(v); if (!lookup(v) && hits.length > 1) return q.blur(); typed.q = ''; if (!lookup(v) && hits.length === 1) go('item-' + hits[0].id); else found(v); };
  $('rep').onclick = () => go('report'); $('lab').onclick = () => go('barcodes'); draw();
  if (matchMedia('(pointer:fine)').matches) q.focus(); // USB and Bluetooth scanners type straight in
}

const WORDS = { ok: ['Enough stock', 'Minimum to keep (reorder point)'], low: ['Order now', 'Minimum to keep (reorder point)'], count: ['Count needed', 'Minimum to keep (reorder point)'], norecord: ['Count needed', 'Minimum to keep (reorder point)'], none: ['No minimum', 'No normal sales in the last two years'] };
function itemPage(it) {
  top('Item', 'home', `<button class="ico" id="cog" aria-label="Settings for this item">${I.cog}</button>`);
  $('cog').onclick = () => go('setup-' + it.id);
  app.innerHTML = `<h1 style="margin-top:4px">${esc(it.part)}</h1><p id="d" style="margin-top:6px"></p>
    <div class="hand"><div><p style="font-weight:800">Stock on hand</p><p class="small soft" id="last"></p></div><strong id="stock"></strong></div>
    <div class="min" id="min"></div>
    <div id="form" class="stack"><div><label class="f" for="qty">New count</label><input class="big" id="qty" inputmode="numeric" autocomplete="off" placeholder="0" maxlength="7"></div>
    <div id="arrbox"><label class="f" for="arr">Stock arrived since last count</label><input id="arr" inputmode="numeric" autocomplete="off" placeholder="0" maxlength="7"></div>
    <p class="note bad" id="err" role="alert" hidden></p><button class="go" id="save">Save count</button></div>
    <div id="ask"></div><div id="done" class="stack" hidden><p class="note good" role="status" id="donet"></p>${scanBtn('scan', 'go', 'Scan next item')}<button class="link" id="fix">Fix this count</button></div>`;
  const q = $('qty'), a = $('arr'); q.value = typed.qty || ''; a.value = typed.arr || '';
  for (const e of [q, a]) e.oninput = () => { e.value = e.value.replace(/\D/g, ''); typed[e.id] = e.value; $('err').hidden = true; };
  q.onkeydown = a.onkeydown = e => { if (e.key === 'Enter') $('save').click(); };
  $('save').onclick = () => trySave(it, {});
  $('fix').onclick = () => { flash = ''; const t = plan(it).last; if (t) { typed.qty = q.value = t.q; typed.arr = a.value = t.a || ''; } paint(it); q.focus(); };
  wireScan('scan', c => { flash = ''; found(c, true); });
  paint(it);
}
function prevCount(it) { return Engine.sorted(recs[it.id]?.counts).filter(c => c.d < today()).pop(); }
function paint(it) { // refreshes figures only, never the boxes being typed in
  const p = plan(it), [w, sub] = WORDS[p.status];
  $('d').textContent = desc(it); $('stock').textContent = fmt(p.stock);
  $('last').textContent = p.last ? 'Last counted ' + when(p.last.d) : it.h ? 'Last counted: Wiise Count' : 'Not counted yet';
  const thin = p.min && !p.manual && p.evidence === 'Thin' ? '<p class="small">Few past orders. Check by hand.</p>' : '';
  $('min').className = 'min s-' + p.status;
  $('min').innerHTML = `<div><b>${w}</b><p class="small">${sub}</p>${thin}</div>${p.min ? `<strong>${fmt(p.min)}</strong>` : ''}`;
  $('arrbox').hidden = !prevCount(it); $('form').hidden = !!flash || !!asking; $('done').hidden = !flash; $('donet').textContent = flash;
  $('save').disabled = !ready;
}
function ask(it, text, buttons, field) {
  asking = true; paint(it);
  $('ask').innerHTML = `<div class="ask"><p style="font-weight:800;font-size:19px">${esc(text)}</p>${field ? `<div><label class="f" for="arr2">${esc(field[0])}</label><input id="arr2" inputmode="numeric" maxlength="7" value="${esc(field[1])}"></div>` : ''}${buttons.map((b, i) => `<button data-i="${i}">${esc(b[0])}</button>`).join('')}</div>`;
  $('ask').querySelectorAll('button').forEach(b => b.onclick = () => { const extra = $('arr2')?.value.replace(/\D/g, ''); closeAsk(it); buttons[b.dataset.i][1]?.(extra); });
  $('ask').scrollIntoView({ block: 'center' });
}
function closeAsk(it) { asking = null; $('ask').innerHTML = ''; paint(it); }
async function trySave(it, opt) {
  const err = t => { $('err').textContent = t; $('err').hidden = false; };
  if ($('qty').value === '') return err('Type the number you counted.');
  const q = +$('qty').value, prev = prevCount(it), a = prev ? +($('arr').value || 0) : 0, d = today();
  let o = opt.o || 0, r = opt.r ? 1 : 0;
  if (prev && !r && !opt.sure) {
    const used = prev.q + a - q, days = Engine.toDay(d) - Engine.toDay(prev.d);
    if (used < 0) return ask(it, `That is ${fmt(-used)} more than expected. Did new stock arrive?`, [['Yes, save with this delivery', x => { typed.arr = $('arr').value = x || ''; trySave(it, {}); }], ['No, the last count was wrong', () => trySave(it, { r: 1 })], ['Go back', null]], ['How many arrived?', q - prev.q]);
    const older = { ...recs[it.id], counts: { ...recs[it.id].counts, [d]: null } }, p0 = Engine.plan(it, older, defaults);
    const usual = p0.weekly * days / 7, top = Math.max(usual, Engine.busiest(p0.days, Math.max(1, days / 7)));
    if (used >= 10 && used > 2 * top) return ask(it, `${fmt(used)} used in ${days} day${days === 1 ? '' : 's'}. Usual is about ${fmt(usual)}. Is that right?`, [['Yes, normal sales', () => trySave(it, { sure: 1 })], ['Yes, one big order', () => trySave(it, { sure: 1, o: used - Math.round(usual) })], ['No, fix the count', () => $('qty').focus()]]);
  }
  $('save').disabled = true; $('save').textContent = 'Saving…';
  try {
    await saveItem(it, { counts: { [d]: { q, a, o, r, t: Date.now() } } });
    if (cur() !== 'item-' + it.id) return;
    typed = {}; $('qty').value = $('arr').value = ''; flash = `Saved. ${fmt(q)} counted today.`; paint(it); scrollTo(0, 0);
  } catch (e) { if ($('err')) err(failText(e)); }
  finally { if ($('save')) { $('save').textContent = 'Save count'; $('save').disabled = !ready; } }
}

const field = (id, label, val, ph, hint = '') => `<div><label class="f" for="${id}">${label}</label><input id="${id}" value="${esc(val ?? '')}" placeholder="${esc(ph)}" ${id === 'desc' ? '' : 'inputmode="decimal"'} autocomplete="off">${hint ? `<p class="small soft" style="margin-top:4px">${hint}</p>` : ''}</div>`;
const readNum = (id, name, lo, hi) => { const v = $(id).value.trim().replace(',', '.'); if (v === '') return ''; if (!/^\d+(\.\d+)?$/.test(v) || +v < lo || +v > hi) throw Error(`${name} must be a number from ${lo} to ${hi}.`); return +v; };
async function submit(fn, done) {
  const b = $('save'), e = $('err'); e.hidden = true; b.disabled = true;
  try { await fn(); done(); } catch (x) { if (!e.isConnected) return; e.textContent = x instanceof Error && !x.code ? x.message : failText(x); e.hidden = false; b.disabled = false; }
}
function setup(it) {
  const r = recs[it.id] || {}, p = plan(it); top('Item settings', 'item-' + it.id);
  app.innerHTML = `<h1 style="margin-bottom:18px">${esc(it.part)}</h1><div class="stack">
    ${field('desc', 'Description', desc(it), '')}
    <div class="two">${field('lead', 'Lead time (weeks)', r.lead, defaults.lead)}${field('safety', 'Extra safety (%)', r.safety, defaults.safety)}</div>
    ${field('mn', 'Set the minimum by hand', r.min, 'Automatic: ' + fmt(p.calc), 'Leave a box empty to use the automatic value.')}
    <p class="note bad" id="err" role="alert" hidden></p><button class="go" id="save">Save settings</button></div>
    <h2>Barcodes</h2><div id="codes"></div>${scanBtn('scan', '', 'Add a barcode')}<p class="note bad" id="err2" role="alert" style="margin-top:12px" hidden></p>
    <div class="label" style="margin-top:16px">${Code128.svg(it.part)}<b>${esc(it.part)}</b></div>
    <h2>Past counts</h2><div id="past"></div>
    <h2>How the minimum is worked out</h2><dl>${[['Normal weekly demand', fmt(p.weekly, 1)], [`Expected sales in ${fmt(p.lead, 1)} weeks`, fmt(p.expected, 1)], [`Busiest ${fmt(p.lead, 1)} weeks so far`, fmt(p.busy, 1)], ['Plus extra safety', fmt(p.safety, 1) + '%'], ['Buffer inside the minimum', fmt(p.buffer, 1)], ['Minimum to keep', fmt(p.min) + (p.manual ? ' (by hand)' : '')], ['Order history to go on', p.evidence]].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
  for (const id of ['desc', 'lead', 'safety', 'mn']) { if (typed['s_' + id] != null) $(id).value = typed['s_' + id]; $(id).oninput = () => typed['s_' + id] = $(id).value; }
  $('save').disabled = !ready;
  $('save').onclick = () => submit(() => { const d = { desc: $('desc').value.trim() || it.desc, lead: readNum('lead', 'Lead time', 0.5, 104), safety: readNum('safety', 'Extra safety', 0, 300), min: readNum('mn', 'Minimum', 0, 1e6) }; return saveItem(it, d); }, () => go('item-' + it.id));
  const err2 = t => { $('err2').textContent = t; $('err2').hidden = !t; };
  const codes = () => { const l = recs[it.id]?.barcodes || []; $('codes').innerHTML = l.length ? l.map((c, i) => `<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="flex:1;overflow-wrap:anywhere">${esc(c)}</b><button style="width:auto;min-height:48px" data-i="${i}">Remove</button></div>`).join('') : '<p class="soft" style="margin-bottom:12px">The part number itself always works as a barcode.</p>';
    $('codes').querySelectorAll('button').forEach(b => b.onclick = async () => { b.disabled = true; try { await saveItem(it, { barcodes: l.filter((_, i) => i != b.dataset.i) }); if ($('codes')) codes(); } catch (e) { b.disabled = false; err2(failText(e)); } }); };
  codes(); past(it);
  wireScan('scan', async c => { const o = lookup(c); if (o) return err2(o.id === it.id ? 'That barcode already opens this item.' : `That barcode already opens ${o.part}.`); try { await addCode(it, c); err2(''); codes(); } catch (x) { err2(failText(x)); } });
}
const addCode = (it, c) => saveItem(it, { barcodes: [...(recs[it.id]?.barcodes || []), c] });

function linkPage() {
  if (!pending) return go('home'); const code = pending; top('New barcode', 'home');
  app.innerHTML = `<h1>Which item is this?</h1><p style="margin:8px 0 18px;overflow-wrap:anywhere">Barcode <b>${esc(code)}</b> is new. Choose its item once and it will open by itself next time.</p>
    <label class="f" for="q">Find the item</label><input id="q" autocomplete="off" spellcheck="false" placeholder="Part number or name"><p class="note bad" id="err" role="alert" style="margin-top:12px" hidden></p><div class="list" id="hits"></div>
    <h2>Not in the list?</h2><div class="stack" id="newform"><div><label class="f" for="np">Part number</label><input id="np" autocomplete="off" value="${esc(typed.np ?? code)}"></div><div><label class="f" for="nd">Description</label><input id="nd" autocomplete="off" value="${esc(typed.nd || '')}"></div><button id="save">Add as a new item</button></div>`;
  const q = $('q'), n = norm(code); q.value = typed.lq || '';
  const draw = () => { let l = search(q.value, 12); if (!q.value.trim()) l = [...items.values()].filter(i => norm(i.part).length > 5 && (n.includes(norm(i.part)) || n.length > 5 && norm(i.part).includes(n))).slice(0, 5); $('hits').innerHTML = rowsHtml(l.map(i => [i]));
    wireRows($('hits'), async it => { $('hits').inert = true; try { await addCode(it, code); pending = ''; go('item-' + it.id); } catch (e) { $('hits').inert = false; $('err').textContent = failText(e); $('err').hidden = false; } }); };
  q.oninput = () => { typed.lq = q.value; draw(); }; $('np').oninput = () => typed.np = $('np').value; $('nd').oninput = () => typed.nd = $('nd').value; draw();
  $('save').disabled = !ready; let id;
  $('save').onclick = () => submit(() => {
    const part = $('np').value.trim(), d = $('nd').value.trim(); if (!norm(part) || !d) throw Error('Enter a part number and a description.');
    id = part.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80); if (items.has(id) || lookup(part)) throw Error('That part number is already in the list. Search for it above.');
    return saveItem({ id, part }, { desc: d, isNew: 1, barcodes: norm(part) === n ? [] : [code] });
  }, () => { pending = ''; go('item-' + id); });
}

function past(it) {
  const el = $('past'); if (!el) return; const l = Engine.sorted(recs[it.id]?.counts).reverse();
  el.innerHTML = l.length ? l.slice(0, 20).map(c => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><span style="flex:1">${nice(c.d)}${c.a ? `<br><span class="small soft">${fmt(c.a)} arrived</span>` : ''}</span><b>${fmt(c.q)}</b><button style="width:auto;min-height:48px" data-d="${c.d}">Remove</button></div>`).join('') : '<p class="soft">No hand counts yet.</p>';
  el.querySelectorAll('button').forEach(b => b.onclick = async () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to remove'; return; }
    try { await saveItem(it, { counts: { [b.dataset.d]: { x: 1, t: Date.now() } } }); const y = scrollY; setup(it); scrollTo(0, y); } catch (e) { $('err2').textContent = failText(e); $('err2').hidden = false; }
  });
}

const META = 'stockcount.backup';
const hasCounts = () => Object.values(recs).some(r => Engine.sorted(r.counts).length);
function lastBackup() { const d = localStorage.getItem(META); return /^\d{4}-/.test(d || '') ? d : null; }
function backupNudge() {
  const d = lastBackup(); if (!hasCounts() || d && Engine.toDay(today()) - Engine.toDay(d) < 8) return '';
  return `<button class="link small" id="nudge">${d ? 'Last backup ' + esc(nice(d)) + '. Back up now' : 'Counts are only on this phone. Back them up'}</button>`;
}

function defaultsPage() {
  top('Settings', 'home'); const d0 = lastBackup();
  app.innerHTML = `<h2 style="margin-top:0">For every item</h2><p style="margin-bottom:18px">Used for every item that has no setting of its own.</p><div class="stack">${field('lead', 'Lead time (weeks)', defaults.lead, 8)}${field('safety', 'Extra safety (%)', defaults.safety, 10)}<p class="note bad" id="err" role="alert" hidden></p><button class="go" id="save">Save settings</button></div>
    <h2>Back up counts</h2><p style="margin-bottom:12px">Counts are kept on this phone only. A backup file protects them, and adds them to another phone. ${d0 ? 'Last backup: ' + esc(nice(d0)) + '.' : 'No backup yet.'}</p>
    <div class="stack"><button id="bk">Back up now</button><label class="btn" style="position:relative">Add a backup file<input type="file" id="rs" accept=".json,application/json"></label><p class="note" id="bkm" role="status" hidden></p></div>`;
  $('save').onclick = () => submit(async () => { const d = { lead: readNum('lead', 'Lead time', 0.5, 104), safety: readNum('safety', 'Extra safety', 0, 300), u: Date.now() }; if (d.lead === '' || d.safety === '') throw Error('Fill in both boxes.'); writeStore({ ...readStore(), defaults: d }); }, () => go('home'));
  const msg = t => { if ($('bkm')) { $('bkm').textContent = t; $('bkm').hidden = !t; } };
  $('bk').onclick = async () => { const t = await give(new File([JSON.stringify({ app: 'stock-count', saved: today(), ...readStore() })], `Stock Count backup ${today()}.json`, { type: 'application/json' })); if (t) try { localStorage.setItem(META, today()); } catch { } msg(t); };
  $('rs').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { let b; try { b = JSON.parse(await f.text()); } catch { throw Error('That file is not a Stock Count backup.'); } checkBackup(b); writeStore(combine(readStore(), { items: b.items, defaults: b.defaults })); msg(`Added. ${Object.values(b.items).filter(r => Engine.sorted(r.counts).length).length} counted items were in that backup.`); $('lead').value = defaults.lead; $('safety').value = defaults.safety; }
    catch (x) { msg(x.name === 'Error' ? x.message : failText(x)); }
  };
}

// ---------- report and export
const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
// One line per item counted from..to, worked out as things stood on that day.
function countLines(from, to) {
  const out = [];
  for (const it of items.values()) {
    const all = recs[it.id]?.counts, upto = Engine.sorted(all).filter(c => c.d <= to), c = upto.pop(); if (!c || c.d < from) continue;
    const prev = upto.pop(), p = Engine.plan(it, { ...recs[it.id], counts: Object.fromEntries(Object.entries(all).filter(([d]) => d <= to)) }, defaults);
    const was = prev ? prev.q : it.bal ?? null, notes = [];
    if (!prev) notes.push(it.h ? 'First hand count. Previous figure is from Wiise' : 'First count');
    if (c.r) notes.push('Previous count was marked as wrong'); if (c.o) notes.push(`Includes one big order of ${fmt(c.o)}`);
    if (p.min && !p.manual && p.evidence === 'Thin') notes.push('Few past orders. Check the reorder point by hand');
    out.push({ it, p, c, prev, was, arrived: prev ? c.a || 0 : null, change: was == null ? null : c.q - was, used: prev && !c.r ? prev.q + (c.a || 0) - c.q : null, weeks: p.weekly > 0 ? c.q / p.weekly : null, notes: notes.join('. ') });
  }
  const rank = { low: 0, count: 1, norecord: 1, ok: 2, none: 3 };
  return out.sort((a, b) => rank[a.p.status] - rank[b.p.status] || (a.p.min ? a.c.q / a.p.min : 0) - (b.p.min ? b.c.q / b.p.min : 0) || a.it.part.localeCompare(b.it.part));
}
function exportFile(lines, label, name) {
  const H = [['Part Number', 24], ['Description', 46], ['Status', 16], ['Previous count', 12], ['Previous count date', 15], ['Stock arrived', 11], ['This count', 11], ['This count date', 15], ['Change', 10], ['Used since previous count', 14], ['Normal weekly demand', 13], ['Weeks of stock left', 12], ['Reorder point', 11], ['Below reorder point by', 14], ['Lead time (weeks)', 11], ['Notes', 60]];
  const date = d => [Engine.toDay(d) + 25569, 6], n = (v, s = 4) => [v == null ? '' : +(+v).toFixed(2), s], ST = { low: ['ORDER NOW', 7], ok: ['Enough stock', 8], count: ['Count needed', 9], norecord: ['Count needed', 9], none: ['No minimum', 10] };
  const low = lines.filter(l => l.p.status === 'low').length;
  const rows = [[['Stock count: ' + label, 1]], [[`${lines.length} item${lines.length === 1 ? '' : 's'} counted. ${low} to order now.`, 0]], [], H.map(h => [h[0], 2]),
  ...lines.map(l => [[l.it.part, 3], [desc(l.it), 3], ST[l.p.status], n(l.was), l.prev ? date(l.prev.d) : [l.it.h ? 'Wiise Count' : '', 3], n(l.arrived), n(l.c.q, 11), date(l.c.d), n(l.change), n(l.used), n(l.p.weekly, 5), n(l.weeks, 5), n(l.p.min || null), n(l.p.status === 'low' ? l.p.min - l.c.q : null), n(l.p.lead, 5), [l.notes, 3]])];
  return new File([Xlsx.make('Stock count', rows, H.map(h => h[1]), 3)], name, { type: Xlsx.TYPE });
}
let period = '';
function report() {
  top('Count report', 'home'); const t = Engine.toDay(today()), days = [...new Set([...items.keys()].flatMap(id => Engine.sorted(recs[id]?.counts).map(c => c.d)))].sort().reverse();
  if (period !== 'week' && !days.includes(period)) period = today();
  const opts = [[today(), 'Today, ' + nice(today())], ['week', 'Last 7 days'], ...days.filter(d => d !== today()).map(d => [d, nice(d)])];
  const wk = period === 'week', from = wk ? iso(t - 6) : period, to = wk ? today() : period, lines = countLines(from, to);
  const low = lines.filter(x => x.p.status === 'low'), rest = lines.filter(x => x.p.status !== 'low'), label = wk ? `${nice(from)} to ${nice(to)}` : nice(period);
  const left = wk ? [...items.values()].filter(it => !lines.some(l => l.it === it)) : [];
  const line = x => `${x.it.part} | ${desc(x.it)} | previous ${fmt(x.was)} | now ${fmt(x.c.q)} | reorder point ${x.p.min ? fmt(x.p.min) : 'none'}`;
  const text = `STOCK COUNT REPORT, ${label}\n\nORDER NOW (${low.length})\n${low.map(line).join('\n') || 'None'}\n\nOTHER ITEMS COUNTED (${rest.length})\n${rest.map(line).join('\n') || 'None'}`;
  const sec = l => l.length ? `<div class="list">${rowsHtml(l.map(x => [x.it, `${fmt(x.was)} → ${fmt(x.c.q)}`]))}</div>` : '<p class="soft">None</p>';
  app.innerHTML = `<label class="f" for="per">Counts from</label><select id="per">${opts.map(([v, l]) => `<option value="${v}" ${v === period ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <h1 style="margin:22px 0 6px">${lines.length} item${lines.length === 1 ? '' : 's'} counted</h1><p class="soft" style="margin-bottom:18px">Numbers show the previous count → this count.</p>
    <div class="stack"><button class="go" id="exp" ${lines.length ? '' : 'disabled'}>Export to Excel</button><button id="snd" hidden>Email or share the file</button><button id="copy" ${lines.length ? '' : 'disabled'}>Copy report as text</button><p class="note" id="msg" role="status" hidden></p></div><textarea id="raw" aria-label="Report text" readonly hidden style="width:100%;height:200px;margin-top:12px;font:15px/1.4 inherit"></textarea>
    <h2>Order now (${low.length})</h2>${sec(low)}<h2>Other items counted (${rest.length})</h2>${sec(rest)}${wk ? `<details style="margin-top:30px"><summary style="font-weight:800;font-size:19px;min-height:44px;cursor:pointer">Not counted yet (${left.length})</summary><div class="list">${rowsHtml(left.map(i => [i]))}</div></details>` : ''}`;
  $('per').onchange = () => { period = $('per').value; report(); $('per').focus(); };
  wireRows(app, it => go('item-' + it.id));
  const make = () => exportFile(lines, label, `Stock count ${wk ? from + ' to ' + to : period}.xlsx`), msg = m => { if ($('msg')) { $('msg').textContent = m; $('msg').hidden = !m; } };
  $('exp').onclick = async () => msg(await give(make()));
  if (lines.length && !isApple && canSend(make())) { $('snd').hidden = false; $('snd').onclick = async () => msg(await send(make())); }
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(text); msg('Copied. Paste it into an email.'); } catch { $('raw').value = text; $('raw').hidden = false; $('raw').select(); } };
}

function barcodesPage() {
  top('Part barcodes', 'home'); const groups = [...new Set([...items.values()].map(i => i.group || 'Added in the app'))];
  app.innerHTML = `<div class="stack noprint"><p>Every part number is ready to scan from this screen or from a printed label.</p><div><label class="f" for="grp">Show</label><select id="grp"><option value="">All ${items.size} items</option>${groups.map(g => `<option>${esc(g)}</option>`).join('')}</select></div><div><label class="f" for="q">Find a part</label><input id="q" autocomplete="off" spellcheck="false"></div><button id="prt">Print these labels</button></div><div class="labels" id="labels"></div>`;
  const draw = () => { const g = $('grp').value, pool = $('q').value.trim() ? search($('q').value, 1e4) : [...items.values()], l = pool.filter(i => !g || (i.group || 'Added in the app') === g && true);
    $('labels').innerHTML = l.map(i => `<div class="label">${/^[ -~]+$/.test(i.part) ? Code128.svg(i.part) : ''}<b>${esc(i.part)}</b><span>${esc(desc(i))}</span></div>`).join('') || '<p class="soft">No match.</p>'; $('prt').disabled = !l.length; };
  $('grp').onchange = $('q').oninput = draw; $('prt').onclick = () => print(); draw();
}

// ---------- routing and start
const cur = () => location.hash.slice(1) || 'home';
let shown = '';
function show() {
  if (locked) return lockPage();
  const h = cur(), m = h.match(/^(item|setup)-(.+)$/), it = m && items.get(m[2]);
  if (h !== shown) { if (shown) typed = {}; flash = ''; asking = null; } shown = h;
  if (it) m[1] === 'item' ? itemPage(it) : setup(it);
  else if (h === 'link') linkPage(); else if (h === 'report') report(); else if (h === 'barcodes') barcodesPage(); else if (h === 'defaults') defaultsPage(); else home();
  scrollTo(0, 0);
}
// ---------- access code: stock and sales history is stored encrypted
const CODE = 'stockcount.code'; let locked = true, sealed = null;
const tidy = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function unlock(code) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(tidy(code)), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(sealed.salt), iterations: sealed.iterations }, raw, { name: 'AES-CBC', length: 256 }, false, ['decrypt']);
  const d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: bytes(sealed.iv) }, key, bytes(sealed.data)))); if (d.ok !== 1) throw Error();
  base = base0.map(b => ({ ...b, ...d.items[b.id] })); locked = false; useStore(readStore());
}
function lockPage() {
  top('Stock Count', '');
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  app.innerHTML = `${isApple && !installed ? '<p class="note" style="margin-bottom:20px"><b>On iPhone, do this first:</b> tap Share, then Add to Home Screen, and open Stock Count from its new icon. Counts saved in Safari itself can be erased.</p>' : ''}<h1>Enter the access code</h1><p style="margin:8px 0 18px">You only do this once on each phone.</p>
    <div class="stack"><div><label class="f" for="code">Access code</label><input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div><p class="note bad" id="err" role="alert" hidden></p><button class="go" id="save">Open Stock Count</button></div>`;
  $('code').onkeydown = e => { if (e.key === 'Enter') $('save').click(); };
  $('save').onclick = async () => { const b = $('save'), c = $('code').value; $('err').hidden = true; b.disabled = true; b.textContent = 'Opening…';
    try { await unlock(c); try { localStorage.setItem(CODE, tidy(c)); } catch { } show(); } catch { b.disabled = false; b.textContent = 'Open Stock Count'; $('err').textContent = 'That code is not right. Check it and try again.'; $('err').hidden = false; } };
}
async function start() {
  try { const get = async f => { const r = await fetch(f); if (!r.ok) throw Error(); return r.json(); }; [base0, sealed] = await Promise.all([get('items.json'), get('history.json')]); }
  catch { app.innerHTML = '<p class="note bad">The item list did not load. Check your connection and reopen the app.</p>'; return; }
  let c = null; try { c = localStorage.getItem(CODE); } catch { }
  if (c) try { await unlock(c); } catch { }
  show(); addEventListener('hashchange', show); Scanner.preload();
  addEventListener('storage', e => { if (e.key !== KEY || locked) return; useStore(readStore()); const it = cur().startsWith('item-') && items.get(cur().slice(5)); if (it && $('min')) paint(it); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
start();

}
