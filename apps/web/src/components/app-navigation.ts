export type AppRole = 'Business' | 'Investor';

export const APP_NAVIGATION = {
  Business: [
    // Journey order: profile → verification → Passport. A new request is
    // opened from the home journey once the Passport is active.
    { href: '/business', label: 'Home' },
    { href: '/business/onboarding', label: 'Business profile' },
    { href: '/business/verify', label: 'Verification' },
    { href: '/business/passport', label: 'Passport' },
    { href: '/business/datos', label: 'My data' },
  ],
  Investor: [
    { href: '/invest', label: 'Home' },
    { href: '/invest/market', label: 'Market' },
    { href: '/invest/positions', label: 'Positions' },
  ],
} as const;

/** Detail pages inherit the nearest product destination in the single app nav. */
export function activeAppHref(role: AppRole, pathname: string): string | null {
  if (
    role === 'Business' &&
    (pathname.startsWith('/business/loans/') ||
      pathname === '/business/new' ||
      pathname.startsWith('/business/new/'))
  )
    return '/business';
  if (role === 'Investor' && pathname.startsWith('/invest/opportunity/')) return '/invest/market';
  const exact = APP_NAVIGATION[role].find(({ href }) => pathname === href);
  if (exact) return exact.href;
  // A section root is a prefix of every child. Match the most specific
  // destination first so /business/new does not light up Dashboard.
  const nested = [...APP_NAVIGATION[role]]
    .reverse()
    .find(({ href }) => pathname.startsWith(`${href}/`));
  return nested?.href ?? null;
}
