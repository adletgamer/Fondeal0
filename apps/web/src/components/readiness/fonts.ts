import localFont from 'next/font/local';

/**
 * Headline face for the Business Readiness Check only (brief §10). Served from
 * the repo, never from Google at build time; the rest of the site keeps its
 * typography. Source and license: packages/ui/fonts/manrope/README.md.
 */
export const manrope = localFont({
  src: '../../../../../packages/ui/fonts/manrope/manrope-latin-wght-normal.woff2',
  weight: '200 800',
  style: 'normal',
  variable: '--font-manrope',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});
