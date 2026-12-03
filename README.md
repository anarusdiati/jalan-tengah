# Jalan Tengah

Bingung mau ketemu di mana? Ambil jalan tengah aja.

Web app mobile-first untuk mencari titik ketemu yang **adil waktu tempuhnya** buat semua teman, lalu merekomendasikan kafe, toko buku, coworking, tempat makan, atau taman di sekitarnya. Alurnya 3 langkah: **Geng → Tujuan → Pilih**.

> Status: MVP. Lokasi, rute, dan tempat sudah pakai data asli dari OpenStreetMap untuk seluruh Indonesia. Belum ada room realtime antar-HP; satu orang mengisi lokasi semua teman, lalu bagikan link-nya.

## Cara kerja

1. **Lokasi tiap orang**: ketik nama daerah/tempat (autocomplete) atau pakai GPS, lalu koordinatnya diubah jadi nama daerah.
2. **Titik tengah garis lurus**: rata-rata koordinat semua orang.
3. **Kandidat**: ±36 titik disebar di sekitarnya, lalu dihitung waktu tempuh tiap orang ke tiap titik.
4. **Skor adil**: `w × waktu terlama + (1 − w) × rata-rata`. Skor terkecil jadi *jalan tengah*. `w` diatur lewat slider Prioritas.
5. **Tempat**: kafe, makan, toko buku, coworking, taman, atau mal di sekitar jalan tengah, diurutkan dengan skor yang sama.

Kodenya ada di [`src/lib/midpoint.js`](src/lib/midpoint.js) dan [`src/lib/osm.js`](src/lib/osm.js).

## Layanan yang dipakai (semua gratis & open source)

| Kebutuhan | Layanan |
|---|---|
| Peta | [MapLibre GL JS](https://maplibre.org) + tiles [OpenFreeMap](https://openfreemap.org) |
| Cari tempat, GPS → nama daerah, cari kafe/dll | [Photon](https://photon.komoot.io) (komoot) |
| Matriks waktu tempuh | [Valhalla](https://valhalla.github.io/valhalla/) server publik FOSSGIS |
| Data | © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright) |

Server publik ini gratis dengan batas pemakaian wajar (Valhalla: maks 100 pasangan asal × tujuan per permintaan). Kalau penggunanya sudah banyak, host Photon dan Valhalla sendiri.

Keterbatasan saat ini: waktu tempuh belum memperhitungkan macet, angkutan umum masih perkiraan dari rute mobil (× 1,4 + 10 menit), dan data tempat OSM belum punya rating/ulasan. Kotak "Ceritain maunya" masih pencocokan kata sederhana, belum model AI.

## Ganti nama app

Semua nama dan identitas ada di [`src/config.ts`](src/config.ts). Kalau nama repo ikut diganti, ubah juga `base` di [`astro.config.mjs`](astro.config.mjs).

## Struktur

```
src/config.ts            nama app, tagline, warna tema
src/pages/index.astro    markup halaman utama
src/scripts/app.js       UI: peta, langkah Geng → Tujuan → Pilih
src/lib/osm.js           klien Photon & Valhalla
src/lib/midpoint.js      algoritma jalan tengah
src/styles/app.css       semua gaya (light & dark)
src/pages/manifest.webmanifest.ts   manifest PWA
```

## Jalankan lokal

```sh
npm install
npm run dev      # http://localhost:4321/jalan-tengah/
npm run build
```

Butuh Node 22.23 atau lebih baru (syarat Astro 7).

## Deploy

Setiap push ke `main` otomatis di-deploy ke GitHub Pages lewat `.github/workflows/deploy.yml`.
Sekali saja: buka **Settings → Pages** di repo dan pilih **Source: GitHub Actions**.

Hasilnya: https://anarusdiati.github.io/jalan-tengah/

## Langkah berikutnya

- Room realtime: tiap teman isi lokasinya sendiri dari HP masing-masing, lalu vote bareng
- Waktu tempuh dengan macet dan angkutan umum (mis. GTFS KRL/TransJakarta/Suroboyo Bus)
- AI sungguhan untuk memahami permintaan dan merangkum info tempat
