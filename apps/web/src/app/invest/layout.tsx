import type { ReactNode } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/app-shell';
import { AuthGate } from '@/components/auth-gate';
import { LocaleSuggestion } from '@/components/locale-suggestion';
import { TestFundsNotice } from '@/components/test-funds-notice';
import { getSession } from '@/lib/auth/session';
import { APP_LOCALE_COOKIE, appTranslator } from '@/lib/app-copy';
import { getAppLocale } from '@/lib/app-locale';
import { suggestLocale } from '@/lib/locale-suggestion';

export default async function InvestLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (session) {
    // Role escalation guard: a Business account never sees Investor content,
    // and a logged-in user with no role yet goes back to onboarding to pick
    // one — never straight into a dashboard.
    if (session.role === 'Business') redirect('/business');
    if (session.role === null) redirect('/onboarding');
  }

  if (!(session?.role === 'Investor' && session.stellarAddress)) {
    return <AuthGate section="invest">{children}</AuthGate>;
  }

  const locale = await getAppLocale();
  // Suggest a language only to someone who has not chosen one. The country is
  // read from the host's header for this request and is not stored.
  const chosen = (await cookies()).has(APP_LOCALE_COOKIE);
  const requestHeaders = await headers();
  const suggested = chosen
    ? null
    : suggestLocale({
        country: requestHeaders.get('x-vercel-ip-country'),
        acceptLanguage: requestHeaders.get('accept-language'),
      });

  return (
    <AuthGate section="invest">
      <AppShell role="Investor" address={session.stellarAddress} locale={locale}>
        {suggested ? <LocaleSuggestion suggested={suggested} current={locale} /> : null}
        {/* Every investor view sits under this notice; see test-funds-notice.tsx. */}
        <TestFundsNotice t={appTranslator(locale)} />
        {children}
      </AppShell>
    </AuthGate>
  );
}
