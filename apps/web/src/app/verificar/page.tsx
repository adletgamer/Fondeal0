import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Container } from '@fondealo/ui';
import { VerifyAnother } from '@/components/verification/verification-view';

export const metadata: Metadata = {
  title: 'Verificar Pasaporte Empresarial — Fondealo',
  description:
    'Comprueba en Stellar si una empresa tiene un Pasaporte Fondealo y una credencial KYB vigente.',
  alternates: { canonical: '/verificar' },
};

export default async function VerifyIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ cuenta?: string }>;
}) {
  const cuenta = (await searchParams).cuenta?.trim();
  if (cuenta) redirect(`/verificar/${encodeURIComponent(cuenta.toUpperCase())}`);
  return (
    <main id="main" className="min-h-screen bg-surface-0 pb-20">
      <Container className="max-w-3xl py-10">
        <p className="text-sm font-medium text-brand-text">Verificación pública</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink [text-wrap:balance]">
          Verificar un Pasaporte Empresarial
        </h1>
        <p className="mt-2 max-w-2xl text-base text-ink-muted [text-wrap:pretty]">
          Pega la cuenta de Stellar de la empresa. Leemos el contrato del Pasaporte en la red y te
          mostramos si tiene una credencial KYB vigente. No necesitas una cuenta en Fondealo.
        </p>
        <VerifyAnother />
      </Container>
    </main>
  );
}
