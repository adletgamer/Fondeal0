'use client';

import type { ReactNode } from 'react';
import { PrivyProvider } from '@privy-io/react-auth';

export function TeamAuthProvider({ children }: { children: ReactNode }) {
  const appId = process.env.NEXT_PUBLIC_TEAM_PRIVY_APP_ID;
  if (!appId) return <>{children}</>;
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ['email'],
        appearance: { theme: 'dark', accentColor: '#10b981', logo: undefined },
      }}
    >
      {children}
    </PrivyProvider>
  );
}
