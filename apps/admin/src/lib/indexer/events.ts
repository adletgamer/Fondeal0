import { scValToNative, type rpc } from '@stellar/stellar-sdk';

export type ContractKind = 'passport' | 'score' | 'escrow';
export interface DecodedEvent {
  id: string;
  network: string;
  contractId: string;
  txHash: string;
  position: string;
  ledger: bigint;
  topic: string;
  subject: string;
  value: Record<string, unknown>;
}

/** The Soroban #[contractevent] ABI stores its name and one indexed subject in topics. */
export function decodeEvent(
  event: rpc.Api.EventResponse,
  network: string,
  expectedContractId: string,
): DecodedEvent {
  if (event.type !== 'contract' || event.contractId?.contractId() !== expectedContractId)
    throw new Error('EVENT_CONTRACT_MISMATCH');
  if (!/^[a-f0-9]{64}$/i.test(event.txHash) || !event.id || event.topic.length === 0)
    throw new Error('EVENT_IDENTITY_INVALID');
  const name = scValToNative(event.topic[0]!);
  if (typeof name !== 'string') throw new Error('EVENT_TOPIC_INVALID');
  const subject = event.topic[1] ? String(scValToNative(event.topic[1])) : '';
  const value = scValToNative(event.value);
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('EVENT_VALUE_INVALID');
  const position = event.id;
  return {
    id: `${network}|${expectedContractId}|${event.txHash}|${position}`,
    network,
    contractId: expectedContractId,
    txHash: event.txHash,
    position,
    ledger: BigInt(event.ledger),
    topic: name,
    subject,
    value: value as Record<string, unknown>,
  };
}

export function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`EVENT_${field}_INVALID`);
  return value;
}

export function requiredAmount(value: unknown, field: string): string {
  const amount = String(value);
  if (!/^-?\d+$/.test(amount)) throw new Error(`EVENT_${field}_INVALID`);
  return amount;
}

export function jsonSafe(value: unknown): object {
  return JSON.parse(
    JSON.stringify(value, (_key, item: unknown) =>
      typeof item === 'bigint' ? item.toString() : item,
    ),
  ) as object;
}
