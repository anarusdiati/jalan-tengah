// Klien layanan OpenStreetMap yang gratis dan open source.
// - Photon (komoot): cari nama tempat, GPS → nama daerah, cari kafe/toko buku/dll.
// - Valhalla (FOSSGIS): matriks waktu tempuh.
// Server publik ini gratis dengan batas pemakaian wajar. Untuk trafik besar, host sendiri.

const PHOTON = 'https://photon.komoot.io';
const VALHALLA = 'https://valhalla1.openstreetmap.de';
const ID_BBOX = '94.5,-11.5,141.5,6.5'; // seluruh Indonesia
const VALHALLA_MAX = 100; // batas server: sumber × tujuan per permintaan

async function getJSON(url, opts = {}, ms = 15000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: c.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** Nama daerah singkat dari properti Photon, mis. "Lakarsantri, Surabaya". */
export function areaLabel(p) {
  const small = p.district || p.locality || (p.type !== 'house' ? p.name : '') || p.street || p.name;
  const big = p.city || p.county || p.state;
  return [small, big].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');
}

function toPlace(f) {
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  return {
    id: `${p.osm_type}${p.osm_id}`,
    name: p.name || areaLabel(p),
    lat,
    lng,
    area: areaLabel(p),
    full: [p.name, p.street, p.district, p.city, p.state].filter(Boolean).join(', '),
    osmKey: p.osm_key,
    osmValue: p.osm_value,
    osmType: p.osm_type,
    osmId: p.osm_id,
  };
}

/** Autocomplete nama tempat di Indonesia. */
export async function searchPlaces(q, near) {
  const u = new URL(`${PHOTON}/api/`);
  u.searchParams.set('q', q);
  u.searchParams.set('limit', '7');
  u.searchParams.set('lang', 'default');
  u.searchParams.set('bbox', ID_BBOX);
  if (near) {
    u.searchParams.set('lat', near.lat.toFixed(4));
    u.searchParams.set('lon', near.lng.toFixed(4));
  }
  const j = await getJSON(u, {}, 8000);
  return j.features.map(toPlace);
}

/** Cari nama daerah saja (kota, kecamatan, kelurahan), bukan nama kafe/gedung. */
export async function searchAreas(q, near) {
  const u = new URL(`${PHOTON}/api/`);
  u.searchParams.set('q', q);
  u.searchParams.set('limit', '7');
  u.searchParams.set('lang', 'default');
  u.searchParams.set('bbox', ID_BBOX);
  for (const l of ['city', 'district', 'locality']) u.searchParams.append('layer', l);
  if (near) {
    u.searchParams.set('lat', near.lat.toFixed(4));
    u.searchParams.set('lon', near.lng.toFixed(4));
  }
  try {
    const j = await getJSON(u, {}, 8000);
    return j.features.map(toPlace).map((p) => ({ ...p, name: p.area || p.name }));
  } catch {
    // server lama tanpa filter layer: saring sendiri
    const all = await searchPlaces(q, near);
    return all.filter((p) => p.osmKey === 'place' || p.osmKey === 'boundary').map((p) => ({ ...p, name: p.area || p.name }));
  }
}

/** Tempat di dalam kotak peta yang sedang terlihat. bounds = {w, s, e, n}. q opsional (cari nama). */
export async function poiInView(bounds, includes, q = '', limit = 30) {
  const bbox = [bounds.w, bounds.s, bounds.e, bounds.n].map((v) => v.toFixed(5)).join(',');
  const lat = ((bounds.s + bounds.n) / 2).toFixed(5), lon = ((bounds.w + bounds.e) / 2).toFixed(5);
  const one = async (inc) => {
    const u = new URL(`${PHOTON}/api/`);
    if (q) u.searchParams.set('q', q);
    if (inc) u.searchParams.set('include', inc);
    u.searchParams.set('bbox', bbox);
    u.searchParams.set('lat', lat);
    u.searchParams.set('lon', lon);
    u.searchParams.set('limit', String(limit));
    u.searchParams.set('lang', 'default');
    try {
      const j = await getJSON(u, {}, 10000);
      return j.features.map((f) => ({ ...toPlace(f), include: inc }));
    } catch {
      return [];
    }
  };
  const all = (await Promise.all(q ? [one('')] : includes.map(one))).flat().filter((p) => p.name);
  const seen = new Set();
  return all.filter((p) => (seen.has(p.id) ? false : seen.add(p.id)));
}

/** Koordinat GPS → nama daerah. */
export async function reverseArea(lat, lng) {
  const u = new URL(`${PHOTON}/reverse`);
  u.searchParams.set('lat', lat);
  u.searchParams.set('lon', lng);
  u.searchParams.set('limit', '1');
  u.searchParams.set('lang', 'default');
  const j = await getJSON(u, {}, 8000);
  const f = j.features[0];
  return f ? areaLabel(f.properties) : `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
}

/** Tempat (kafe, toko buku, dll) di sekitar titik, dari tag OSM. */
export async function nearbyPOI(center, includes, limit = 20) {
  const reqs = includes.map(async (inc) => {
    const u = new URL(`${PHOTON}/api/`);
    u.searchParams.set('include', inc);
    u.searchParams.set('lat', center.lat.toFixed(5));
    u.searchParams.set('lon', center.lng.toFixed(5));
    u.searchParams.set('zoom', '16');
    u.searchParams.set('location_bias_scale', '0.1');
    u.searchParams.set('limit', String(limit));
    u.searchParams.set('lang', 'default');
    try {
      const j = await getJSON(u, {}, 10000);
      return j.features.map((f) => ({ ...toPlace(f), include: inc }));
    } catch {
      return [];
    }
  });
  const all = (await Promise.all(reqs)).flat().filter((p) => p.name);
  const seen = new Set();
  return all.filter((p) => (seen.has(p.id) ? false : seen.add(p.id)));
}

const COSTING = { motor: 'motor_scooter', mobil: 'auto', umum: 'auto' };

/**
 * Waktu tempuh (menit) dari tiap orang ke tiap titik.
 * Hasil: array per orang berisi menit atau null kalau tidak ada rute.
 * Angkutan umum diperkirakan dari rute mobil (× 1,4 + 10 menit), belum ada data transit gratis yang lengkap.
 */
export async function travelMatrix(people, targets) {
  const chunk = VALHALLA_MAX;
  return Promise.all(
    people.map(async (p) => {
      const out = [];
      for (let i = 0; i < targets.length; i += chunk) {
        const part = targets.slice(i, i + chunk);
        const body = {
          sources: [{ lat: p.lat, lon: p.lng }],
          targets: part.map((t) => ({ lat: t.lat, lon: t.lng })),
          costing: COSTING[p.mode] || 'auto',
          verbose: false,
        };
        const j = await getJSON(`${VALHALLA}/sources_to_targets`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }, 20000);
        for (const s of j.sources_to_targets.durations[0]) {
          if (s == null) out.push(null);
          else {
            let m = s / 60;
            if (p.mode === 'umum') m = m * 1.4 + 10;
            out.push(Math.max(1, Math.round(m)));
          }
        }
      }
      return out;
    }),
  );
}

export const kmBetween = (a, b) => {
  const R = 6371, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
