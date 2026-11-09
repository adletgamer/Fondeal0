import { Sora } from 'next/font/google';

/** Display face for the public landing only; the app keeps Onest. */
export const sora = Sora({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700'],
  variable: '--font-sora',
  display: 'swap',
});
