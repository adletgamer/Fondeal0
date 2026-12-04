import type { MetadataRoute } from 'next';

const SITE = 'https://www.fondealo.xyz';

const pair = (es: string, en: string): MetadataRoute.Sitemap =>
  [es, en].map((path) => ({
    url: `${SITE}${path}`,
    alternates: { languages: { 'es-PE': `${SITE}${es}`, en: `${SITE}${en}` } },
  }));

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...pair('/', '/en'),
    ...pair('/privacidad', '/en/privacy'),
    ...pair('/aviso-legal', '/en/legal'),
    // Spanish only: the diagnostic has no English version yet.
    { url: `${SITE}/diagnostico-empresarial` },
    // Public Passport check; per-account result pages are noindex.
    { url: `${SITE}/verificar` },
  ];
}
