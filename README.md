# Jalan Tengah

Bingung mau ketemu di mana? Ambil jalan tengah aja.

Web app mobile-first untuk mencari titik ketemu yang **adil waktu tempuhnya** buat semua teman, lalu merekomendasikan kafe, toko buku, coworking, tempat makan, atau taman di sekitarnya. Alurnya 3 langkah: **Geng → Daerah → Tempat**.

> Status: MVP. Lokasi, rute, dan tempat sudah pakai data asli dari OpenStreetMap untuk seluruh Indonesia. Belum ada room realtime antar-HP; satu orang mengisi lokasi semua teman, lalu bagikan link-nya.

## Cara kerja

Alurnya 3 langkah: **Geng → Daerah → Tempat**.

1. **Geng**: lokasi tiap orang (ketik nama daerah atau GPS), kendaraan, dan kapan ketemu.
2. **Daerah**: sepakati daerahnya dulu.
   - *Lingkaran pelingkup terkecil* (algoritma Welzl) dari lokasi semua orang memberi jari-jari minimum r*. Dengan jangkauan R ≥ r*, lingkaran jangkauan tiap orang pasti beririsan.
   - Irisan lingkaran dihitung dengan *Sutherland–Hodgman clipping*: daerah yang jaraknya ≤ R dari setiap orang (area ungu di peta). R bisa diatur pakai slider.
   - ±85 titik grid heksagonal dihitung waktu tempuhnya (Valhalla), dikali faktor jam sibuk sesuai hari dan jam ketemu.
   - Skor = `0,7 × waktu terlama + 0,3 × rata-rata`. Tiga titik terbaik yang saling berjauhan di dalam irisan jadi rekomendasi, lalu diberi nama daerahnya.
   - Teman bisa *mengusulkan daerah sendiri* (cari nama daerah, bukan kafe). Usulan dinilai dengan cara yang sama.
   - Ditampilkan juga indeks keadilan Jain: (Σt)² / (n·Σt²), 1 = semua sama.
3. **Tempat**: di sekitar daerah yang disepakati.
   - *Rekomendasi*: kafe/makan/toko buku/dll dari OSM dalam radius 2,5 km, diurutkan dengan skor yang sama.
   - *Jelajahi peta*: geser dan zoom bebas, tempat di area layar dimuat otomatis, ketuk untuk lihat waktu tempuh tiap orang.
   - Setelah dipilih: jam berangkat tiap orang, kirim ke WhatsApp, buka di Google Maps.

Kodenya ada di [`src/lib/geo.js`](src/lib/geo.js) (geometri), [`src/lib/zone.js`](src/lib/zone.js) (zona temu), [`src/lib/traffic.js`](src/lib/traffic.js) (jam sibuk), dan [`src/lib/osm.js`](src/lib/osm.js) (klien OSM).

## Layanan yang dipakai (semua gratis & open source)

| Kebutuhan | Layanan |
|---|---|
| Peta | [MapLibre GL JS](https://maplibre.org) + tiles [OpenFreeMap](https://openfreemap.org) |
| Cari tempat, GPS → nama daerah, cari kafe/dll | [Photon](https://photon.komoot.io) (komoot) |
| Matriks waktu tempuh | [Valhalla](https://valhalla.github.io/valhalla/) server publik FOSSGIS |
| Data | © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright) |

Server publik ini gratis dengan batas pemakaian wajar (Valhalla: maks 100 pasangan asal × tujuan per permintaan). Kalau penggunanya sudah banyak, host Photon dan Valhalla sendiri.

Keterbatasan saat ini: macet masih perkiraan dari hari dan jam (belum data real-time), angkutan umum masih perkiraan dari rute mobil (× 1,4 + 10 menit), dan data tempat OSM belum punya rating/ulasan. Kotak "Ceritain maunya" masih pencocokan kata sederhana, belum model AI.

## Ganti nama app

Semua nama dan identitas ada di [`src/config.ts`](src/config.ts). Kalau nama repo ikut diganti, ubah juga `base` di [`astro.config.mjs`](astro.config.mjs).

## Struktur

```
src/config.ts            nama app, tagline, warna tema
src/pages/index.astro    markup halaman utama
src/scripts/app.js       UI: peta, langkah Geng → Daerah → Tempat
src/lib/geo.js           geometri: Welzl, irisan lingkaran, grid, indeks Jain
src/lib/zone.js          zona temu & rekomendasi daerah
src/lib/traffic.js       perkiraan jam sibuk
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
