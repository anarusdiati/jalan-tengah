// Zona temu: gabungan matematika jarak (lingkaran jangkauan + irisannya) dan waktu tempuh.
//
// 1. Lingkaran pelingkup terkecil (Welzl) dari lokasi semua orang. Jari-jarinya r* adalah
//    jangkauan minimum supaya lingkaran jangkauan tiap orang masih punya irisan (tepat satu titik).
// 2. Dengan jangkauan R ≥ r*, irisan semua lingkaran = daerah yang jaraknya ≤ R dari setiap orang.
// 3. Di dalam irisan disebar grid heksagonal, lalu dihitung waktu tempuh tiap orang ke tiap titik.
//    Titik dengan waktu terlama paling kecil = solusi minimax waktu tempuh (T*).
import { projector, smallestEnclosingCircle, hexGrid, circlesIntersection, circlePolygon, pointInPolygon } from './geo.js';

const MAX_GRID = 88; // + usulan, tetap di bawah batas Valhalla 100 tujuan per permintaan

export function buildZone(people) {
  const ref = {
    lat: people.reduce((a, p) => a + p.lat, 0) / people.length,
    lng: people.reduce((a, p) => a + p.lng, 0) / people.length,
  };
  const P = projector(ref);
  const pts = people.map((p) => P.to(p));
  const mec = smallestEnclosingCircle(pts);
  const rMin = Math.max(1, mec.r);
  const Rg = Math.max(2.5, rMin * 1.7);
  let grid = hexGrid(mec.x, mec.y, Rg, Rg * 0.205);
  grid.sort((a, b) => Math.hypot(a.x - mec.x, a.y - mec.y) - Math.hypot(b.x - mec.x, b.y - mec.y));
  grid = grid.slice(0, MAX_GRID).map((q) => ({ ...q, ...P.from(q) }));
  // jangkauan minimum yang dijamin menghasilkan irisan (poligon 72 sisi sedikit lebih kecil dari lingkaran)
  const reachMin = Math.ceil((rMin * 1.02 + 0.1) * 2) / 2;
  const reachMax = Math.max(reachMin + 1, Math.floor(Rg * 2) / 2);
  const reachDefault = Math.min(reachMax, Math.ceil(rMin * 1.3 * 2) / 2);
  return { P, pts, mec, rMin, Rg, grid, reachMin, reachMax, reachDefault, center: P.from(mec) };
}

/** Irisan lingkaran jangkauan (bidang xy, km). */
export function zonePolygon(Z, reach) {
  return circlesIntersection(Z.pts, reach);
}

export function inPoly(q, poly) {
  return poly.length > 2 && pointInPolygon(q, poly);
}

/** Lingkaran jangkauan tiap orang sebagai GeoJSON. */
export function reachFeatures(Z, reach, colors) {
  return Z.pts.map((q, i) => ({
    type: 'Feature',
    properties: { color: colors[i] },
    geometry: { type: 'Polygon', coordinates: [closeRing(circlePolygon(q.x, q.y, reach).map((v) => Z.P.from(v)))] },
  }));
}

export function polyFeature(P, poly) {
  if (poly.length < 3) return null;
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closeRing(poly.map((v) => P.from(v)))] } };
}

/** Lingkaran berjari-jari r km di sekitar titik lat/lng. */
export function ringFeature(center, r) {
  const P = projector(center);
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closeRing(circlePolygon(0, 0, r).map((v) => P.from(v)))] } };
}

function closeRing(ll) {
  const c = ll.map((p) => [p.lng, p.lat]);
  c.push(c[0]);
  return c;
}

/**
 * Pilih beberapa titik terbaik yang saling berjauhan (supaya rekomendasinya beda daerah).
 * pool: titik dengan .ev (hasil evaluate). sep: jarak minimum antar titik (km).
 */
export function pickSpread(pool, sep, n = 3) {
  const sorted = [...pool].sort((a, b) => a.ev.score - b.ev.score);
  const out = [];
  for (const g of sorted) {
    if (out.every((o) => Math.hypot(o.x - g.x, o.y - g.y) >= sep)) out.push(g);
    if (out.length >= n) break;
  }
  return out;
}
