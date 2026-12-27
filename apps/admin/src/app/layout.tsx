import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { connection } from 'next/server';
import { onest, onestExt, unbounded, unboundedExt } from '@/lib/fonts';
import '@fondealo/ui/styles.css';
import './globals.css';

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
    <html
      lang="es-PE"
      data-theme="dark"
      className={`${onest.variable} ${onestExt.variable} ${unbounded.variable} ${unboundedExt.variable}`}
    >
      <body className="min-h-screen bg-surface-0 font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
