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
