import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { connection } from 'next/server';
import { Onest, Unbounded } from 'next/font/google';
import '@fondealo/ui/styles.css';
import './globals.css';

const onest = Onest({ subsets: ['latin', 'latin-ext'], variable: '--font-sans', display: 'swap' });
const unbounded = Unbounded({
  subsets: ['latin', 'latin-ext'],
  weight: ['600'],
  variable: '--font-brand',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Administración — Fondealo',
  description: 'Panel interno de revisión.',
  robots: { index: false, follow: false, nocache: true },
  icons: { icon: '/favicon.svg' },
};

/**
 * Every page renders per request. The CSP only lets scripts run with the
 * per-request nonce from the middleware, and a statically prerendered page
 * cannot carry one: its scripts would be blocked and its forms would not work.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="es-PE" data-theme="dark" className={`${onest.variable} ${unbounded.variable}`}>
      <body className="min-h-screen bg-surface-0 font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
