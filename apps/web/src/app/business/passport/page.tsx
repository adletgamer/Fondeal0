import { redirect } from 'next/navigation';
import { Card, Container } from '@fondealo/ui';
import type { KybStatus } from '@fondealo/types';
import { PassportPageView } from '@/components/passport-page-view';
import { getBorrowerPassport } from '@/lib/data/opportunities';
import { verifyPassport } from '@/lib/data/passport-verification';
import { getSession } from '@/lib/auth/session';
import { getKybState } from '@/lib/data/kyb';
import { getPassportTheme } from '@/lib/data/passport-theme';
import { getEvidenceRecords } from '@/lib/data/passport-readiness';
import { buildPassportReadiness } from '@/lib/passport-readiness';
import { getAppTranslator } from '@/lib/app-locale';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  const t = await getAppTranslator();
  return { title: t('Tu Pasaporte Empresarial — Fondealo') };
}

export default async function BusinessPassportPage() {
  const session = await getSession();
  if (!session?.stellarAddress) redirect('/onboarding');
  if (session.role !== 'Business')
    redirect(session.role === 'Investor' ? '/invest' : '/onboarding');
  const kyb = await getKybState(session.stellarAddress);
  if (!kyb?.eligible) redirect('/business/verify');
  const address = session.stellarAddress;
  const [{ source, passport }, theme, evidence, onchain] = await Promise.all([
    getBorrowerPassport(address),
    getPassportTheme(address),
    getEvidenceRecords(address),
    verifyPassport(address),
  ]);
  if (!passport) {
    const t = await getAppTranslator();
    return (
      <main className="bg-surface-0 pb-20">
        <Container className="py-10">
          <Card className="p-6" role="status">
            {t('El Pasaporte no está disponible en este momento. Vuelve a intentarlo más tarde.')}
          </Card>
        </Container>
      </main>
    );
  }
  const holder = kyb.legalName
    ? { name: kyb.legalName, place: [kyb.country, kyb.sector].filter(Boolean).join(' · ') }
    : undefined;

  const readiness = buildPassportReadiness({
    // No intake records the profile yet (ADR-0013 §1), so it stays unconfirmed.
    profile: null,
    source,
    kybStatus: kyb.status as KybStatus,
    kybProvider: kyb.provider,
    evidence,
    loansTotal: passport.loansTotal,
    loansRepaid: passport.loansRepaid,
  });

  return (
    <PassportPageView
      passport={passport}
      source={source}
      holder={holder}
      theme={theme}
      readiness={readiness}
      verification={
        onchain.status === 'found'
          ? {
              href: `/verificar/${address}`,
              state: onchain.credentialState,
              expiresAt: onchain.credential?.expiresAt,
            }
          : undefined
      }
      explorerUrl={
        source === 'chain'
          ? `https://stellar.expert/explorer/testnet/account/${passport.business}`
          : undefined
      }
    />
  );
}
