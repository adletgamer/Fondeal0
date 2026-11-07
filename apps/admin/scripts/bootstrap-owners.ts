import {
  bootstrapOwners,
  ownerEmails,
  reissuePendingOwnerInvites,
} from '../src/lib/auth/invitations';

const mode = process.argv[2];
if (mode !== 'bootstrap' && mode !== 'reissue') {
  throw new Error('Use: bootstrap-owners.ts bootstrap|reissue');
}

const emails = ownerEmails(process.env.ADMIN_OWNER_EMAILS);
if (mode === 'bootstrap') await bootstrapOwners(emails);
else await reissuePendingOwnerInvites(emails);

// Never print addresses or activation links to the terminal.
process.stdout.write('Owner invitations submitted to the configured mail service.\n');
if (process.env.ADMIN_AUTH_ENV === 'owner-ceremony') {
  // Non-secret evidence for the operator's record; the audit trail holds the same pins.
  process.stdout.write(
    `Ceremony target: branch ${process.env.ADMIN_CEREMONY_NEON_BRANCH_ID}, origin ${new URL(process.env.ADMIN_AUTH_URL!).hostname}.\n`,
  );
}
