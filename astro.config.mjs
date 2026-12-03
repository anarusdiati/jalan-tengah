// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages: https://anarusdiati.github.io/jalan-tengah/
// `base` harus sama dengan nama repo. Ganti keduanya kalau repo di-rename.
export default defineConfig({
  site: 'https://anarusdiati.github.io',
  base: '/jalan-tengah',
  // Worker MapLibre memakai import ES module.
  vite: { worker: { format: 'es' } },
});
