// Perkiraan macet sederhana berdasarkan hari dan jam.
// Valhalla publik belum memakai data lalu lintas langsung, jadi waktu tempuh dikali faktor jam sibuk.
// Angka ini perkiraan kasar untuk kota besar di Indonesia, bukan data real-time.

const BASE = {
  // [mobil, motor, umum]
  sibuk: [1.55, 1.25, 1.3],
  ramai: [1.25, 1.12, 1.15],
  normal: [1, 1, 1],
  sepi: [0.9, 0.95, 1.05],
};
const IDX = { mobil: 0, motor: 1, umum: 2 };

/** Kondisi lalu lintas pada tanggal (YYYY-MM-DD) dan jam (HH:MM). */
export function trafficLevel(date, time) {
  const d = new Date(`${date}T${time || '12:00'}:00`);
  if (Number.isNaN(d.getTime())) return 'normal';
  const day = d.getDay(); // 0 Minggu
  const h = d.getHours() + d.getMinutes() / 60;
  const weekday = day >= 1 && day <= 5;
  if (h < 5 || h >= 22) return 'sepi';
  if (weekday) {
    if ((h >= 6.5 && h < 9) || (h >= 16 && h < 19.5)) return 'sibuk';
    if (day === 5 && h >= 11 && h < 13.5) return 'ramai'; // Jumatan
    if (h >= 19.5 && h < 21) return 'ramai';
    return 'normal';
  }
  if ((h >= 10 && h < 14) || (h >= 16 && h < 21)) return 'ramai';
  return 'normal';
}

export function trafficFactor(mode, level) {
  return (BASE[level] || BASE.normal)[IDX[mode] ?? 0];
}

export const TRAFFIC_LABEL = {
  sibuk: 'jam sibuk, macet',
  ramai: 'jalanan ramai',
  normal: 'lalu lintas normal',
  sepi: 'jalanan sepi',
};
