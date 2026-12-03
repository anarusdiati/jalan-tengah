// Geometri untuk zona temu. Semua hitungan di bidang datar lokal (km),
// diproyeksikan equirectangular di sekitar titik acuan: akurat untuk jarak dalam satu kota/provinsi.

const R_EARTH = 6371;
const toRad = (d) => (d * Math.PI) / 180;

/** Jarak haversine (km) antara dua titik {lat, lng}. */
export function haversine(a, b) {
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}

/** Proyeksi lokal: lat/lng ↔ x/y (km) di sekitar ref. */
export function projector(ref) {
  const kx = 111.32 * Math.cos(toRad(ref.lat)), ky = 110.57;
  return {
    to: (p) => ({ x: (p.lng - ref.lng) * kx, y: (p.lat - ref.lat) * ky }),
    from: (q) => ({ lat: ref.lat + q.y / ky, lng: ref.lng + q.x / kx }),
  };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const EPS = 1e-7;
const inC = (c, p) => c && dist(c, p) <= c.r + EPS;
function circle2(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: dist(a, b) / 2 };
}
function circle3(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < EPS) {
    // segaris: lingkaran dari pasangan terjauh
    return [circle2(a, b), circle2(a, c), circle2(b, c)].reduce((m, x) => (x.r > m.r ? x : m));
  }
  const a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y;
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  return { x, y, r: dist({ x, y }, a) };
}

/**
 * Lingkaran pelingkup terkecil (algoritma Welzl, versi iteratif).
 * Pusatnya = titik yang jarak terjauhnya ke semua orang paling kecil (masalah 1-center / minimax).
 */
export function smallestEnclosingCircle(points) {
  let c = null;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (inC(c, p)) continue;
    c = { x: p.x, y: p.y, r: 0 };
    for (let j = 0; j < i; j++) {
      const q = points[j];
      if (inC(c, q)) continue;
      c = circle2(p, q);
      for (let k = 0; k < j; k++) {
        if (!inC(c, points[k])) c = circle3(p, q, points[k]);
      }
    }
  }
  return c;
}

/** Lingkaran sebagai poligon cembung (n sisi). */
export function circlePolygon(cx, cy, r, n = 72) {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * 2 * Math.PI;
    return { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
  });
}

/** Potong poligon subjek dengan poligon cembung (Sutherland–Hodgman). */
export function clipConvex(subject, clip) {
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const side = (p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    const inter = (p, q) => {
      const sp = side(p), sq = side(q), t = sp / (sp - sq);
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const pin = side(p) >= 0, qin = side(q) >= 0;
      if (pin) out.push(p);
      if (pin !== qin) out.push(inter(p, q));
    }
  }
  return out;
}

/** Irisan semua lingkaran berjari-jari r di sekitar tiap titik. Kosong = tidak beririsan. */
export function circlesIntersection(points, r) {
  if (!points.length) return [];
  let poly = circlePolygon(points[0].x, points[0].y, r);
  for (let i = 1; i < points.length && poly.length; i++) poly = clipConvex(poly, circlePolygon(points[i].x, points[i].y, r));
  return poly;
}

export function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Grid heksagonal di dalam lingkaran (pusat, jari-jari), jarak antar titik `step` km. */
export function hexGrid(cx, cy, R, step) {
  const pts = [];
  const rows = Math.ceil(R / (step * 0.866));
  for (let row = -rows; row <= rows; row++) {
    const y = cy + row * step * 0.866;
    const cols = Math.ceil(R / step) + 1;
    for (let col = -cols; col <= cols; col++) {
      const x = cx + (col + (row % 2 ? 0.5 : 0)) * step;
      if (Math.hypot(x - cx, y - cy) <= R) pts.push({ x, y });
    }
  }
  return pts;
}

/** Indeks keadilan Jain: 1 = semua sama, 1/n = satu orang menanggung semuanya. */
export function jain(values) {
  const s = values.reduce((a, b) => a + b, 0), s2 = values.reduce((a, b) => a + b * b, 0);
  return s2 ? (s * s) / (values.length * s2) : 1;
}
