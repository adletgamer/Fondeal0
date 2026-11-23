import { StrKey } from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';

/** Valid, deterministic public key used only to simulate read-only calls. */
export const SIMULATION_SOURCE = StrKey.encodeEd25519PublicKey(Buffer.alloc(32));
