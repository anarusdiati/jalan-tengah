import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre v6 mencari worker relatif ke file-nya sendiri; setelah dibundel Vite path itu hilang, jadi worker dibundel terpisah.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
maplibregl.setWorkerUrl(workerUrl);
import { APP } from '../config';
import { searchPlaces, searchAreas, reverseArea, nearbyPOI, poiInView, travelMatrix, kmBetween } from '../lib/osm.js';
import { evaluate, fairScore } from '../lib/midpoint.js';
import { jain } from '../lib/geo.js';
import { buildZone, zonePolygon, inPoly, reachFeatures, polyFeature, ringFeature, pickSpread } from '../lib/zone.js';
import { trafficLevel, trafficFactor, TRAFFIC_LABEL } from '../lib/traffic.js';
import * as R from '../lib/room.js';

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
const PLACE_RADIUS = 2.5; // km di sekitar daerah yang disepakati
const ICON = {
  motor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M8.5 16.5h5l3-6h-4l-2 3H7M15 6h3l1.5 4.5"/></svg>',
  mobil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 16V12l2-5h12l2 5v4zM4 16v2M20 16v2"/><circle cx="8" cy="13" r="1"/><circle cx="16" cy="13" r="1"/></svg>',
  umum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 20l-2 2M15 20l2 2M9 13h.01M15 13h.01"/></svg>',
  gps: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="9"/></svg>',
};
const SPARK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L20 10l-5.8 1.9L12 18l-2.2-6.1L4 10l5.8-1.7zM19 15l1 2.6 2.5 1-2.5.9-1 2.5-.9-2.5-2.6-.9 2.6-1z"/></svg>';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 1) => v.toFixed(d).replace('.', ',');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- state ---------- */
let nid = 1, pid = 1;
const mkMember = (m, i) => ({ id: nid++, name: m.name, area: m.area || '', lat: m.lat ?? null, lng: m.lng ?? null, mode: m.mode || 'motor', me: !!m.me, c: COLORS[i % COLORS.length] });
const mkProposal = (p) => ({ id: pid++, kind: 'usul', label: p.label, lat: p.lat, lng: p.lng, etas: null, ev: null });
const S = {
  step: 1, date: today(), when: '15:00', example: true,
  members: EXAMPLE.map(mkMember),
  proposals: [], reach: null,
  cats: new Set(['kafe']), w: 0.7, aiText: '',
  search: null, zone: null, pick: null, area: null,
  tab: 'rek', places: null, act: 0,
  explore: { list: [], loading: false, msg: '', q: '' }, peek: null,
  final: null,
  room: null, // {id, room, members, proposals, votes, me} kalau sedang di room bersama
};
const eCache = new Map(); // waktu tempuh ke tempat yang dijelajahi, per id

function save() {
  if (S.room) return;
  try {
    localStorage.setItem('jt-state', JSON.stringify({ date: S.date, when: S.when, example: S.example, members: S.members.map(({ id, c, ...m }) => m), proposals: S.proposals.map(({ label, lat, lng }) => ({ label, lat, lng })), cats: [...S.cats], w: S.w }));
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
  if (typeof d.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.date) && d.date >= today()) S.date = d.date;
  S.example = !!d.example;
  if (Array.isArray(d.proposals)) S.proposals = d.proposals.filter((p) => p && typeof p.lat === 'number' && typeof p.lng === 'number').slice(0, 6).map((p) => mkProposal({ label: String(p.label || 'Usulan').slice(0, 80), lat: p.lat, lng: p.lng }));
  if (Array.isArray(d.cats)) { const c = d.cats.filter((k) => CATS[k]); if (c.length) S.cats = new Set(c); }
  if (typeof d.w === 'number') S.w = Math.min(1, Math.max(0, d.w));
}
function shareURL() {
  const d = { date: S.date, when: S.when, members: S.members.map((m) => ({ name: m.name, area: m.area, lat: m.lat && +m.lat.toFixed(3), lng: m.lng && +m.lng.toFixed(3), mode: m.mode })), proposals: S.proposals.map((p) => ({ label: p.label, lat: +p.lat.toFixed(4), lng: +p.lng.toFixed(4) })), cats: [...S.cats], w: S.w };
  const b = btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.origin + location.pathname + '#g=' + b;
}
const ready = () => S.members.filter((m) => m.lat != null);
const level = () => trafficLevel(S.date, S.when);
function dayLabel() {
  const d = new Date(`${S.date}T${S.when}:00`);
  if (Number.isNaN(d.getTime())) return S.when.replace(':', '.');
  const t = today() === S.date ? 'Hari ini' : d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${t}, ${S.when.replace(':', '.')}`;
}

/** Matriks waktu tempuh (menit) yang sudah dikali faktor jam sibuk. */
async function etaMatrix(people, targets) {
  const M = await travelMatrix(people, targets);
  const lv = level();
  return M.map((row, i) => row.map((v) => (v == null ? null : Math.max(1, Math.round(v * trafficFactor(people[i].mode, lv))))));
}

/* ---------- peta ---------- */
const dark = () => document.documentElement.classList.contains('dark') || (!document.documentElement.classList.contains('light') && matchMedia('(prefers-color-scheme: dark)').matches);
const MG = dark() ? '#96a1f6' : '#6470e2';
const EMPTY = { type: 'FeatureCollection', features: [] };
const map = new maplibregl.Map({
  container: 'map',
  style: `https://tiles.openfreemap.org/styles/${dark() ? 'dark' : 'positron'}`,
  center: [112.71, -7.35], zoom: 10.5, attributionControl: { compact: true },
});
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
let mapReady = false;
map.on('load', () => {
  mapReady = true;
  ['reach', 'zone', 'ring', 'cands', 'lines'].forEach((id) => map.addSource(id, { type: 'geojson', data: EMPTY }));
  map.addLayer({ id: 'reach-fill', type: 'fill', source: 'reach', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.05 } });
  map.addLayer({ id: 'reach-line', type: 'line', source: 'reach', paint: { 'line-color': ['get', 'color'], 'line-width': 1.6, 'line-dasharray': [3, 2], 'line-opacity': 0.85 } });
  map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zone', paint: { 'fill-color': MG, 'fill-opacity': 0.22 } });
  map.addLayer({ id: 'zone-line', type: 'line', source: 'zone', paint: { 'line-color': MG, 'line-width': 2.2 } });
  map.addLayer({ id: 'ring-line', type: 'line', source: 'ring', paint: { 'line-color': MG, 'line-width': 2, 'line-dasharray': [2, 2] } });
  map.addLayer({ id: 'cands', type: 'circle', source: 'cands', paint: { 'circle-radius': 4.5, 'circle-color': MG, 'circle-opacity': ['get', 'op'], 'circle-stroke-width': 0 } });
  map.addLayer({ id: 'lines-bg', type: 'line', source: 'lines', paint: { 'line-color': dark() ? '#131319' : '#ffffff', 'line-width': 6, 'line-opacity': 0.8 }, layout: { 'line-cap': 'round' } });
  map.addLayer({ id: 'lines', type: 'line', source: 'lines', paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [1, 2] }, layout: { 'line-cap': 'round' } });
  drawMap(true);
});
let mt;
let skipMove = false;
map.on('moveend', () => { if (skipMove) { skipMove = false; return; } if (S.step === 3 && S.tab === 'jel' && !S.final && !S.explore.q) { clearTimeout(mt); mt = setTimeout(() => loadExplore(), 350); } });

let markers = [];
function el(cls, html, style = '') { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; if (style) d.style.cssText = style; return d; }
const setData = (id, features) => map.getSource(id)?.setData({ type: 'FeatureCollection', features: features.filter(Boolean) });

