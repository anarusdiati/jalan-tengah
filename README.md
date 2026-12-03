# Jalan Tengah

Bingung mau ketemu di mana? Ambil jalan tengah aja.

Web app mobile-first untuk mencari titik ketemu yang **adil waktu tempuhnya** buat semua teman, lalu merekomendasikan kafe, toko buku, coworking, tempat makan, atau taman di sekitarnya. Alurnya 3 langkah: **Geng → Tujuan → Pilih & vote**.

> Status: prototipe. Data tempat masih fiktif (sekitar Jabodetabek) dan fitur AI masih simulasi.

## Fitur di prototipe

- Peta penuh dengan avatar teman, garis rute, dan titik tengah yang berdenyut
- Mode **adil waktu tempuh** (per orang bisa motor, mobil, atau KRL/MRT, plus hitungan jam macet) atau **pilih area sendiri** dengan ketuk peta
- **Tanya AI**: kalimat bebas diubah jadi filter (jenis tempat, fasilitas, budget, jam tutup, kapasitas)
- Kartu tempat yang bisa digeser, lengkap dengan ringkasan ulasan AI, waktu tempuh tiap orang, dan skor adil
- **Saran kompromi AI** kalau ada yang kejauhan
- Voting, kunci tempat, jam berangkat tiap orang, link Google Maps, salin alamat buat ojol/grup WA

## Ganti nama app

Semua nama dan identitas ada di [`src/config.ts`](src/config.ts). Kalau nama repo ikut diganti, ubah juga `base` di [`astro.config.mjs`](astro.config.mjs).

## Struktur

```
src/config.ts            nama app, tagline, warna tema
src/pages/index.astro    markup halaman utama
src/scripts/app.js       logika peta, ETA, AI (simulasi), voting
src/data/places.js       contoh data area, hub, dan tempat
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

- Ganti data contoh dengan Google Maps Platform (Places API + Routes API untuk waktu tempuh)
- Room nyata dengan link share (mis. Supabase/Firebase) dan vote realtime
- AI sungguhan untuk parsing permintaan, ringkasan ulasan, dan saran kompromi
