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
const results =
  mode === 'bootstrap' ? await bootstrapOwners(emails) : await reissuePendingOwnerInvites(emails);

// Never print addresses or activation links to the terminal.
if (process.env.ADMIN_AUTH_ENV === 'owner-ceremony') {
  // Non-secret evidence for the operator's record; the audit trail holds the same pins.
  process.stdout.write(
    `Ceremony target: branch ${process.env.ADMIN_CEREMONY_NEON_BRANCH_ID}, origin ${new URL(process.env.ADMIN_AUTH_URL!).hostname}.\n`,
  );
}
if (results.length === 0) {
  process.stdout.write('No pending Owner invitations: both accounts are already active.\n');
}
for (const result of results) {
  process.stdout.write(
    `Owner account ${result.account}: ${result.delivered ? 'invitation delivered to the mail service' : 'DELIVERY FAILED'}.\n`,
  );
}
if (results.some((result) => !result.delivered)) {
  process.stdout.write(
    'Owners are recorded and pending. Fix mail delivery, then run auth:reissue:owners. Never rerun bootstrap.\n',
  );
  process.exitCode = 1;
}
