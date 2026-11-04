import { getAppTranslator } from '@/lib/app-locale';
import { redirect } from 'next/navigation';
import { Card, Container } from '@fondealo/ui';
import { CollateralCalculatorForm } from '@/components/collateral-calculator-form';
import { getBorrowerPassport } from '@/lib/data/opportunities';
import { getSession } from '@/lib/auth/session';
import { getKybState } from '@/lib/data/kyb';
import { getWalletSummary } from '@/lib/wallet/ledger';

export const dynamic = 'force-dynamic';

export default async function NewRequestPage() {
  const session = await getSession();
  if (!session?.stellarAddress) redirect('/onboarding');
  if (session.role !== 'Business')
    redirect(session.role === 'Investor' ? '/invest' : '/onboarding');
  const t = await getAppTranslator();

  const address = session.stellarAddress;
  const kyb = await getKybState(address);
  if (!kyb?.eligible) redirect('/business/verify');
  const wallet = await getWalletSummary(address);
  const { passport } = await getBorrowerPassport(address);
  if (!passport) {
    return (
      <main className="bg-slate-50 pb-20">
        <Container className="py-10">
          <Card className="p-6" role="status">
            {t('El Pasaporte no está disponible en este momento. Inténtalo de nuevo más tarde.')}
          </Card>
        </Container>
      </main>
    );
  }

  return (
    <>
      <main className="bg-slate-50 pb-20">
        <Container className="py-10">
          <div className="mb-6">
            <h1 className="font-display text-3xl font-bold text-slate-900">
              {t('New financing request')}
            </h1>
            <p className="mt-1 text-slate-500">
              {t(
                'Every number below comes straight from your Passport and the §2 collateral config — nothing is a magic number.',
              )}
            </p>
          </div>

          <CollateralCalculatorForm
            financeEnabled={process.env.ENABLE_OFFCHAIN_FINANCE_DEMO === 'true'}
            riskBand={passport.riskBand}
            balanceUsdc={wallet?.balanceUsdc ?? null}
          />
        </Container>
      </main>
    </>
  );
}
