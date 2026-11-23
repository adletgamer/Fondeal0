import { BASE_ERROR_CODES, betterAuth, type BetterAuthOptions } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor } from 'better-auth/plugins';
import { prisma } from '@fondealo/database';
import { hashPassword, verifyPassword } from './password';
import { sendAdminMail } from './mail';
import { productionDatabaseError } from '../database-target';

type SignOutAuditState = { fdoSignOut?: { userId: string; token: string } };

async function auditAuth(userId: string, action: string): Promise<void> {
  await prisma.adminAuthAudit.create({ data: { authUserId: userId, action } });
}

export function rejectTrustedDevice(path: string, body: { trustDevice?: unknown } | undefined) {
  if (path.startsWith('/two-factor/') && body?.trustDevice === true) {
    throw APIError.from('BAD_REQUEST', {
      code: 'TRUSTED_DEVICE_DISABLED',
      message: 'Trusted devices are disabled',
    });
  }
}

function requiredConfiguration() {
  const secret = process.env.ADMIN_AUTH_SECRET;
  const baseURL = process.env.ADMIN_AUTH_URL;
  // ADR-0017: on Vercel Production, staff sign in only against the pinned database and role.
  if (productionDatabaseError() !== null) throw new Error('Admin authentication is not configured');
  if (!secret || secret.length < 32 || !baseURL || !process.env.DATABASE_URL) {
    throw new Error('Admin authentication is not configured');
  }
  const url = new URL(baseURL);
  if (url.pathname !== '/' || (url.protocol !== 'https:' && url.hostname !== 'localhost')) {
    throw new Error('Admin authentication origin is invalid');
  }
  return { secret, baseURL: url.origin };
}

export function adminAuthConfigured(): boolean {
  try {
    requiredConfiguration();
    return true;
  } catch {
    return false;
  }
}

export function createAdminAuth(): ReturnType<typeof betterAuth> {
  const { secret, baseURL } = requiredConfiguration();
  const options: BetterAuthOptions = {
    appName: 'Fondealo Admin',
    baseURL,
    secret,
    database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }),
    user: { modelName: 'user' },
    session: {
      modelName: 'session',
      expiresIn: 15 * 60,
      updateAge: 60,
      cookieCache: { enabled: false },
    },
    account: { modelName: 'account' },
    verification: { modelName: 'verification' },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 15 * 60,
      revokeSessionsOnPasswordReset: true,
      password: { hash: hashPassword, verify: verifyPassword },
      sendResetPassword: async ({ user, url }) => {
        await sendAdminMail(user.email, 'Restablecer acceso a Fondealo Admin', url);
        await auditAuth(user.id, 'auth.password.reset.requested');
      },
      onPasswordReset: async ({ user }) => auditAuth(user.id, 'auth.password.reset.completed'),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        rejectTrustedDevice(ctx.path, ctx.body);
        if (ctx.path === '/sign-out') {
          const token = await ctx.getSignedCookie(
            ctx.context.authCookies.sessionToken.name,
            ctx.context.secret,
          );
          if (token) {
            const session = await prisma.session.findUnique({
              where: { token },
              select: { userId: true },
            });
            if (session) {
              (ctx.context as typeof ctx.context & SignOutAuditState).fdoSignOut = {
                userId: session.userId,
                token,
              };
            }
          }
        }
        if (ctx.path !== '/sign-in/email') return;
        const email = ctx.body?.email;
        if (typeof email !== 'string') return;
        const user = await prisma.user.findUnique({
          where: { email: email.toLowerCase() },
          include: { staff: { include: { person: true } } },
        });
        if (
          user &&
          (!user.staff || user.staff.status !== 'Active' || user.staff.person?.status !== 'Active')
        ) {
          throw APIError.from('UNAUTHORIZED', BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD);
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-out') {
          const state = (ctx.context as typeof ctx.context & SignOutAuditState).fdoSignOut;
          if (!state) return;
          // Better Auth's sign-out handler catches deletion errors. Verify revocation
          // before recording a completed logout or returning a successful response.
          const remaining = await prisma.session.findUnique({ where: { token: state.token } });
          if (remaining) {
            await prisma.session.delete({ where: { token: state.token } });
          }
          await auditAuth(state.userId, 'auth.logout.completed');
          return;
        }
        const userId = ctx.context.newSession?.user?.id ?? ctx.context.session?.user?.id;
        if (!userId) return;
        if (ctx.context.newSession?.user?.id) {
          await auditAuth(userId, 'auth.session.created');
        }
        if (ctx.path === '/two-factor/enable') {
          await auditAuth(userId, 'auth.mfa.enrollment.started');
        } else if (ctx.path === '/two-factor/verify-totp') {
          await auditAuth(userId, 'auth.mfa.totp.verified');
        } else if (ctx.path === '/two-factor/verify-backup-code') {
          await auditAuth(userId, 'auth.mfa.backup.verified');
        }
      }),
    },
    plugins: [twoFactor({ issuer: 'Fondealo Admin', twoFactorTable: 'twoFactor' })],
    rateLimit: {
      enabled: true,
      storage: 'database',
      modelName: 'rateLimit',
      window: 60,
      max: 30,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/two-factor/*': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 3 },
      },
    },
    advanced: {
      cookiePrefix: 'fdo-admin',
      ...(process.env.VERCEL === '1'
        ? { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } }
        : {}),
      useSecureCookies: process.env.NODE_ENV === 'production',
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
      },
    },
    disabledPaths: ['/two-factor/disable', '/change-email', '/delete-user'],
    telemetry: { enabled: false },
  };
  return betterAuth(options);
}

let auth: ReturnType<typeof betterAuth> | undefined;
export function getAdminAuth(): ReturnType<typeof betterAuth> {
  auth ??= createAdminAuth();
  return auth;
}
