// Cara Jalan Tengah memilih titik ketemu.
// 1. Titik tengah garis lurus (rata-rata koordinat).
// 2. Sebar kandidat di sekitarnya (grid heksagonal).
// 3. Hitung waktu tempuh tiap orang ke tiap kandidat.
// 4. Skor = w × waktu terlama + (1 − w) × rata-rata. Skor terkecil menang.
import { kmBetween } from './osm.js';

export function centroid(pts) {
  const n = pts.length;
  return { lat: pts.reduce((a, p) => a + p.lat, 0) / n, lng: pts.reduce((a, p) => a + p.lng, 0) / n };
}

/** Kandidat dalam lingkaran di sekitar titik tengah. Titik tengah selalu kandidat pertama. */
export function candidates(people, target = 36) {
  const c = centroid(people);
  const far = Math.max(...people.map((p) => kmBetween(c, p)));
  const R = Math.min(25, Math.max(1.5, far * 0.6));
  const step = R / 3.3;
  const kmLat = 1 / 110.57;
  const kmLng = 1 / (111.32 * Math.cos((c.lat * Math.PI) / 180));
  const out = [{ ...c, isCentroid: true }];
  for (let row = -4; row <= 4; row++) {
    const dy = row * step * 0.866;
    for (let col = -4; col <= 4; col++) {
      const dx = (col + (row % 2 ? 0.5 : 0)) * step;
      if ((dx === 0 && dy === 0) || Math.hypot(dx, dy) > R) continue;
      out.push({ lat: c.lat + dy * kmLat, lng: c.lng + dx * kmLng });
    }
  }
  return out.slice(0, target);
}

export function evaluate(etas, w) {
  const e = etas.filter((v) => v != null);
  if (e.length !== etas.length || !e.length) return null;
  const mx = Math.max(...e), mn = Math.min(...e), avg = e.reduce((a, b) => a + b, 0) / e.length;
  return { e: etas, mx, mn, avg, spread: mx - mn, score: w * mx + (1 - w) * avg };
}

/** Skor adil 0–100 untuk ditampilkan: turun kalau selisih besar atau ada yang lama sekali. */
export function fairScore(ev) {
  return Math.max(0, Math.min(100, Math.round(100 - ev.spread * 1.1 - Math.max(0, ev.mx - 50) * 0.5)));
}
