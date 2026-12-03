import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre v6 mencari worker relatif ke file-nya sendiri; setelah dibundel Vite path itu hilang, jadi worker dibundel terpisah.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
maplibregl.setWorkerUrl(workerUrl);
import { APP } from '../config';
import { searchPlaces, reverseArea, nearbyPOI, travelMatrix, kmBetween } from '../lib/osm.js';
import { centroid, candidates, evaluate, fairScore } from '../lib/midpoint.js';

/* ---------- konstanta ---------- */
const COLORS = ['#6470e2', '#e0567a', '#e07b00', '#11865a', '#0e7490', '#b45309', '#8a4fd8', '#be185d'];
const MODES = { motor: 'Motor', mobil: 'Mobil', umum: 'Umum' };
const CATS = {
  kafe: { l: 'Kafe', inc: ['osm.amenity.cafe'] },
  makan: { l: 'Makan', inc: ['osm.amenity.restaurant', 'osm.amenity.fast_food', 'osm.amenity.food_court'] },
  buku: { l: 'Toko buku', inc: ['osm.shop.books', 'osm.amenity.library'] },
  kerja: { l: 'Coworking', inc: ['osm.amenity.coworking_space', 'osm.office.coworking'] },
  taman: { l: 'Taman', inc: ['osm.leisure.park'] },
  mal: { l: 'Mal', inc: ['osm.shop.mall'] },
};
const VALUE_LABEL = { cafe: 'Kafe', restaurant: 'Restoran', fast_food: 'Makanan cepat saji', food_court: 'Food court', books: 'Toko buku', library: 'Perpustakaan', coworking_space: 'Coworking', coworking: 'Coworking', park: 'Taman', mall: 'Mal' };
const EXAMPLE = [
  { name: 'Kamu', area: 'Lakarsantri, Surabaya', lat: -7.2975, lng: 112.6405, mode: 'umum', me: true },
  { name: 'A', area: 'Rungkut, Surabaya', lat: -7.326, lng: 112.772, mode: 'motor' },
  { name: 'B', area: 'Sidoarjo', lat: -7.448, lng: 112.717, mode: 'mobil' },
];
const ICON = {
  motor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M8.5 16.5h5l3-6h-4l-2 3H7M15 6h3l1.5 4.5"/></svg>',
  mobil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 16V12l2-5h12l2 5v4zM4 16v2M20 16v2"/><circle cx="8" cy="13" r="1"/><circle cx="16" cy="13" r="1"/></svg>',
  umum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 20l-2 2M15 20l2 2M9 13h.01M15 13h.01"/></svg>',
  gps: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
};
const SPARK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L20 10l-5.8 1.9L12 18l-2.2-6.1L4 10l5.8-1.7zM19 15l1 2.6 2.5 1-2.5.9-1 2.5-.9-2.5-2.6-.9 2.6-1z"/></svg>';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- state ---------- */
let nid = 1;
const mkMember = (m, i) => ({ id: nid++, name: m.name, area: m.area || '', lat: m.lat ?? null, lng: m.lng ?? null, mode: m.mode || 'motor', me: !!m.me, c: COLORS[i % COLORS.length] });
const S = {
  step: 1, when: '15:00', example: true,
  members: EXAMPLE.map(mkMember),
  fair: 'adil', custom: null, cats: new Set(['kafe']), w: 0.7, aiText: '',
  search: null, calc: null, act: 0, chosen: null,
};
function save() {
  try {
    localStorage.setItem('jt-state', JSON.stringify({ when: S.when, example: S.example, members: S.members.map(({ id, c, ...m }) => m), fair: S.fair, custom: S.custom, cats: [...S.cats], w: S.w }));
  } catch {}
}
function load() {
  let d = null;
  const h = location.hash.match(/^#g=([\w-]+)/);
  if (h) {
    try { d = JSON.parse(decodeURIComponent(escape(atob(h[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch {}
  }
  if (!d) { try { d = JSON.parse(localStorage.getItem('jt-state')); } catch {} }
  if (!d || !Array.isArray(d.members) || !d.members.length) return;
  S.members = d.members.slice(0, 12).map((m, i) => mkMember({ name: String(m.name || 'Teman').slice(0, 20), area: String(m.area || '').slice(0, 80), lat: typeof m.lat === 'number' ? m.lat : null, lng: typeof m.lng === 'number' ? m.lng : null, mode: MODES[m.mode] ? m.mode : 'motor', me: !!m.me }, i));
  if (typeof d.when === 'string' && /^\d\d:\d\d$/.test(d.when)) S.when = d.when;
  S.example = !!d.example;
  if (d.fair === 'custom' && d.custom && typeof d.custom.lat === 'number') { S.fair = 'custom'; S.custom = { lat: d.custom.lat, lng: d.custom.lng, label: String(d.custom.label || '').slice(0, 80) }; }
  if (Array.isArray(d.cats)) { const c = d.cats.filter((k) => CATS[k]); if (c.length) S.cats = new Set(c); }
  if (typeof d.w === 'number') S.w = Math.min(1, Math.max(0, d.w));
}
function shareURL() {
  const d = { when: S.when, members: S.members.map((m) => ({ name: m.name, area: m.area, lat: m.lat && +m.lat.toFixed(3), lng: m.lng && +m.lng.toFixed(3), mode: m.mode })), fair: S.fair, custom: S.custom, cats: [...S.cats], w: S.w };
  const b = btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.origin + location.pathname + '#g=' + b;
}
const ready = () => S.members.filter((m) => m.lat != null);

/* ---------- peta ---------- */
const dark = () => document.documentElement.classList.contains('dark') || (!document.documentElement.classList.contains('light') && matchMedia('(prefers-color-scheme: dark)').matches);
const map = new maplibregl.Map({
  container: 'map',
  style: `https://tiles.openfreemap.org/styles/${dark() ? 'dark' : 'positron'}`,
  center: [112.71, -7.35], zoom: 10.5, attributionControl: { compact: true },
});
let mapReady = false;
map.on('load', () => {
  mapReady = true;
  map.addSource('lines', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'lines-bg', type: 'line', source: 'lines', paint: { 'line-color': dark() ? '#131319' : '#ffffff', 'line-width': 6, 'line-opacity': 0.8 }, layout: { 'line-cap': 'round' } });
  map.addLayer({ id: 'lines', type: 'line', source: 'lines', paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [1, 2] }, layout: { 'line-cap': 'round' } });
  map.addSource('cands', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'cands', type: 'circle', source: 'cands', paint: { 'circle-radius': 6, 'circle-color': '#6470e2', 'circle-opacity': ['get', 'op'], 'circle-stroke-width': 0 } }, 'lines-bg');
  drawMap(true);
});
map.on('click', async (e) => {
  if (S.step !== 2 || S.fair !== 'custom') return;
  const { lat, lng } = e.lngLat;
  S.custom = { lat, lng, label: 'Titik pilihanmu' };
  S.calc = null; render();
  try { S.custom.label = await reverseArea(lat, lng); } catch {}
  save(); render();
});
let markers = [];
function el(cls, html, style = '') { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; if (style) d.style.cssText = style; return d; }
function target() {
  const c = S.calc;
  if (S.chosen != null && c?.places?.[S.chosen]) return c.places[S.chosen];
  if (S.step === 3 && c?.places?.[S.act]) return c.places[S.act];
  if (S.step === 3 && c?.best) return c.best;
  if (S.fair === 'custom' && S.custom) return S.custom;
  const r = ready();
  return r.length >= 2 ? centroid(r) : null;
}
function drawMap(fit) {
  if (!mapReady || !map.getSource('lines')) return;
  markers.forEach((m) => m.remove()); markers = [];
  const t = target(), r = ready();
  const feats = t ? r.map((m) => ({ type: 'Feature', properties: { color: m.c }, geometry: { type: 'LineString', coordinates: [[m.lng, m.lat], [t.lng, t.lat]] } })) : [];
  map.getSource('lines').setData({ type: 'FeatureCollection', features: feats });
  const cf = S.step === 3 && S.calc?.cands && S.chosen == null ? S.calc.cands.filter((c) => c.ev).map((c) => ({ type: 'Feature', properties: { op: 0.12 + 0.6 * (1 - (c.ev.score - S.calc.smin) / Math.max(1, S.calc.smax - S.calc.smin)) }, geometry: { type: 'Point', coordinates: [c.lng, c.lat] } })) : [];
  map.getSource('cands').setData({ type: 'FeatureCollection', features: cf });
  S.members.forEach((m, i) => {
    if (m.lat == null) return;
    markers.push(new maplibregl.Marker({ element: el('mk-av', `<b style="background:${m.c}">${esc(m.name[0] || '?')}</b><span>${esc(m.name)}</span>`), anchor: 'top' }).setLngLat([m.lng, m.lat]).addTo(map));
    const e = t && t.e ? t.e[i] : null;
    if (e != null) markers.push(new maplibregl.Marker({ element: el('mk-eta', `${e} mnt`, `border-color:${m.c}`) }).setLngLat([(m.lng + t.lng) / 2, (m.lat + t.lat) / 2]).addTo(map));
  });
  if (S.step === 3 && S.calc?.places && S.chosen == null) {
    S.calc.places.forEach((p, i) => {
      if (i === S.act) return;
      const d = el('mk-pin', String(i + 1));
      d.addEventListener('click', (ev) => { ev.stopPropagation(); S.act = i; render(); goCard(0); });
      markers.push(new maplibregl.Marker({ element: d }).setLngLat([p.lng, p.lat]).addTo(map));
    });
  }
  if (t) {
    let lab;
    if (S.chosen != null || (S.step === 3 && S.calc?.places?.length)) lab = (S.chosen == null ? S.act + 1 + '. ' : '') + t.name;
    else if (S.step === 3 && S.calc?.best) lab = 'Jalan tengah · ' + (S.calc.best.label || '');
    else if (S.fair === 'custom' && S.custom) lab = 'Area pilihan · ' + S.custom.label;
    else lab = 'Tengah garis lurus';
    markers.push(new maplibregl.Marker({ element: el('mk-mid', `<i></i><b>${esc(lab)}</b>`), anchor: 'bottom' }).setLngLat([t.lng, t.lat]).addTo(map));
  }
  if (fit) fitMap();
}
function fitMap() {
  const pts = ready().map((m) => [m.lng, m.lat]);
  const t = target(); if (t) pts.push([t.lng, t.lat]);
  if (S.step === 3 && S.calc?.places && S.chosen == null) S.calc.places.forEach((p) => pts.push([p.lng, p.lat]));
  if (!pts.length) return;
  const b = pts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
  const wide = innerWidth >= 900;
  const sh = sheet.getBoundingClientRect();
  const pad = wide ? { top: 60, bottom: 60, left: 460, right: 60 } : { top: 90, bottom: Math.max(60, innerHeight - sh.top + 30), left: 40, right: 40 };
  try { map.fitBounds(b, { padding: pad, maxZoom: 15, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700 }); } catch {}
}

/* ---------- hitung ---------- */
function calcKey() { return JSON.stringify([ready().map((m) => [m.lat, m.lng, m.mode]), S.fair, S.custom && [S.custom.lat, S.custom.lng], [...S.cats].sort()]); }
async function compute() {
  const key = calcKey();
  if (S.calc && S.calc.key === key && S.calc.status !== 'error') { rescore(); return; }
  const people = ready();
  S.calc = { key, status: 'loading', msg: 'Menyiapkan titik kandidat…' }; S.act = 0; S.chosen = null; render();
  try {
    let center, cands = null, centroidEv = null;
    if (S.fair === 'custom' && S.custom) {
      center = { ...S.custom };
    } else {
      cands = candidates(people);
      S.calc.msg = `Menghitung waktu tempuh ${people.length} orang ke ${cands.length} titik…`; render();
      const M = await travelMatrix(people, cands);
      cands.forEach((c, j) => { c.etas = people.map((_, i) => M[i][j]); });
      S.calc.cands = cands;
      if (!cands.some((c) => evaluate(c.etas, S.w))) throw new Error('Tidak ada rute yang bisa dilalui semua orang. Cek lagi lokasinya.');
      scoreCands();
      center = S.calc.best;
      S.calc.msg = 'Mencari nama daerahnya…'; render();
      try { center.label = await reverseArea(center.lat, center.lng); } catch { center.label = ''; }
      const c0 = cands.find((c) => c.isCentroid);
      try { if (c0) c0.label = await reverseArea(c0.lat, c0.lng); } catch {}
    }
    S.calc.center = center;
    S.calc.msg = 'Mencari tempat di sekitarnya…'; render();
    const inc = [...S.cats].flatMap((k) => CATS[k].inc);
    let pois = await nearbyPOI(center, inc, 25);
    pois.forEach((p) => { p.d = kmBetween(center, p); });
    let near = pois.filter((p) => p.d <= 3);
    if (near.length < 3) near = pois.filter((p) => p.d <= 7);
    near = near.sort((a, b) => a.d - b.d).slice(0, 24);
    if (near.length) {
      S.calc.msg = `Menghitung waktu tempuh ke ${near.length} tempat…`; render();
      const M = await travelMatrix(people, near);
      near.forEach((p, j) => { p.etas = people.map((_, i) => M[i][j]); });
    }
    S.calc.pois = near;
    S.calc.status = 'done';
    rescore();
  } catch (e) {
    S.calc.status = 'error';
    S.calc.msg = e.name === 'AbortError' ? 'Server peta lagi lambat. Coba lagi sebentar.' : (e.message?.startsWith('HTTP') ? 'Server peta lagi sibuk (' + e.message + '). Coba lagi sebentar.' : e.message || 'Gagal menghitung.');
    render();
  }
}
function scoreCands() {
  const c = S.calc;
  if (!c.cands) return;
  c.cands.forEach((x) => { x.ev = evaluate(x.etas, S.w); });
  const ok = c.cands.filter((x) => x.ev);
  const best = ok.reduce((a, b) => (b.ev.score < a.ev.score ? b : a), ok[0]);
  const prevLabel = c.best && Math.abs(c.best.lat - best.lat) < 1e-9 && Math.abs(c.best.lng - best.lng) < 1e-9 ? c.best.label : best.label;
  c.best = Object.assign(best, { e: best.ev.e, label: prevLabel });
  c.smin = Math.min(...ok.map((x) => x.ev.score)); c.smax = Math.max(...ok.map((x) => x.ev.score));
  c.c0 = c.cands.find((x) => x.isCentroid);
}
function rescore() {
  const c = S.calc;
  if (!c || c.status !== 'done') { render(); return; }
  scoreCands();
  const scored = (c.pois || []).map((p) => ({ ...p, ev: evaluate(p.etas || [], S.w) })).filter((p) => p.ev);
  scored.forEach((p) => { p.e = p.ev.e; p.rank = p.ev.score + p.d * 1.5; });
  c.places = scored.sort((a, b) => a.rank - b.rank).slice(0, 6);
  render(); fitMap();
}

/* ---------- AI (simulasi lokal) ---------- */
function parseAI(t) {
  const s = t.toLowerCase(), cats = new Set();
  if (/kafe|cafe|kopi|ngopi|nongkrong|nugas/.test(s)) cats.add('kafe');
  if (/buku|baca|perpus/.test(s)) cats.add('buku');
  if (/cowork|wfc|meeting|kerja/.test(s)) cats.add('kerja');
  if (/makan|lapar|kuliner|resto|bakso|sate|mie|dinner|lunch|bukber/.test(s)) cats.add('makan');
  if (/taman|piknik|jalan sore|jogging|olahraga/.test(s)) cats.add('taman');
  if (/mal\b|mall|belanja|nonton|bioskop/.test(s)) cats.add('mal');
  const adil = /adil|nggak ada yang jauh|gak ada yang jauh|sama rata/.test(s), cepat = /cepet|cepat|dekat|deket/.test(s);
  return { cats: cats.size ? cats : new Set(['kafe']), w: adil ? 0.9 : cepat ? 0.4 : null };
}

/* ---------- render sheet ---------- */
const sheet = document.getElementById('sheet'), body = document.getElementById('body'), steps = document.getElementById('steps');
function renderTop() {
  const n = S.members.length;
  document.getElementById('roompill').innerHTML = `<b>${n} orang</b> · ketemu ${esc(S.when.replace(':', '.'))}`;
  const L = ['Geng', 'Tujuan', 'Pilih'];
  steps.innerHTML = L.map((l, i) => `<button data-step="${i + 1}" class="${S.step === i + 1 ? 'on' : S.step > i + 1 ? 'done' : ''}"><i>${S.step > i + 1 ? '✓' : i + 1}</i>${l}</button>`).join('');
}
function render() {
  renderTop();
  document.getElementById('hint').hidden = !(S.step === 2 && S.fair === 'custom' && !S.search);
  body.innerHTML = S.search ? vSearch() : S.step === 1 ? v1() : S.step === 2 ? v2() : S.chosen != null ? vDone() : v3();
  if (S.search) { const i = document.getElementById('q'); if (i && document.activeElement !== i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if (S.step === 3 && S.chosen == null) bindCards();
  drawMap(false);
}
function memRow(m) {
  return `<div class="mem"><div class="av" style="background:${m.c}">${esc(m.name[0] || '?')}</div>
  <div><input class="nm-in" data-name="${m.id}" value="${esc(m.name)}" aria-label="Nama" maxlength="20">
  <button class="loc ${m.lat == null ? 'empty' : ''}" data-loc="${m.id}">${ICON.pin}<span>${m.lat == null ? 'Pilih lokasi' : esc(m.area)}</span></button></div>
  <button class="mode" data-mode="${m.id}" aria-label="Ganti kendaraan ${esc(m.name)}">${ICON[m.mode]}${MODES[m.mode]}</button>
  ${m.me ? '<span></span>' : `<button class="x" data-rm="${m.id}" aria-label="Hapus ${esc(m.name)}">×</button>`}</div>`;
}
function v1() {
  const n = ready().length;
  return `${S.example ? `<div class="banner">Ini contoh dari Surabaya. Ganti lokasi tiap orang dengan punya geng kamu. <button id="fresh">Mulai dari nol</button></div>` : ''}
  <h2>Siapa aja yang ikut?</h2>
  <p class="sub">Ketik nama daerah atau pakai GPS. Teman lain cuma melihat nama daerahnya.</p>
  ${S.members.map(memRow).join('')}
  <div class="inv"><button id="addF" class="ghostbtn">+ Tambah teman</button><label class="when">Jam ketemu <input type="time" id="when" value="${esc(S.when)}"></label></div>
  <div class="sticky"><button class="btn" data-go="2" ${n >= 2 ? '' : 'disabled'}>${n >= 2 ? 'Lanjut: mau ke mana?' : 'Isi lokasi minimal 2 orang'}</button></div>`;
}
function v2() {
  return `<h2>Mau ke mana?</h2><p class="sub">Pilih cara menentukan titik dan jenis tempatnya.</p>
  <div class="seg"><button data-fair="adil" class="${S.fair === 'adil' ? 'on' : ''}">Adil waktu tempuh<small>dihitung otomatis</small></button><button data-fair="custom" class="${S.fair === 'custom' ? 'on' : ''}">Pilih area sendiri<small>${S.custom ? esc(S.custom.label) : 'cari atau ketuk peta'}</small></button></div>
  ${S.fair === 'custom' ? `<button class="loc big" data-loc="area">${ICON.pin}<span>${S.custom ? esc(S.custom.label) : 'Cari area, mis. Tunjungan'}</span></button>` : ''}
  <div class="ai"><label>${SPARK} Ceritain maunya</label><form id="aiForm"><input id="aiIn" placeholder="mis. ngopi sambil nugas, yang adil buat semua" value="${esc(S.aiText)}" autocomplete="off" enterkeyhint="done"><button aria-label="Terapkan">${SPARK}</button></form><small>Masih simulasi sederhana, belum pakai model AI.</small></div>
  <div class="lbl">Jenis tempat</div><div class="chips">${Object.entries(CATS).map(([k, c]) => `<button class="chip ${S.cats.has(k) ? 'on' : ''}" data-cat="${k}">${c.l}</button>`).join('')}</div>
  ${S.fair === 'adil' ? `<div class="lbl">Prioritas: <b id="wl" style="color:var(--ink)">${wLabel()}</b></div>
  <input type="range" id="w" min="0" max="100" step="5" value="${Math.round(S.w * 100)}" aria-label="Prioritas keadilan">
  <div class="rng"><span>Total waktu sekecil mungkin</span><span>Tak ada yang kejauhan</span></div>` : ''}
  <div class="sticky"><button class="btn" data-go="3" ${S.cats.size && (S.fair === 'adil' || S.custom) ? '' : 'disabled'}>${S.fair === 'adil' ? 'Cari jalan tengah' : S.custom ? 'Cari tempat di sini' : 'Pilih area dulu'}</button></div>`;
}
const wLabel = () => (S.w >= 0.85 ? 'super adil' : S.w >= 0.6 ? 'adil' : S.w >= 0.35 ? 'seimbang' : 'cepat buat mayoritas');
function vSearch() {
  const s = S.search, m = S.members.find((x) => x.id === s.id);
  const title = s.id === 'area' ? 'Cari area ketemuan' : `Lokasi ${esc(m?.name || '')}`;
  let list = '';
  if (s.loading) list = '<div class="muted">Mencari…</div>';
  else if (s.error) list = `<div class="muted">${esc(s.error)}</div>`;
  else if (s.results?.length) list = s.results.map((r, i) => `<button class="res" data-pick="${i}"><b>${esc(r.name)}</b><span>${esc(r.full || r.area)}</span></button>`).join('');
  else if (s.q.length >= 3) list = '<div class="muted">Tidak ketemu. Coba nama kecamatan, kampus, atau mal terdekat.</div>';
  return `<div class="srch"><button class="back" id="closeS" aria-label="Kembali">‹</button><h2 style="margin:0">${title}</h2></div>
  <input id="q" class="qin" placeholder="Ketik nama daerah, kampus, mal…" value="${esc(s.q)}" autocomplete="off" enterkeyhint="search">
  ${s.id !== 'area' && m?.me ? `<button class="gps" id="gps">${ICON.gps} ${s.gps ? esc(s.gps) : 'Pakai lokasiku sekarang (GPS)'}</button>` : ''}
  <div class="results">${list}</div>
  <p class="note">Pencarian: Photon · Data © kontributor OpenStreetMap</p>`;
}
function card(p, i) {
  const fs = fairScore(p.ev);
  return `<article class="pc ${i === S.act ? 'act' : ''}" data-i="${i}"><div class="top"><div class="rk">${i + 1}</div><div><h3>${esc(p.name)}</h3><div class="meta">${esc(VALUE_LABEL[p.osmValue] || p.osmValue)} · ${esc(p.area)} · ${p.d.toFixed(1).replace('.', ',')} km dari titik</div></div>
  <div class="fair"><b style="color:${fs >= 85 ? 'var(--ok)' : fs >= 70 ? 'var(--ink)' : 'var(--mg)'}">${fs}</b><small>skor adil</small></div></div>
  <div class="bars">${ready().map((m, j) => `<div class="bar"><div class="av s" style="background:${m.c}">${esc(m.name[0] || '?')}</div><div class="tr"><i style="width:${Math.min(100, (p.e[j] / Math.max(60, p.ev.mx)) * 100)}%;background:${m.c}"></i></div><b>${p.e[j]} mnt</b></div>`).join('')}</div>
  <div class="vote"><button class="btn" data-choose="${i}">Pilih tempat ini</button><a class="mini" href="https://www.openstreetmap.org/${{ N: 'node', W: 'way', R: 'relation' }[p.osmType] || 'node'}/${p.osmId}" target="_blank" rel="noopener">Lihat di OSM</a></div></article>`;
}
function v3() {
  const c = S.calc;
  if (!c || c.status === 'loading') return `<div class="loading"><span class="spin"></span><div><b>Lagi menghitung</b><br><span class="muted">${esc(c?.msg || '')}</span></div></div>`;
  if (c.status === 'error') return `<h2>Belum berhasil</h2><p class="sub">${esc(c.msg)}</p><button class="btn" id="retry">Coba lagi</button>`;
  let tip = '';
  if (c.best && c.c0 && c.c0.ev) {
    const a = c.c0.ev, b = c.best.ev;
    tip = a.mx - b.mx >= 3
      ? `<div class="tip"><div class="h">${SPARK} Jalan tengah: ${esc(c.best.label)}</div>Dibanding titik tengah garis lurus${c.c0.label ? ' (' + esc(c.c0.label) + ')' : ''}, waktu terlama turun dari ${a.mx} ke <b>${b.mx} menit</b> dan selisihnya dari ${a.spread} ke ${b.spread} menit.</div>`
      : `<div class="tip calm"><div class="h">${SPARK} Jalan tengah: ${esc(c.best.label)}</div>Titik tengah garis lurus ternyata sudah cukup adil. Waktu terlama ${b.mx} menit, selisih ${b.spread} menit.</div>`;
  } else if (c.center) tip = `<div class="tip calm"><div class="h">${SPARK} Area pilihan: ${esc(c.center.label)}</div>Tempat di bawah diurutkan dari yang paling adil waktu tempuhnya.</div>`;
  if (!c.places?.length) return `${tip}<h2>Belum ada tempat</h2><p class="sub">Belum ketemu ${[...S.cats].map((k) => CATS[k].l.toLowerCase()).join('/')} yang tercatat di OpenStreetMap dekat titik ini. Coba tambah jenis tempat lain.</p><button class="btn" data-go="2">Ubah jenis tempat</button>`;
  return `${tip}<div class="nav"><span><b style="color:var(--ink)">${c.places.length} tempat</b> · geser kartu</span><span class="row"><button data-nav="-1" aria-label="Sebelumnya">‹</button><button data-nav="1" aria-label="Berikutnya">›</button></span></div>
  <div class="cards" id="cards" tabindex="0">${c.places.map(card).join('')}</div>
  <p class="note">Waktu tempuh dari Valhalla (OpenStreetMap), belum termasuk macet. Angkutan umum masih perkiraan.</p>`;
}
function hhmm(min) { const [h, m] = S.when.split(':').map(Number); let t = (h * 60 + m - min + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + '.' + String(t % 60).padStart(2, '0'); }
function summary(p) { return `Ketemuan di ${p.name} (${p.area}), jam ${S.when.replace(':', '.')}.\n` + ready().map((m, j) => `${m.name}: berangkat ${hhmm(p.e[j] + 5)} (${p.e[j]} mnt, ${MODES[m.mode].toLowerCase()})`).join('\n') + `\nPeta: https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(5)},${p.lng.toFixed(5)}\nvia ${APP.name}`; }
function vDone() {
  const p = S.calc.places[S.chosen];
  const gm = `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
  return `<div class="final"><div class="big"><small>Fix, ketemu di</small><h3>${esc(p.name)}</h3><div style="font-size:14px;opacity:.85">${esc(p.full || p.area)} · jam ${esc(S.when.replace(':', '.'))}</div></div>
  <div class="lbl" style="margin-top:0">Jam berangkat biar nggak telat</div>
  ${ready().map((m, j) => `<div class="dep"><div class="av s" style="width:28px;height:28px;background:${m.c}">${esc(m.name[0] || '?')}</div><div><b>${esc(m.name)}</b> <span class="muted" style="font-size:13px">· ${MODES[m.mode]} ${p.e[j]} mnt</span></div><b>${hhmm(p.e[j] + 5)}</b></div>`).join('')}
  <div class="acts"><a class="btn" href="https://wa.me/?text=${encodeURIComponent(summary(p))}" target="_blank" rel="noopener">Kirim ke grup WhatsApp</a>
  <a class="btn ghost" href="${gm}" target="_blank" rel="noopener">Buka di Google Maps</a>
  <button class="btn ghost" id="cpWA">Salin ringkasan</button>
  <button class="btn ghost" id="redo">Pilih tempat lain</button></div></div>`;
}

/* ---------- kartu ---------- */
function bindCards() {
  const c = document.getElementById('cards'); if (!c) return; let tm;
  c.addEventListener('scroll', () => { clearTimeout(tm); tm = setTimeout(() => { const cs = [...c.children], mid = c.scrollLeft + c.clientWidth / 2; let bi = 0, bd = 1e9; cs.forEach((x, i) => { const d = Math.abs(x.offsetLeft + x.offsetWidth / 2 - mid); if (d < bd) { bd = d; bi = i; } }); if (bi !== S.act) { S.act = bi; cs.forEach((x, i) => x.classList.toggle('act', i === bi)); drawMap(false); } }, 80); });
  c.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); goCard(e.key === 'ArrowRight' ? 1 : -1); } });
}
function goCard(d) { const c = document.getElementById('cards'); if (!c) return; const i = Math.max(0, Math.min(c.children.length - 1, S.act + d)); c.children[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }

/* ---------- event ---------- */
let tt; function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 1800); }
async function copy(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg); } catch { toast('Tidak bisa menyalin di sini'); } }
function setStep(n) {
  if (n >= 2 && ready().length < 2) { toast('Isi lokasi minimal 2 orang dulu'); n = 1; }
  S.step = n; S.search = null; render(); body.scrollTop = 0; snapTo(n === 3 ? 0.62 : 0.54);
  setTimeout(fitMap, 340);
  if (n === 3) compute();
}
function changed() { save(); render(); fitMap(); }
let sq;
async function runSearch() {
  const s = S.search; if (!s) return;
  const q = s.q.trim();
  if (q.length < 3) { s.results = []; s.loading = false; render(); return; }
  s.loading = true; s.error = null; render();
  const near = ready()[0] || null;
  try { const r = await searchPlaces(q, near); if (S.search === s && s.q.trim() === q) { s.results = r; s.loading = false; render(); } }
  catch { if (S.search === s) { s.loading = false; s.error = 'Pencarian gagal. Cek koneksi lalu coba lagi.'; render(); } }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.step) setStep(+d.step);
  else if (d.go) setStep(+d.go);
  else if (d.loc) { S.search = { id: d.loc === 'area' ? 'area' : +d.loc, q: '', results: [] }; render(); snapTo(0.9); }
  else if (d.pick != null) {
    const r = S.search.results[+d.pick];
    if (S.search.id === 'area') { S.custom = { lat: r.lat, lng: r.lng, label: r.area || r.name }; }
    else { const m = S.members.find((x) => x.id === S.search.id); Object.assign(m, { lat: r.lat, lng: r.lng, area: r.area || r.name }); }
    S.search = null; S.calc = null; snapTo(0.54); changed();
  }
  else if (b.id === 'closeS') { S.search = null; snapTo(0.54); render(); }
  else if (b.id === 'gps') {
    if (!navigator.geolocation) { toast('Browser ini tidak mendukung GPS'); return; }
    S.search.gps = 'Mengambil lokasi…'; render();
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      let area = 'Lokasiku';
      try { area = await reverseArea(lat, lng); } catch {}
      const m = S.members.find((x) => x.id === S.search?.id);
      if (m) Object.assign(m, { lat, lng, area });
      S.search = null; S.calc = null; snapTo(0.54); changed();
    }, (err) => { if (S.search) { S.search.gps = err.code === 1 ? 'Izin lokasi ditolak. Ketik nama daerah aja.' : 'Lokasi belum didapat. Coba lagi.'; render(); } }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  else if (d.mode) { const m = S.members.find((x) => x.id == d.mode), o = Object.keys(MODES); m.mode = o[(o.indexOf(m.mode) + 1) % o.length]; S.calc = null; changed(); }
  else if (d.rm) { S.members = S.members.filter((x) => x.id != d.rm); S.calc = null; changed(); }
  else if (b.id === 'addF') { if (S.members.length >= 12) { toast('Maksimal 12 orang'); return; } const i = S.members.length; const m = mkMember({ name: 'Teman ' + i, mode: 'motor' }, i); S.members.push(m); S.example = false; S.search = { id: m.id, q: '', results: [] }; save(); render(); snapTo(0.9); }
  else if (b.id === 'fresh') { nid = 1; S.members = [mkMember({ name: 'Kamu', me: true, mode: 'motor' }, 0)]; S.example = false; S.calc = null; S.custom = null; S.fair = 'adil'; changed(); }
  else if (d.fair) { S.fair = d.fair; S.calc = null; changed(); }
  else if (d.cat) { S.cats.has(d.cat) ? S.cats.delete(d.cat) : S.cats.add(d.cat); S.calc = null; changed(); }
  else if (d.nav) goCard(+d.nav);
  else if (d.choose != null) { S.chosen = +d.choose; render(); body.scrollTop = 0; fitMap(); }
  else if (b.id === 'retry') { S.calc = null; compute(); }
  else if (b.id === 'redo') { S.chosen = null; render(); fitMap(); }
  else if (b.id === 'cpWA') copy(summary(S.calc.places[S.chosen]), 'Ringkasan disalin');
  else if (b.id === 'shareTop') copy(shareURL(), 'Link geng disalin. Teman yang buka akan lihat lokasi yang sama.');
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'q' && S.search) { S.search.q = t.value; clearTimeout(sq); sq = setTimeout(runSearch, 350); }
  else if (t.dataset.name) { const m = S.members.find((x) => x.id == t.dataset.name); m.name = t.value.slice(0, 20) || '?'; save(); drawMap(false); }
  else if (t.id === 'w') { S.w = t.value / 100; document.getElementById('wl').textContent = wLabel(); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'w') { S.w = t.value / 100; save(); if (S.calc?.status === 'done') rescore(); }
  else if (t.id === 'when') { if (/^\d\d:\d\d$/.test(t.value)) { S.when = t.value; save(); renderTop(); } }
  else if (t.dataset.name) render();
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'aiForm') return; e.preventDefault();
  const v = document.getElementById('aiIn').value.trim(); if (!v) return;
  const r = parseAI(v); S.aiText = v; S.cats = r.cats; if (r.w != null) S.w = r.w; S.calc = null;
  toast('Diterapkan: ' + [...r.cats].map((k) => CATS[k].l).join(', ')); changed();
});

/* ---------- bottom sheet ---------- */
const grab = document.getElementById('grab'); let dr = null, snap = 0.54;
const isWide = () => innerWidth >= 900;
function snapTo(f) { if (isWide()) return; snap = f; sheet.style.height = Math.round(innerHeight * f) + 'px'; document.documentElement.style.setProperty('--sheet-h', Math.round(innerHeight * f) + 'px'); }
grab.addEventListener('pointerdown', (e) => { if (isWide() || e.target.closest('button')) return; dr = { y: e.clientY, h: sheet.offsetHeight, m: 0 }; grab.setPointerCapture(e.pointerId); });
grab.addEventListener('pointermove', (e) => { if (!dr) return; const dy = e.clientY - dr.y; dr.m = Math.max(dr.m, Math.abs(dy)); if (dr.m < 6) return; sheet.classList.add('drag'); sheet.style.height = Math.max(120, Math.min(innerHeight * 0.92, dr.h - dy)) + 'px'; });
grab.addEventListener('pointerup', () => { if (!dr) return; sheet.classList.remove('drag'); if (dr.m >= 6) { const f = sheet.offsetHeight / innerHeight; snapTo([0.3, 0.54, 0.66, 0.9].sort((a, b) => Math.abs(a - f) - Math.abs(b - f))[0]); setTimeout(fitMap, 340); } dr = null; });
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { snapTo(snap); fitMap(); }, 150); });

load(); snapTo(0.54); render(); setTimeout(fitMap, 50);