/** Titik yang sedang disorot: garis dari tiap orang dan label waktu tempuh mengarah ke sini. */
function focus() {
  if (S.final) return S.final;
  if (S.step === 3 && S.tab === 'jel') return S.peek;
  if (S.step === 3) return S.places?.list?.[S.act] || S.area;
  if (S.step === 2) return S.pick;
  return null;
}
function drawMap(fit) {
  if (!mapReady || !map.getSource('lines')) return;
  markers.forEach((m) => m.remove()); markers = [];
  const r = ready(), Z = S.zone?.status === 'done' ? S.zone : null, t = focus();
  const showZone = S.step === 2 && Z && !S.search;
  const poly = showZone ? zonePolygon(Z, S.reach) : [];
  setData('reach', showZone ? reachFeatures(Z, S.reach, r.map((m) => m.c)) : []);
  setData('zone', showZone ? [polyFeature(Z.P, poly)] : []);
  setData('cands', showZone ? Z.grid.filter((g) => g.ev && inPoly(g, poly)).map((g) => ({ type: 'Feature', properties: { op: 0.15 + 0.7 * (1 - (g.ev.mx - Z.tStar) / Math.max(1, Z.tMax - Z.tStar)) }, geometry: { type: 'Point', coordinates: [g.lng, g.lat] } })) : []);
  setData('ring', S.step === 3 && S.area && !S.final ? [ringFeature(S.area, PLACE_RADIUS)] : []);
  setData('lines', t ? r.map((m) => ({ type: 'Feature', properties: { color: m.c }, geometry: { type: 'LineString', coordinates: [[m.lng, m.lat], [t.lng, t.lat]] } })) : []);
  r.forEach((m, i) => {
    markers.push(new maplibregl.Marker({ element: el('mk-av', `<b style="background:${m.c}">${esc(m.name[0] || '?')}</b><span>${esc(m.name)}</span>`), anchor: 'top' }).setLngLat([m.lng, m.lat]).addTo(map));
    const e = t?.etas?.[i];
    if (e != null) markers.push(new maplibregl.Marker({ element: el('mk-eta', `${e} mnt`, `border-color:${m.c}`) }).setLngLat([(m.lng + t.lng) / 2, (m.lat + t.lat) / 2]).addTo(map));
  });
  const pin = (p, label, cls, onTap) => {
    const d = el(cls, label);
    d.setAttribute('role', 'button');
    d.setAttribute('aria-label', p.name || p.label || 'Tempat');
    d.addEventListener('click', (ev) => { ev.stopPropagation(); onTap(); });
    markers.push(new maplibregl.Marker({ element: d }).setLngLat([p.lng, p.lat]).addTo(map));
  };
  if (S.step === 2 && Z && !S.final) areas().forEach((a, i) => { if (a !== S.pick) pin(a, String(i + 1), 'mk-pin' + (a.kind === 'usul' ? ' usul' : ''), () => { S.pick = a; render(); }); });
  if (S.step === 3 && !S.final && S.tab === 'rek') (S.places?.list || []).forEach((p, i) => { if (i !== S.act) pin(p, String(i + 1), 'mk-pin', () => { S.act = i; render(); goCard(0); }); });
  if (S.step === 3 && !S.final && S.tab === 'jel') S.explore.list.forEach((p) => { if (p.id !== S.peek?.id) pin(p, '', 'mk-dot', () => openPeek(p)); });
  if (t) {
    let lab = t.name || t.label || '';
    if (S.final) lab = t.name;
    else if (S.step === 2) lab = `${areas().indexOf(t) + 1}. ${lab || 'Mencari nama…'}`;
    else if (t === S.area) lab = 'Daerah ketemu · ' + lab;
    else if (S.tab === 'rek') lab = `${S.act + 1}. ${lab}`;
    markers.push(new maplibregl.Marker({ element: el('mk-mid', `<i></i><b>${esc(lab)}</b>`), anchor: 'bottom' }).setLngLat([t.lng, t.lat]).addTo(map));
  }
  if (fit) fitMap();
}
function fitMap() {
  const pts = [];
  const add = (p) => p && pts.push([p.lng, p.lat]);
  if (S.final) { ready().forEach(add); add(S.final); }
  else if (S.step === 3) {
    if (S.tab === 'jel') return; // peta bebas digeser, jangan dipaksa
    add(S.area); (S.places?.list || []).forEach(add);
    if (S.area) ringFeature(S.area, PLACE_RADIUS).geometry.coordinates[0].filter((_, i) => i % 18 === 0).forEach((c) => pts.push(c));
  } else { ready().forEach(add); if (S.step === 2) areas().forEach(add); }
  if (!pts.length) return;
  const b = pts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
  const wide = innerWidth >= 900;
  const sh = sheet.getBoundingClientRect();
  const pad = wide ? { top: 60, bottom: 60, left: 460, right: 60 } : { top: 90, bottom: Math.max(60, innerHeight - sh.top + 30), left: 40, right: 40 };
  try { map.fitBounds(b, { padding: pad, maxZoom: 15, duration: reduced() ? 0 : 700 }); } catch {}
}

/* ---------- langkah 2: zona temu & daerah ---------- */
const zoneKey = () => JSON.stringify([ready().map((m) => [m.lat, m.lng, m.mode]), level()]);
function areas() {
  const Z = S.zone;
  if (!Z || Z.status !== 'done') return [];
  return [...(Z.recos || []).filter((g) => !g.dup), ...S.proposals];
}
async function computeZone() {
  const key = zoneKey();
  if (S.zone && S.zone.key === key && S.zone.status === 'done') { pickAreas(); render(); fitMap(); return; }
  const people = ready();
  S.zone = { key, status: 'loading', msg: 'Menghitung lingkaran jangkauan…' }; S.pick = null; render();
  try {
    const Z = buildZone(people);
    S.zone.msg = `Menghitung waktu tempuh ${people.length} orang ke ${Z.grid.length + S.proposals.length} titik…`; render();
    const targets = [...Z.grid, ...S.proposals];
    const M = await etaMatrix(people, targets);
    if (S.zone?.key !== key) return;
    targets.forEach((g, j) => { g.etas = people.map((_, i) => M[i][j]); g.ev = evaluate(g.etas, S.w); });
    const ok = Z.grid.filter((g) => g.ev);
    if (!ok.length) throw new Error('Tidak ada rute yang bisa dilalui semua orang. Cek lagi lokasinya.');
    Z.tStar = Math.min(...ok.map((g) => g.ev.mx));
    Z.tMax = Math.max(...ok.map((g) => g.ev.mx));
    Object.assign(Z, { key, status: 'done' });
    // jangkauan awal = jarak terjauh dari titik tercepat (minimax waktu) ke tiap orang,
    // supaya area ungu selalu memuat titik dengan waktu tempuh terlama paling kecil
    const best = ok.reduce((a, g) => (g.ev.score < a.ev.score ? g : a), ok[0]);
    const need = Math.ceil(Math.max(...Z.pts.map((q) => Math.hypot(q.x - best.x, q.y - best.y))) * 2 + 1) / 2;
    Z.reachMax = Math.max(Z.reachMax, need + 2);
    Z.reachDefault = Math.min(Z.reachMax, Math.max(Z.reachMin, need));
    S.reach = Z.reachDefault;
    S.zone = Z;
    pickAreas(); render(); fitMap(); followStage();
  } catch (e) {
    if (S.zone?.key !== key) return;
    S.zone = { key, status: 'error', msg: errMsg(e) }; render();
  }
}
function pickAreas() {
  const Z = S.zone; if (!Z || Z.status !== 'done') return;
  const poly = zonePolygon(Z, S.reach);
  const inside = Z.grid.filter((g) => g.ev && inPoly(g, poly));
  const pool = inside.length ? inside : Z.grid.filter((g) => g.ev);
  Z.recos = pickSpread(pool, Math.max(1, Z.Rg * 0.3), 3).map((g) => Object.assign(g, { kind: 'rek' }));
  if (!S.pick || !areas().includes(S.pick)) S.pick = areas()[0] || null;
  labelRecos();
}
let labelRun = 0;
async function labelRecos() {
  const run = ++labelRun, Z = S.zone;
  for (const g of Z.recos) {
    if (g.label != null) continue;
    try { g.label = await reverseArea(g.lat, g.lng); } catch { g.label = `Titik ${num(g.lat, 3)}, ${num(g.lng, 3)}`; }
    if (run !== labelRun || S.zone !== Z) return;
  }
  // dua titik dengan nama daerah yang sama cukup ditampilkan sekali
  const seen = new Set();
  Z.recos.forEach((g) => { g.dup = seen.has(g.label); seen.add(g.label); });
  if (S.pick?.dup) S.pick = areas()[0];
  if (S.step === 2 && !S.search) render();
}
async function addProposal(r) {
  const p = mkProposal({ label: r.area || r.name, lat: r.lat, lng: r.lng });
  if (S.room) {
    try { const row = await R.addProposal(S.room.id, { label: p.label, lat: p.lat, lng: p.lng }); p.id = 'db' + row.id; p.by = row.user_id; }
    catch (e) { toast(e.message); return; }
  }
  S.proposals.push(p); S.pick = p; save(); render();
  if (S.zone?.status === 'done') {
    try { const M = await etaMatrix(ready(), [p]); p.etas = ready().map((_, i) => M[i][0]); p.ev = evaluate(p.etas, S.w); }
    catch (e) { toast(errMsg(e)); }
  }
  render(); fitMap();
}

