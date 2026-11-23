import { describe, expect, it } from 'vitest';
import { createDiditSession, type DiditConfig } from './didit';

/**
 * Opt-in smoke test against Didit's SANDBOX application. Never runs in CI:
 * set DIDIT_SANDBOX_SMOKE=1 plus DIDIT_API_KEY (sk_test_…) and
 * DIDIT_KYC_WORKFLOW_ID. Sandbox sessions are mocked and not billed.
 */
const key = process.env.DIDIT_API_KEY ?? '';
const enabled = process.env.DIDIT_SANDBOX_SMOKE === '1' && key.startsWith('sk_test_');

describe.skipIf(!enabled)('Didit sandbox (live network)', () => {
  it('creates a hosted session through the real adapter', async () => {
    const config: DiditConfig = {
      apiKey: key,
      workflowId: process.env.DIDIT_KYC_WORKFLOW_ID ?? '',
      webhookSecret: 'unused-for-session-creation',
      environment: 'sandbox',
    };
    const result = await createDiditSession({ vendorData: 'smoke-kyb-submission-0001' }, config);
    expect(result).toMatchObject({ ok: true, url: expect.stringMatching(/^https:\/\//) });
  });
});
