import { redirect } from 'next/navigation';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { adminEnv } from '../env';
import { can, type Action } from '../kyb/authz';
import type { StaffRole, StaffStatus } from '../kyb/types';
import { adminAuthConfigured } from './server';
import { authenticatedAdmin } from './session';

export interface StaffSession {
  id: string;
  personId: string;
  name: string;
  roles: readonly StaffRole[];
  status: StaffStatus;
  /** Indicates that the case reader serves labelled fixtures, never a fixture identity. */
  preview: boolean;
}

/**
 * Preview mode serves labelled example cases only after staff authentication. It is on
 * wherever the environment is Testnet (local development, Vercel previews, or
 * `ADMIN_ENV=testnet`) and off in production. `ADMIN_PREVIEW_FIXTURES=0`
 * switches it off anywhere. It only ever serves the fictional fixtures.
 */
export function previewEnabled(): boolean {
  if (process.env.ADMIN_KYB_DATA_SOURCE === 'database') return false;
  if (process.env.ADMIN_PREVIEW_FIXTURES === '0') return false;
  return adminEnv() === 'testnet';
}

export async function getStaffSession(): Promise<StaffSession | null> {
  if (!adminAuthConfigured()) return null;
  const result = await authenticatedAdmin(await headers());
  if (!result || !result.staff.personId) return null;
  return {
    id: result.staff.id,
    personId: result.staff.personId,
    name: result.staff.authUser?.name || result.staff.email,
    roles: result.staff.roles,
    status: result.staff.status,
    preview: previewEnabled(),
  };
}

/** Every protected page and action calls this first; the middleware is only a courtesy. */
export async function requireStaff(action?: Action): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) redirect('/sign-in');
  if (action && !can(session, action)) notFound();
  return session;
}