/* ---------- langkah 3: tempat ---------- */
const placesKey = () => JSON.stringify([S.area && [S.area.lat, S.area.lng], ready().map((m) => [m.lat, m.lng, m.mode]), [...S.cats].sort(), level()]);
const includes = () => [...S.cats].flatMap((k) => CATS[k].inc);
async function computePlaces() {
  const key = placesKey();
  if (S.places && S.places.key === key && S.places.status === 'done') { rescorePlaces(); return; }
  const people = ready(), center = S.area;
  S.places = { key, status: 'loading', msg: `Mencari tempat di sekitar ${center.label}…` }; S.act = 0; render();
  try {
    const pois = await nearbyPOI(center, includes(), 25);
    pois.forEach((p) => { p.d = kmBetween(center, p); });
    let near = pois.filter((p) => p.d <= PLACE_RADIUS);
    if (near.length < 3) near = pois.filter((p) => p.d <= PLACE_RADIUS * 2);
    near = near.sort((a, b) => a.d - b.d).slice(0, 24);
    if (near.length) {
      S.places.msg = `Menghitung waktu tempuh ke ${near.length} tempat…`; render();
      const M = await etaMatrix(people, near);
      near.forEach((p, j) => { p.etas = people.map((_, i) => M[i][j]); eCache.set(p.id, p.etas); });
    }
    if (S.places?.key !== key) return;
    Object.assign(S.places, { status: 'done', all: near });
    rescorePlaces();
  } catch (e) {
    if (S.places?.key !== key) return;
    S.places = { key, status: 'error', msg: errMsg(e) }; render();
  }
}
function rescorePlaces() {
  const c = S.places;
  if (!c || c.status !== 'done') { render(); return; }
  const scored = c.all.map((p) => ({ ...p, ev: evaluate(p.etas || [], S.w) })).filter((p) => p.ev);
  scored.forEach((p) => { p.rank = p.ev.score + p.d * 1.5; });
  c.list = scored.sort((a, b) => a.rank - b.rank).slice(0, 8);
  render(); fitMap();
}
let exploreRun = 0;
async function loadExplore(q = S.explore.q || '') {
  if (!mapReady || S.step !== 3 || S.tab !== 'jel') return;
  const b = map.getBounds(), run = ++exploreRun;
  if (b.getEast() - b.getWest() > 0.35) { S.explore = { list: [], loading: false, msg: 'Zoom in dulu supaya tempatnya kelihatan.', q }; render(); return; }
  S.explore = { ...S.explore, loading: true, q }; renderBody();
  const list = await poiInView({ w: b.getWest(), s: b.getSouth(), e: b.getEast(), n: b.getNorth() }, includes(), q, q ? 20 : 25);
  if (run !== exploreRun) return;
  S.explore = { list, loading: false, q, msg: list.length ? '' : q ? `"${q}" tidak ketemu di area peta ini.` : 'Belum ada tempat tercatat di area peta ini. Geser peta atau ganti jenis tempat.' };
  render();
}
async function openPeek(p) {
  p.d = S.area ? kmBetween(S.area, p) : 0;
  S.peek = p;
  if (!p.etas && eCache.has(p.id)) p.etas = eCache.get(p.id);
  if (p.etas) p.ev = evaluate(p.etas, S.w);
  render(); snapTo(SNAP.peek);
  // pastikan tempatnya tidak tertutup panel; geser peta tanpa memuat ulang daftar tempat
  skipMove = true;
  try { map.easeTo({ center: [p.lng, p.lat], padding: isWide() ? { left: 420 } : { bottom: innerHeight * SNAP.peek, top: 60 }, duration: reduced() ? 0 : 500 }); } catch { skipMove = false; }
  if (!p.etas) {
    try {
      const M = await etaMatrix(ready(), [p]);
      p.etas = ready().map((_, i) => M[i][0]); eCache.set(p.id, p.etas); p.ev = evaluate(p.etas, S.w);
    } catch (e) { p.err = errMsg(e); }
    if (S.peek === p) render();
  }
}
function errMsg(e) {
  if (e?.name === 'AbortError') return 'Server peta lagi lambat. Coba lagi sebentar.';
  if (e?.message?.startsWith('HTTP')) return 'Server peta lagi sibuk (' + e.message + '). Coba lagi sebentar.';
  return e?.message || 'Gagal menghitung.';
}

