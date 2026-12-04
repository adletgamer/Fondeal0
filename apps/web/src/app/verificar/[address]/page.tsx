import type { Metadata } from 'next';
import { VerificationView } from '@/components/verification/verification-view';
import { verifyPassport } from '@/lib/data/passport-verification';

export const dynamic = 'force-dynamic';

// A verification is about one company: never index it.
export const metadata: Metadata = {
  title: 'Verificar Pasaporte Empresarial — Fondealo',
  robots: { index: false, follow: false },
};

export default async function VerifyPassportPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address: raw } = await params;
  const address = decodeURIComponent(raw).trim().toUpperCase();
  return <VerificationView address={address} result={await verifyPassport(address)} />;
}
