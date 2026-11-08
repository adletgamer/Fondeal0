import type { MetadataRoute } from 'next';

/** Public pages only; the app and APIs sit behind sign-in. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/business', '/invest', '/onboarding', '/design-system'],
    },
    sitemap: 'https://www.fondealo.xyz/sitemap.xml',
  };
}