/* ---------- room bersama (Supabase) ---------- */
const isHost = () => !!S.room && S.room.room.host === S.room.me;
const roomURL = () => location.origin + location.pathname + '#r=' + S.room.id;
const areaKey = (a) => (a.kind === 'rek' ? 'rek:' + a.label : String(a.id));
function voters(kind, key) {
  if (!S.room) return [];
  const ids = S.room.votes.filter((v) => v.kind === kind && v.target === String(key)).map((v) => v.user_id);
  return S.members.filter((m) => ids.includes(m.id));
}
const myVote = (kind) => S.room?.votes.find((v) => v.kind === kind && v.user_id === S.room.me)?.target ?? null;
const voterDots = (list) => (list.length ? `<span class="vdots">${list.map((m) => `<em style="background:${m.c}" title="${esc(m.name)}">${esc(m.name[0] || '?')}</em>`).join('')}<small>${list.length} vote</small></span>` : '');
async function vote(kind, key, label) {
  if (!S.room) return;
  const k = String(key);
  const mine = S.room.votes.find((v) => v.kind === kind && v.user_id === S.room.me);
  if (mine) mine.target = k; else S.room.votes.push({ kind, user_id: S.room.me, target: k });
  render(); toast(`Suaramu: ${label}`);
  try { await R.castVote(S.room.id, kind, k); } catch (e) { toast(e.message); }
}
function setMemberLoc(m, f) {
  if (S.room && m.me) {
    // dibulatkan ±100 m supaya alamat persis tidak ikut tersimpan
    f = { ...f, lat: +f.lat.toFixed(3), lng: +f.lng.toFixed(3) };
    R.upsertMe(S.room.id, f).catch((e) => toast(e.message));
  }
  Object.assign(m, f);
  resetDownstream(); changed();
}
function publishFinal() {
  if (!S.room || !isHost() || !S.final) return;
  const p = S.final;
  R.updateRoom(S.room.id, { place: { id: p.id, name: p.name, area: p.area, full: p.full, lat: p.lat, lng: p.lng, osmType: p.osmType, osmId: p.osmId, osmValue: p.osmValue }, stage: 'fix' }).catch((e) => toast(e.message));
}
let unwatch = null, roomSig = '';
async function enterRoom(id) {
  S.roomLoading = true; render();
  try {
    let name = 'Teman'; try { name = localStorage.getItem('jt-name') || name; } catch {}
    const d = await R.joinRoom(id, { name, mode: 'motor' });
    S.room = { id, ...d };
    unwatch = await R.watchRoom(id, refreshRoom);
    S.cats = new Set((d.room.cats || []).filter((k) => CATS[k]).length ? d.room.cats.filter((k) => CATS[k]) : ['kafe']);
    applyRoom(d);
    const me = S.members.find((m) => m.me);
    if (me && me.lat == null) { S.search = { id: String(me.id), q: '', results: [] }; render(); snapTo(0.9); toast('Isi nama dan lokasimu dulu ya'); }
  } catch (e) {
    toast(e.message || 'Gagal membuka room');
    history.replaceState(null, '', location.pathname);
  } finally { S.roomLoading = false; render(); }
}
// cadangan kalau koneksi realtime putus: muat ulang berkala selama tab terlihat
setInterval(() => { if (S.room && document.visibilityState === 'visible') refreshRoom(); }, 15000);
document.addEventListener('visibilitychange', () => { if (S.room && document.visibilityState === 'visible') refreshRoom(); });
async function refreshRoom() {
  if (!S.room) return;
  try { const d = await R.loadRoom(S.room.id); S.room = { id: S.room.id, ...d }; applyRoom(d); } catch {}
}
function applyRoom(d) {
  const host = d.room.host;
  const ms = [...d.members].sort((a, b) => (a.user_id === host ? -1 : b.user_id === host ? 1 : a.user_id < b.user_id ? -1 : 1));
  S.members = ms.map((m, i) => ({ id: m.user_id, name: m.name, area: m.area || '', lat: m.lat, lng: m.lng, mode: m.mode, me: m.user_id === d.me, c: COLORS[i % COLORS.length] }));
  S.example = false;
  if (d.room.meet_date) S.date = d.room.meet_date;
  if (d.room.meet_time) S.when = d.room.meet_time.slice(0, 5);
  const old = new Map(S.proposals.map((p) => [String(p.id), p]));
  S.proposals = d.proposals.map((p) => old.get('db' + p.id) || { id: 'db' + p.id, kind: 'usul', label: p.label, lat: p.lat, lng: p.lng, by: p.user_id, etas: null, ev: null });
  const sig = JSON.stringify([ms.map((m) => [m.user_id, m.lat, m.lng, m.mode]), S.date, S.when]);
  if (sig !== roomSig) {
    const first = !roomSig; roomSig = sig;
    if (!first) { resetDownstream(); if (S.step > 1) { S.step = 2; if (ready().length >= 2) computeZone(); } }
  }
  fillProposalEtas();
  followStage();
  if (!S.search) render();
}
async function fillProposalEtas() {
  if (S.zone?.status !== 'done') return;
  const todo = S.proposals.filter((p) => !p.etas && !p.pending);
  if (!todo.length) return;
  todo.forEach((p) => { p.pending = true; });
  try {
    const M = await etaMatrix(ready(), todo);
    todo.forEach((p, j) => { p.etas = ready().map((_, i) => M[i][j]); p.ev = evaluate(p.etas, S.w); });
  } catch {}
  todo.forEach((p) => { p.pending = false; });
  if (S.step === 2 && !S.search) render();
}
const same = (a, b) => a && b && Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6;
async function withEtas(p) {
  if (p.etas) return p;
  try { const M = await etaMatrix(ready(), [p]); p.etas = ready().map((_, i) => M[i][0]); p.ev = evaluate(p.etas, S.w); } catch {}
  return p;
}
let following = false;
async function followStage() {
  const r = S.room?.room;
  if (!r || following || ready().length < 2) return;
  following = true;
  try {
    if (r.area && !same(S.area, r.area)) {
      S.area = areas().find((a) => same(a, r.area)) || await withEtas({ ...r.area });
      S.areaFromRoom = true;
      S.places = null; S.final = null; S.tab = 'rek';
      if (!S.search) setStep(3);
    } else if (!r.area && S.step === 3 && !isHost() && S.areaFromRoom) {
      S.area = null; S.areaFromRoom = false; setStep(2);
    }
    if (r.place && !same(S.final, r.place) && S.area) {
      S.final = (S.places?.list || []).find((p) => same(p, r.place)) || await withEtas({ ...r.place });
      S.step = 3; render(); snapTo(SNAP.rek); setTimeout(fitMap, 340);
    } else if (!r.place && S.final && !isHost()) { S.final = null; render(); }
    if (!r.area && r.stage === 'daerah' && S.step === 1 && !isHost() && !S.search) setStep(2);
  } finally { following = false; }
}
async function makeRoom() {
  const me = S.members.find((m) => m.me) || S.members[0];
  if (!me.name || /^(kamu|\?)$/i.test(me.name.trim())) {
    const i = document.querySelector(`[data-name="${me.id}"]`);
    if (i) { i.focus(); i.select(); }
    toast('Ganti "Kamu" dengan namamu dulu, biar teman kenal');
    return;
  }
  const btn = document.getElementById('mkRoom'); if (btn) { btn.disabled = true; btn.textContent = 'Membuat…'; }
  try {
    const f = { name: me.name, mode: me.mode };
    if (me.lat != null) Object.assign(f, { area: me.area, lat: +me.lat.toFixed(3), lng: +me.lng.toFixed(3) });
    try { localStorage.setItem('jt-name', me.name); } catch {}
    const id = await R.createRoom({ date: S.date, time: S.when, cats: [...S.cats] }, f);
    history.replaceState(null, '', location.pathname + '#r=' + id);
    S.proposals = []; resetDownstream(); roomSig = '';
    await enterRoom(id);
    try { await navigator.clipboard.writeText(roomURL()); toast('Room dibuat dan link-nya disalin. Kirim ke grup ya!'); }
    catch { toast('Room dibuat! Ketuk "Salin link" lalu kirim ke grup.'); }
  } catch (e) { toast(e.message || 'Gagal membuat room'); render(); }
}
function leaveRoom() {
  if (unwatch) unwatch();
  history.replaceState(null, '', location.pathname);
  location.reload();
}
function vRoom1() {
  const n = ready().length, host = isHost();
  const waiting = S.members.filter((m) => m.lat == null).length;
  return `<div class="banner room"><span><b>Room ${esc(S.room.id)}</b> · ${S.members.length} orang${waiting ? `, ${waiting} belum isi lokasi` : ''}</span><span class="row"><button id="cpRoom">Salin link</button><button id="leaveRoom" class="ghost">Keluar</button></span></div>
  <h2>Siapa aja yang ikut?</h2>
  <p class="sub">Isi nama dan lokasimu sendiri. Teman yang buka link room muncul di sini otomatis.</p>
  ${S.members.map(memRow).join('')}
  <div class="lbl">Kapan ketemu?${host ? '' : ' <small>(diatur host)</small>'}</div>
  <div class="whenrow"><input type="date" id="date" value="${esc(S.date)}" min="${today()}" aria-label="Tanggal" ${host ? '' : 'disabled'}><input type="time" id="when" value="${esc(S.when)}" aria-label="Jam" ${host ? '' : 'disabled'}></div>
  <p class="trf ${level()}">${ICON.clock} Perkiraan: ${esc(TRAFFIC_LABEL[level()])}. Waktu tempuh ikut disesuaikan.</p>
  <div class="sticky"><button class="btn" data-go="2" ${n >= 2 ? '' : 'disabled'}>${n >= 2 ? (waiting ? `Lanjut tanpa ${waiting} orang` : 'Lanjut: cari daerah tengah') : 'Tunggu minimal 2 orang isi lokasi'}</button></div>`;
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
  const d = new Date(`${S.date}T12:00:00`), t = S.when.replace(':', '.');
  const short = S.date === today() || Number.isNaN(d.getTime()) ? t : `${d.toLocaleDateString('id-ID', { weekday: 'short' })} ${t}`;
  document.getElementById('roompill').innerHTML = `${S.room ? '<i class="live"></i>' : ''}<b>${S.members.length} orang</b> · ${esc(short)}`;
  const L = ['Geng', 'Daerah', 'Tempat'];
  steps.innerHTML = L.map((l, i) => `<button data-step="${i + 1}" class="${S.step === i + 1 ? 'on' : S.step > i + 1 ? 'done' : ''}"><i>${S.step > i + 1 ? '✓' : i + 1}</i>${l}</button>`).join('');
}
function renderBody() {
  body.innerHTML = S.roomLoading ? '<div class="loading"><span class="spin"></span><div><b>Membuka room…</b></div></div>' : S.search ? vSearch() : S.step === 1 ? v1() : S.step === 2 ? v2() : S.final ? vDone() : v3();
  if (S.search) { const i = document.getElementById('q'); if (i && document.activeElement !== i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if (S.step === 3 && !S.final && S.tab === 'rek') bindCards();
}
function render() {
  renderTop();
  document.getElementById('hint').hidden = !(S.step === 3 && S.tab === 'jel' && !S.peek && !S.final && !S.search);
  renderBody();
  drawMap(false);
}
const etaChips = (etas) => `<span class="etas">${ready().map((m, j) => `<span><em style="background:${m.c}">${esc(m.name[0] || '?')}</em>${etas?.[j] ?? '–'}</span>`).join('')}<span class="u">mnt</span></span>`;

function memRow(m) {
  if (S.room && !m.me) {
    return `<div class="mem"><div class="av" style="background:${m.c}">${esc(m.name[0] || '?')}</div>
    <div><b class="nm">${esc(m.name)}${m.id === S.room.room.host ? ' <small class="tag">host</small>' : ''}</b><span class="loc ${m.lat == null ? 'wait' : ''}">${ICON.pin}<span>${m.lat == null ? 'Belum isi lokasi' : esc(m.area)}</span></span></div>
    <span class="mode ro">${ICON[m.mode]}${MODES[m.mode]}</span><span></span></div>`;
  }
  return `<div class="mem"><div class="av" style="background:${m.c}">${esc(m.name[0] || '?')}</div>
  <div><input class="nm-in" data-name="${m.id}" value="${esc(m.name)}" aria-label="Nama" maxlength="20">
  <button class="loc ${m.lat == null ? 'empty' : ''}" data-loc="${m.id}">${ICON.pin}<span>${m.lat == null ? 'Pilih lokasi' : esc(m.area)}</span></button></div>
  <button class="mode" data-mode="${m.id}" aria-label="Ganti kendaraan ${esc(m.name)}">${ICON[m.mode]}${MODES[m.mode]}</button>
  ${m.me || S.room ? '<span></span>' : `<button class="x" data-rm="${m.id}" aria-label="Hapus ${esc(m.name)}">×</button>`}</div>`;
}
function v1() {
  const n = ready().length;
  if (S.room) return vRoom1();
  return `${S.example ? `<div class="banner">Ini contoh dari Surabaya. Ganti lokasi tiap orang dengan punya geng kamu. <button id="fresh">Mulai dari nol</button></div>` : ''}
  <h2>Siapa aja yang ikut?</h2>
  <p class="sub">Ketik nama daerah atau pakai GPS. Teman lain cuma melihat nama daerahnya.</p>
  ${S.members.map(memRow).join('')}
  <button id="addF" class="ghostbtn add">+ Tambah teman</button>
  ${R.roomsEnabled ? `<div class="roomcta"><div><b>Biar teman isi sendiri</b><small>Buat room, kirim link-nya ke grup. Tiap orang isi lokasinya dari HP masing-masing, lalu vote bareng.</small></div><button class="btn sm" id="mkRoom">Buat room</button></div>` : ''}
  <div class="lbl">Kapan ketemu?</div>
  <div class="whenrow"><input type="date" id="date" value="${esc(S.date)}" min="${today()}" aria-label="Tanggal"><input type="time" id="when" value="${esc(S.when)}" aria-label="Jam"></div>
  <p class="trf ${level()}">${ICON.clock} Perkiraan: ${esc(TRAFFIC_LABEL[level()])}. Waktu tempuh ikut disesuaikan.</p>
  <div class="sticky"><button class="btn" data-go="2" ${n >= 2 ? '' : 'disabled'}>${n >= 2 ? 'Lanjut: cari daerah tengah' : 'Isi lokasi minimal 2 orang'}</button></div>`;
}
function areaCard(a, i) {
  const on = a === S.pick;
  const tag = a.kind === 'usul' ? 'Usulan' : i === 0 ? 'Paling adil' : 'Alternatif';
  const meta = a.ev ? `Terlama <b>${a.ev.mx} mnt</b> · selisih ${a.ev.spread} mnt` : a.etas ? 'Tidak terjangkau semua orang' : 'Menghitung waktu tempuh…';
  return `<button class="ac ${on ? 'on' : ''}" data-area="${i}"><span class="rk ${a.kind}">${i + 1}</span>
  <span class="ac-m"><span class="ac-t"><b>${esc(a.label ?? 'Mencari nama…')}</b><small class="tag ${a.kind}">${tag}</small></span>
  <small>${meta}</small>${a.ev ? etaChips(a.etas) : ''}${voterDots(voters('area', areaKey(a)))}</span>
  ${a.ev ? `<span class="fair"><b>${fairScore(a.ev)}</b><small>skor adil</small></span>` : ''}</button>`;
}
function v2() {
  const Z = S.zone;
  if (!Z || Z.status === 'loading') return `<div class="loading"><span class="spin"></span><div><b>Lagi menghitung zona temu</b><br><span class="muted">${esc(Z?.msg || '')}</span></div></div>`;
  if (Z.status === 'error') return `<h2>Belum berhasil</h2><p class="sub">${esc(Z.msg)}</p><button class="btn" id="retry">Coba lagi</button>`;
  const A = areas(), p = S.pick;
  return `<h2>Sepakati daerahnya dulu</h2>
  <p class="sub">${esc(dayLabel())} · ${esc(TRAFFIC_LABEL[level()])}</p>
  <div class="alist">${A.map(areaCard).join('')}</div>
  <button class="ghostbtn add" data-loc="area">+ Usulkan daerah lain</button>
  <div class="lbl">Jangkauan tiap orang: <b id="rl" style="color:var(--ink)">${num(S.reach)} km</b></div>
  <input type="range" id="reach" min="${Z.reachMin}" max="${Z.reachMax}" step="0.5" value="${S.reach}" aria-label="Jangkauan tiap orang (km)">
  <div class="rng"><span>Paling sempit ${num(Z.reachMin)} km</span><span>Lebih longgar</span></div>
  <div class="tip" style="margin-top:12px"><div class="h">${SPARK} Cara bacanya</div>Lingkaran putus-putus = jangkauan <b>${num(S.reach)} km</b> dari tiap orang. Area ungu = irisannya, daerah yang terjangkau semua. Rekomendasi diambil dari titik di area ungu yang waktu tempuh terlamanya paling kecil. Titik terbaik: <b>${Z.tStar} menit</b>.</div>
  ${p?.ev ? `<p class="note">${esc(p.label || '')}: rata-rata ${Math.round(p.ev.avg)} mnt, indeks keadilan Jain ${num(jain(p.etas), 2)} (1 = semua sama). Sudah termasuk perkiraan ${esc(TRAFFIC_LABEL[level()])}.</p>` : ''}
  ${S.room ? roomSticky2(p) : `<div class="sticky"><button class="btn" id="agree" ${p?.ev ? '' : 'disabled'}>${p ? `Sepakat di ${esc(p.label || 'sini')}` : 'Pilih daerah dulu'}</button></div>`}`;
}
function roomSticky2(p) {
  const voted = p && myVote('area') === areaKey(p);
  const voteBtn = `<button class="btn ${voted ? 'voted' : ''}" id="voteArea" ${p?.ev ? '' : 'disabled'}>${voted ? '✓ Kamu vote ini' : p ? `Vote ${esc(p.label || 'ini')}` : 'Pilih daerah'}</button>`;
  if (!isHost()) return `<div class="sticky">${voteBtn}<p class="note" style="margin:6px 0 0;text-align:center">Host yang menetapkan daerahnya setelah semua vote.</p></div>`;
  return `<div class="sticky two">${voteBtn}<button class="btn ghost" id="agree" ${p?.ev ? '' : 'disabled'}>Tetapkan</button></div>`;
}
function vSearch() {
  const s = S.search, m = S.members.find((x) => String(x.id) === String(s.id));
  const isArea = s.id === 'area';
  const title = isArea ? 'Usulkan daerah' : `Lokasi ${esc(m?.name || '')}`;
  let list = '';
  if (s.loading) list = '<div class="muted">Mencari…</div>';
  else if (s.error) list = `<div class="muted">${esc(s.error)}</div>`;
  else if (s.results?.length) list = s.results.map((r, i) => `<button class="res" data-pick="${i}"><b>${esc(r.name)}</b><span>${esc(r.full || r.area)}</span></button>`).join('');
  else if (s.q.length >= 3) list = `<div class="muted">Tidak ketemu. Coba nama ${isArea ? 'kecamatan atau kelurahan' : 'kecamatan, kampus, atau mal terdekat'}.</div>`;
  return `<div class="srch"><button class="back" id="closeS" aria-label="Kembali">‹</button><h2 style="margin:0">${title}</h2></div>
  <input id="q" class="qin" placeholder="${isArea ? 'Nama daerah, mis. Ketintang, Gubeng' : 'Ketik nama daerah, kampus, mal…'}" value="${esc(s.q)}" autocomplete="off" enterkeyhint="search">
  ${!isArea && m?.me ? `<button class="gps" id="gps">${ICON.gps} ${s.gps ? esc(s.gps) : 'Pakai lokasiku sekarang (GPS)'}</button>` : ''}
  <div class="results">${list}</div>
  <p class="note">${isArea ? 'Cukup nama daerah, bukan nama kafe. Kafenya dipilih di langkah berikutnya. ' : ''}Pencarian: Photon · Data © kontributor OpenStreetMap</p>`;
}
function bars(p) {
  return `<div class="bars">${ready().map((m, j) => `<div class="bar"><div class="av s" style="background:${m.c}">${esc(m.name[0] || '?')}</div><div class="tr"><i style="width:${Math.min(100, (p.etas[j] / Math.max(60, p.ev.mx)) * 100)}%;background:${m.c}"></i></div><b>${p.etas[j]} mnt</b></div>`).join('')}</div>`;
}
const osmLink = (p) => `https://www.openstreetmap.org/${{ N: 'node', W: 'way', R: 'relation' }[p.osmType] || 'node'}/${p.osmId}`;
function card(p, i) {
  const fs = fairScore(p.ev);
  return `<article class="pc ${i === S.act ? 'act' : ''}" data-i="${i}"><div class="top"><div class="rk">${i + 1}</div><div><h3>${esc(p.name)}</h3><div class="meta">${esc(VALUE_LABEL[p.osmValue] || p.osmValue)} · ${esc(p.area)} · ${num(p.d)} km dari pusat daerah</div></div>
  <div class="fair"><b style="color:${fs >= 85 ? 'var(--ok)' : fs >= 70 ? 'var(--ink)' : 'var(--mg)'}">${fs}</b><small>skor adil</small></div></div>
  ${bars(p)}
  ${voterDots(voters('place', p.id))}
  <div class="vote">${placeButtons(p, `data-vote-place="${i}"`, `data-choose="${i}"`)}<a class="mini" href="${osmLink(p)}" target="_blank" rel="noopener">Lihat di OSM</a></div></article>`;
}
function placeButtons(p, voteAttr, chooseAttr) {
  if (!S.room) return `<button class="btn" ${chooseAttr}>Pilih tempat ini</button>`;
  const voted = myVote('place') === String(p.id);
  const v = `<button class="btn ${voted ? 'voted' : ''}" ${voteAttr}>${voted ? '✓ Vote-mu' : 'Vote'}</button>`;
  return isHost() ? v + `<button class="btn ghost" ${chooseAttr}>Tetapkan</button>` : v;
}
function v3() {
  const chips = `<div class="chips">${Object.entries(CATS).map(([k, c]) => `<button class="chip ${S.cats.has(k) ? 'on' : ''}" data-cat="${k}">${c.l}</button>`).join('')}</div>`;
  const head = `<div class="areahead"><div><small>Daerah yang disepakati</small><b>${esc(S.area.label)}</b></div>${!S.room || isHost() ? '<button class="ghostbtn sm" id="chgArea">Ganti</button>' : ''}</div>
  <div class="seg"><button data-tab="rek" class="${S.tab === 'rek' ? 'on' : ''}">Rekomendasi</button><button data-tab="jel" class="${S.tab === 'jel' ? 'on' : ''}">Jelajahi peta</button></div>`;
  if (S.tab === 'jel') return head + vExplore(chips);
  const ai = `<div class="ai"><label>${SPARK} Ceritain maunya</label><form id="aiForm"><input id="aiIn" placeholder="mis. ngopi sambil nugas, yang adil buat semua" value="${esc(S.aiText)}" autocomplete="off" enterkeyhint="done"><button aria-label="Terapkan">${SPARK}</button></form><small>Masih simulasi sederhana, belum pakai model AI.</small></div>`;
  const c = S.places;
  let main;
  if (!c || c.status === 'loading') main = `<div class="loading"><span class="spin"></span><div><b>Lagi mencari tempat</b><br><span class="muted">${esc(c?.msg || '')}</span></div></div>`;
  else if (c.status === 'error') main = `<p class="sub" style="margin-top:12px">${esc(c.msg)}</p><button class="btn" id="retry">Coba lagi</button>`;
  else if (!c.list?.length) main = `<p class="sub" style="margin-top:12px">Belum ketemu ${[...S.cats].map((k) => CATS[k].l.toLowerCase()).join('/')} yang tercatat di OpenStreetMap dekat ${esc(S.area.label)}. Coba jenis tempat lain, atau jelajahi peta sendiri.</p><button class="btn ghost" data-tab="jel">Jelajahi peta</button>`;
  else main = `<div class="nav"><span><b style="color:var(--ink)">${c.list.length} tempat</b> · urut dari yang paling adil</span><span class="row"><button data-nav="-1" aria-label="Sebelumnya">‹</button><button data-nav="1" aria-label="Berikutnya">›</button></span></div>
  <div class="cards" id="cards" tabindex="0">${c.list.map(card).join('')}</div>
  <p class="note">Waktu tempuh dari Valhalla (OpenStreetMap) dengan perkiraan ${esc(TRAFFIC_LABEL[level()])}. Angkutan umum masih perkiraan.</p>`;
  return head + ai + chips + main;
}
function vExplore(chips) {
  const x = S.explore, p = S.peek;
  let peek = '';
  if (p) {
    const body = p.ev ? bars(p) : p.err ? `<p class="sub">${esc(p.err)}</p>` : p.etas ? '<p class="sub">Tempat ini tidak terjangkau semua orang.</p>' : '<div class="muted row"><span class="spin sm"></span> Menghitung waktu tempuh…</div>';
    peek = `<article class="pc act peek"><div class="top"><div><h3>${esc(p.name)}</h3><div class="meta">${esc(VALUE_LABEL[p.osmValue] || 'Tempat')} · ${esc(p.area)}${S.area ? ` · ${num(p.d)} km dari ${esc(S.area.label)}` : ''}</div></div>
    ${p.ev ? `<div class="fair"><b>${fairScore(p.ev)}</b><small>skor adil</small></div>` : ''}<button class="x" id="closePeek" aria-label="Tutup">×</button></div>
    ${body}
    ${voterDots(voters('place', p.id))}
    <div class="vote">${p.ev ? placeButtons(p, 'id="votePeek"', 'id="choosePeek"') : ''}<a class="mini" href="${osmLink(p)}" target="_blank" rel="noopener">Lihat di OSM</a></div></article>`;
  }
  const status = x.loading ? '<span class="spin sm"></span> Memuat tempat di area peta…' : x.msg ? esc(x.msg) : `<b style="color:var(--ink)">${x.list.length} tempat</b> di area peta ini. Ketuk titiknya buat lihat waktu tempuh tiap orang.`;
  return `${peek}<form id="exForm" class="exs"><input id="exIn" class="qin" placeholder="Cari nama tempat di area peta ini" value="${esc(x.q || '')}" autocomplete="off" enterkeyhint="search">${x.q ? '<button type="button" id="exClear" class="back" aria-label="Hapus pencarian">×</button>' : ''}</form>
  ${x.q ? '' : chips}
  <p class="status">${status}</p>`;
}
function hhmm(min) { const [h, m] = S.when.split(':').map(Number); const t = (h * 60 + m - min + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + '.' + String(t % 60).padStart(2, '0'); }
function summary(p) { return `Ketemuan di ${p.name} (${p.area}), ${dayLabel()}.\n` + ready().map((m, j) => `${m.name}: berangkat ${hhmm(p.etas[j] + 5)} (${p.etas[j]} mnt, ${MODES[m.mode].toLowerCase()})`).join('\n') + `\nPeta: https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(5)},${p.lng.toFixed(5)}\nvia ${APP.name}`; }
function vDone() {
  const p = S.final;
  const gm = `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
  return `<div class="final"><div class="big"><small>Fix, ketemu di</small><h3>${esc(p.name)}</h3><div style="font-size:14px;opacity:.85">${esc(p.full || p.area)} · ${esc(dayLabel())}</div></div>
  <div class="lbl" style="margin-top:0">Jam berangkat biar nggak telat</div>
  ${ready().map((m, j) => `<div class="dep"><div class="av s" style="width:28px;height:28px;background:${m.c}">${esc(m.name[0] || '?')}</div><div><b>${esc(m.name)}</b> <span class="muted" style="font-size:13px">· ${MODES[m.mode]} ${p.etas[j]} mnt</span></div><b>${hhmm(p.etas[j] + 5)}</b></div>`).join('')}
  <p class="note">Sudah termasuk perkiraan ${esc(TRAFFIC_LABEL[level()])} dan cadangan 5 menit.</p>
  <div class="acts"><a class="btn" href="https://wa.me/?text=${encodeURIComponent(summary(p))}" target="_blank" rel="noopener">Kirim ke grup WhatsApp</a>
  <a class="btn ghost" href="${gm}" target="_blank" rel="noopener">Buka di Google Maps</a>
  <button class="btn ghost" id="cpWA">Salin ringkasan</button>
  ${!S.room || isHost() ? '<button class="btn ghost" id="redo">Pilih tempat lain</button>' : '<p class="note">Ditetapkan oleh host room.</p>'}</div></div>`;
}

/* ---------- kartu ---------- */
function bindCards() {
  const c = document.getElementById('cards'); if (!c) return; let tm;
  c.addEventListener('scroll', () => { clearTimeout(tm); tm = setTimeout(() => { const cs = [...c.children], mid = c.scrollLeft + c.clientWidth / 2; let bi = 0, bd = 1e9; cs.forEach((x, i) => { const d = Math.abs(x.offsetLeft + x.offsetWidth / 2 - mid); if (d < bd) { bd = d; bi = i; } }); if (bi !== S.act) { S.act = bi; cs.forEach((x, i) => x.classList.toggle('act', i === bi)); drawMap(false); } }, 80); });
  c.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); goCard(e.key === 'ArrowRight' ? 1 : -1); } });
}
function goCard(d) { const c = document.getElementById('cards'); if (!c) return; const i = Math.max(0, Math.min(c.children.length - 1, S.act + d)); c.children[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }

/* ---------- event ---------- */
let tt; function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2200); }
async function copy(t, msg) {
  try { await navigator.clipboard.writeText(t); toast(msg); return true; }
  catch {
    if (navigator.share) { try { await navigator.share({ title: APP.name, url: t }); return true; } catch {} }
    toast('Tidak bisa menyalin di sini'); return false;
  }
}
const SNAP = { 1: 0.54, 2: 0.58, rek: 0.62, jel: 0.36, peek: 0.5 };
function setStep(n) {
  if (n >= 2 && ready().length < 2) { toast('Isi lokasi minimal 2 orang dulu'); n = 1; }
  if (n === 3 && !S.area) {
    if (S.pick?.ev) S.area = S.pick;
    else { toast('Sepakati daerahnya dulu'); n = 2; }
  }
  S.step = n; S.search = null; S.final = null; render(); body.scrollTop = 0;
  snapTo(n === 3 ? SNAP[S.tab] : SNAP[n]);
  setTimeout(fitMap, 340);
  if (n === 2) { computeZone(); if (S.room && isHost() && S.room.room.stage === 'lobi') R.updateRoom(S.room.id, { stage: 'daerah' }).catch(() => {}); }
  if (n === 3) enterTab();
}
function enterTab() {
  if (S.tab === 'rek') { computePlaces(); return; }
  S.peek = null; S.explore = { list: [], loading: false, msg: '', q: '' }; render();
  try { map.flyTo({ center: [S.area.lng, S.area.lat], zoom: 14.2, padding: innerWidth >= 900 ? { left: 420 } : { bottom: innerHeight * SNAP.jel }, duration: reduced() ? 0 : 700 }); } catch {}
  setTimeout(() => loadExplore(), reduced() ? 50 : 800);
}
function changed() { save(); render(); fitMap(); }
function resetDownstream() { S.zone = null; S.pick = null; S.area = null; S.places = null; S.final = null; S.peek = null; eCache.clear(); }
let sq;
async function runSearch() {
  const s = S.search; if (!s) return;
  const q = s.q.trim();
  if (q.length < 3) { s.results = []; s.loading = false; renderBody(); return; }
  s.loading = true; s.error = null; renderBody();
  const near = ready()[0] || null;
  try { const r = await (s.id === 'area' ? searchAreas : searchPlaces)(q, near); if (S.search === s && s.q.trim() === q) { s.results = r; s.loading = false; renderBody(); } }
  catch { if (S.search === s) { s.loading = false; s.error = 'Pencarian gagal. Cek koneksi lalu coba lagi.'; renderBody(); } }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.step) setStep(+d.step);
  else if (d.go) setStep(+d.go);
  else if (d.loc) { S.search = { id: d.loc, q: '', results: [] }; render(); snapTo(0.9); }
  else if (d.pick != null) {
    const s = S.search, r = s?.results?.[+d.pick]; if (!r) return;
    S.search = null; snapTo(SNAP[S.step] || 0.54);
    if (s.id === 'area') { addProposal(r); return; }
    const m = S.members.find((x) => String(x.id) === String(s.id));
    if (m) setMemberLoc(m, { lat: r.lat, lng: r.lng, area: r.area || r.name });
  }
  else if (b.id === 'closeS') { S.search = null; snapTo(SNAP[S.step] || 0.54); render(); }
  else if (b.id === 'gps') {
    if (!navigator.geolocation) { toast('Browser ini tidak mendukung GPS'); return; }
    const s = S.search; s.gps = 'Mengambil lokasi…'; renderBody();
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      let area = 'Lokasiku';
      try { area = await reverseArea(lat, lng); } catch {}
      const m = S.members.find((x) => String(x.id) === String(s.id));
      S.search = null; snapTo(SNAP[1]);
      if (m) setMemberLoc(m, { lat, lng, area });
    }, (err) => { if (S.search === s) { s.gps = err.code === 1 ? 'Izin lokasi ditolak. Ketik nama daerah aja.' : 'Lokasi belum didapat. Coba lagi.'; renderBody(); } }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  else if (d.mode) { const m = S.members.find((x) => String(x.id) === d.mode), o = Object.keys(MODES); if (!m || (S.room && !m.me)) return; m.mode = o[(o.indexOf(m.mode) + 1) % o.length]; if (S.room) R.upsertMe(S.room.id, { mode: m.mode }).catch((e) => toast(e.message)); resetDownstream(); changed(); }
  else if (d.rm) { S.members = S.members.filter((x) => x.id != d.rm); resetDownstream(); changed(); }
  else if (b.id === 'addF') { if (S.members.length >= 12) { toast('Maksimal 12 orang'); return; } const i = S.members.length; const m = mkMember({ name: 'Teman ' + i, mode: 'motor' }, i); S.members.push(m); S.example = false; S.search = { id: m.id, q: '', results: [] }; save(); render(); snapTo(0.9); }
  else if (b.id === 'fresh') { nid = 1; S.members = [mkMember({ name: 'Kamu', me: true, mode: 'motor' }, 0)]; S.proposals = []; S.example = false; resetDownstream(); changed(); }
  else if (d.area != null) { S.pick = areas()[+d.area]; render(); }
  else if (b.id === 'agree') {
    if (!S.pick?.ev) return;
    if (S.room) R.updateRoom(S.room.id, { area: { label: S.pick.label, lat: S.pick.lat, lng: S.pick.lng }, place: null, stage: 'tempat' }).catch((e) => toast(e.message));
    S.area = S.pick; S.places = null; S.tab = 'rek'; setStep(3);
  }
  else if (b.id === 'voteArea') { if (S.pick?.ev) vote('area', areaKey(S.pick), S.pick.label); }
  else if (d.votePlace != null) { const p = S.places?.list?.[+d.votePlace]; if (p) vote('place', p.id, p.name); }
  else if (b.id === 'votePeek') { if (S.peek) vote('place', S.peek.id, S.peek.name); }
  else if (b.id === 'mkRoom') makeRoom();
  else if (b.id === 'chgArea') { if (S.room && isHost()) R.updateRoom(S.room.id, { area: null, place: null, stage: 'daerah' }).catch((e) => toast(e.message)); S.area = null; setStep(2); }
  else if (b.id === 'leaveRoom') leaveRoom();
  else if (d.tab) { if (S.tab !== d.tab) { S.tab = d.tab; S.peek = null; render(); snapTo(SNAP[S.tab]); enterTab(); } }
  else if (d.cat) {
    S.cats.has(d.cat) ? S.cats.delete(d.cat) : S.cats.add(d.cat);
    if (!S.cats.size) S.cats.add(d.cat);
    S.places = null; save();
    if (S.step === 3 && S.tab === 'rek') computePlaces();
    else if (S.step === 3) { S.peek = null; loadExplore(); }
    else render();
  }
  else if (d.nav) goCard(+d.nav);
  else if (d.choose != null) { S.final = S.places.list[+d.choose]; publishFinal(); render(); body.scrollTop = 0; fitMap(); }
  else if (b.id === 'choosePeek') { S.final = S.peek; publishFinal(); render(); body.scrollTop = 0; snapTo(SNAP.rek); setTimeout(fitMap, 340); }
  else if (b.id === 'closePeek') { S.peek = null; render(); snapTo(SNAP.jel); }
  else if (b.id === 'exClear') { S.peek = null; loadExplore(''); }
  else if (b.id === 'retry') { if (S.step === 2) { S.zone = null; computeZone(); } else { S.places = null; computePlaces(); } }
  else if (b.id === 'redo') { if (S.room && isHost()) R.updateRoom(S.room.id, { place: null, stage: 'tempat' }).catch((e) => toast(e.message)); S.final = null; render(); snapTo(SNAP[S.tab]); if (S.tab === 'rek') setTimeout(fitMap, 340); }
  else if (b.id === 'cpWA') copy(summary(S.final), 'Ringkasan disalin');
  else if (b.id === 'shareTop' || b.id === 'cpRoom') S.room ? copy(roomURL(), 'Link room disalin. Kirim ke grup supaya teman isi lokasinya sendiri.') : copy(shareURL(), 'Link geng disalin. Teman yang buka akan lihat lokasi yang sama.');
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'q' && S.search) { S.search.q = t.value; clearTimeout(sq); sq = setTimeout(runSearch, 350); }
  else if (t.dataset.name) { const m = S.members.find((x) => String(x.id) === t.dataset.name); m.name = t.value.slice(0, 20) || '?'; save(); drawMap(false); }
  else if (t.id === 'reach') { S.reach = +t.value; document.getElementById('rl').textContent = num(S.reach) + ' km'; drawMap(false); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'reach') { S.reach = +t.value; pickAreas(); render(); fitMap(); }
  else if (t.id === 'when' || t.id === 'date') {
    if (t.id === 'when' && /^\d\d:\d\d$/.test(t.value)) S.when = t.value;
    if (t.id === 'date' && /^\d{4}-\d\d-\d\d$/.test(t.value)) S.date = t.value;
    resetDownstream(); save(); render();
    if (S.room && isHost()) R.updateRoom(S.room.id, { meet_date: S.date, meet_time: S.when }).catch((e) => toast(e.message));
  }
  else if (t.dataset.name) {
    if (S.room) { const v = t.value.trim().slice(0, 20) || 'Teman'; try { localStorage.setItem('jt-name', v); } catch {} R.upsertMe(S.room.id, { name: v }).catch((e) => toast(e.message)); }
    render();
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'exForm') { S.peek = null; loadExplore(document.getElementById('exIn').value.trim()); return; }
  if (e.target.id !== 'aiForm') return;
  const v = document.getElementById('aiIn').value.trim(); if (!v) return;
  const r = parseAI(v); S.aiText = v; S.cats = r.cats; if (r.w != null) S.w = r.w; S.places = null; save();
  toast('Diterapkan: ' + [...r.cats].map((k) => CATS[k].l).join(', '));
  computePlaces();
});

/* ---------- bottom sheet ---------- */
const grab = document.getElementById('grab'); let dr = null, snap = 0.54;
const isWide = () => innerWidth >= 900;
function snapTo(f) { if (isWide()) return; snap = f; sheet.style.height = Math.round(innerHeight * f) + 'px'; document.documentElement.style.setProperty('--sheet-h', Math.round(innerHeight * f) + 'px'); }
grab.addEventListener('pointerdown', (e) => { if (isWide() || e.target.closest('button')) return; dr = { y: e.clientY, h: sheet.offsetHeight, m: 0 }; grab.setPointerCapture(e.pointerId); });
grab.addEventListener('pointermove', (e) => { if (!dr) return; const dy = e.clientY - dr.y; dr.m = Math.max(dr.m, Math.abs(dy)); if (dr.m < 6) return; sheet.classList.add('drag'); sheet.style.height = Math.max(120, Math.min(innerHeight * 0.92, dr.h - dy)) + 'px'; });
grab.addEventListener('pointerup', () => { if (!dr) return; sheet.classList.remove('drag'); if (dr.m >= 6) { const f = sheet.offsetHeight / innerHeight; snapTo([0.3, 0.42, 0.54, 0.66, 0.9].sort((a, b) => Math.abs(a - f) - Math.abs(b - f))[0]); if (!(S.step === 3 && S.tab === 'jel')) setTimeout(fitMap, 340); } dr = null; });
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { snapTo(snap); if (!(S.step === 3 && S.tab === 'jel')) fitMap(); }, 150); });

load(); snapTo(SNAP[1]); render(); setTimeout(fitMap, 50);
{
  const m = location.hash.match(/^#r=([a-z0-9]{6,12})$/);
  if (m && R.roomsEnabled) enterRoom(m[1]);
  else if (m) toast('Fitur room belum aktif di versi ini.');
}
