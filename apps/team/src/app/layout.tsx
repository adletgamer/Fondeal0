import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fondealo/ui/styles.css';
import './globals.css';
import { TeamAuthProvider } from '@/components/auth-provider';

export const metadata: Metadata = {
  title: 'Workspace del equipo — Fondealo',
  description: 'Espacio privado para investigación y trabajo de producto.',
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-PE" data-theme="dark">
      <body className="min-h-screen bg-surface-0 font-sans text-ink antialiased">
        <TeamAuthProvider>{children}</TeamAuthProvider>
      </body>
    </html>
  );
}
