import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PrivyProviders } from '@/components/privy-providers';
import { jetbrainsMono, onest, onestExt, unbounded, unboundedExt } from '@/lib/fonts';
import { THEME_INIT_SCRIPT } from '@/lib/theme';
import '@fondealo/ui/styles.css';
import './globals.css';

const title = 'Fondealo — Tu empresa tiene potencial. Hazlo visible.';
const description =
  'Construye el Business Passport de tu empresa: identidad, actividad y evidencia en un solo registro. Solicita acceso anticipado.';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.fondealo.xyz'),
  title,
  description,
  keywords: [
    'startups Perú',
    'MYPE',
    'Business Passport',
    'pasaporte de empresa',
    'financiamiento para empresas',
    'ronda de inversión',
  ],
  openGraph: {
    title,
    description,
    url: 'https://www.fondealo.xyz',
    siteName: 'Fondealo',
    locale: 'es_PE',
    type: 'website',
  },
  twitter: { card: 'summary_large_image', title, description },
  icons: {
    icon: [{ url: '/favicon.svg?v=3', type: 'image/svg+xml' }],
    apple: [{ url: '/orbital-badge.png?v=2', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Night is the default theme; the init script swaps in a saved choice
    // before first paint, hence suppressHydrationWarning on <html>.
    <html
      lang="es-PE"
      data-theme="dark"
      suppressHydrationWarning
      className={`${onest.variable} ${onestExt.variable} ${unbounded.variable} ${unboundedExt.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-surface-0 font-sans text-ink antialiased">
        <PrivyProviders>{children}</PrivyProviders>
      </body>
    </html>
  );
}
