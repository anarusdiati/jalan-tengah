import type { APIRoute } from 'astro';
import { APP } from '../config';

export const GET: APIRoute = () => {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  return new Response(
    JSON.stringify({
      name: APP.name,
      short_name: APP.shortName,
      description: APP.description,
      lang: APP.lang,
      start_url: base,
      scope: base,
      display: 'standalone',
      background_color: '#f7f8fa',
      theme_color: APP.themeColor,
      icons: [{ src: `${base}favicon.svg`, sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
    }),
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
};
