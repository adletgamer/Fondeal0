import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PrivyClient } from '@privy-io/server-auth';
import { researchDb, type TeamMember } from '@fondealo/research-db';
import { TEAM_SESSION_COOKIE } from './session-cookie';
import { isActiveTeamMember } from './policies';

export { TEAM_SESSION_COOKIE };

export function teamPrivyClient(): PrivyClient | null {
  const appId = process.env.NEXT_PUBLIC_TEAM_PRIVY_APP_ID;
  const appSecret = process.env.TEAM_PRIVY_APP_SECRET;
  if (!appId || !appSecret) return null;
  return new PrivyClient(appId, appSecret);
}

export type TeamSession = Pick<
  TeamMember,
  'id' | 'privyUserId' | 'displayName' | 'roles' | 'status'
>;

export const getTeamSession = cache(async (): Promise<TeamSession | null> => {
  const client = teamPrivyClient();
  if (!client) return null;
  const token = (await cookies()).get(TEAM_SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const verified = await client.verifyAuthToken(token);
    const member = await researchDb.teamMember.findUnique({
      where: { privyUserId: verified.userId },
    });
    if (!member || !isActiveTeamMember(member.status)) return null;
    return member;
  } catch {
    return null;
  }
});

export async function requireTeamMember(): Promise<TeamSession> {
  const member = await getTeamSession();
  if (!member) redirect('/sign-in');
  return member;
}
