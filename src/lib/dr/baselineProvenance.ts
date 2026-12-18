import CryptoJS from 'crypto-js';
import { sha256CanonicalV2 } from './canonicalHash';

export interface BaselineEvent {
  eventId: string;
  sequenceNumber: number;
  eventType: 'GENESIS' | 'POLICY_PROMULGATED' | 'SHURA_RULE_RATIFIED' | 'VAULT_INITIALIZED' | 'IDENTITY_ROOT_ANCHORED';
  payload: Record<string, any>;
  timestamp: string;
  authorDid: string;
  prevHash: string;
  eventHash: string;
}

export interface BaselineSnapshot {
  snapshotId: string;
  version: string;
  hashVersion: 'KM-AUTH-HASH-V2';
  height: number;
  timestamp: string;
  previousSnapshotHash: string;
  merkleRoot: string;
  eventLogHash: string;
  stateRoot: string;
  immutable: boolean;
  provenance: 'SOURCE_CLAIM' | 'REUSED_STATIC' | 'VERIFIED_INDEPENDENT_CAPTURE';
  verifiedBy: string;
  signature: string;
  events: BaselineEvent[];
}

export interface ReplayVerificationResult {
  /** Kept false until an independent witness and signer are actually verified. */
  verified: boolean;
  integrityValid: boolean;
  independentProvenanceVerified: false;
  verificationScope: 'LOCAL_FIXTURE_INTEGRITY_ONLY';
  eventsReplayed: number;
  calculatedEventLogHash: string;
  expectedEventLogHash: string;
  calculatedMerkleRoot: string;
  expectedMerkleRoot: string;
  chainIntegrity: boolean;
  verdict: 'LOCAL_INTEGRITY_MATCH_ONLY' | 'FAIL_CHAIN_BROKEN' | 'FAIL_ROOT_MISMATCH';
  elapsedMs: number;
  auditTrail: string[];
}

/** Deterministic event hash; it does not establish author identity or signature validity. */
export function hashBaselineEvent(
  seq: number,
  type: string,
  payload: Record<string, any>,
  timestamp: string,
  authorDid: string,
  prevHash: string
): string {
  return sha256CanonicalV2({ seq, type, payload, timestamp, authorDid, prevHash });
}

function computeMerkleRoot(hashes: string[]): string {
  if (hashes.length === 0) {
    return `mrk_0x${CryptoJS.SHA256('empty').toString(CryptoJS.enc.Hex)}`;
  }

  let layer = hashes.map((hash) => CryptoJS.SHA256(`leaf:${hash}`).toString(CryptoJS.enc.Hex));
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      next.push(CryptoJS.SHA256(`node:${left}:${right}`).toString(CryptoJS.enc.Hex));
    }
    layer = next;
  }
  return `mrk_0x${layer[0]}`;
}

/**
 * Builds a local synthetic baseline candidate from supplied fixture events.
 * This is not an independent capture, not immutable storage, and not a signature.
 * The legacy function name is retained for compatibility.
 */
export function captureIndependentBaseline(
  rawEvents: Array<Omit<BaselineEvent, 'prevHash' | 'eventHash'>>,
  previousSnapshotHash: string = '0x0000000000000000000000000000000000000000000000000000000000000000'
): BaselineSnapshot {
  let prevHash = previousSnapshotHash;
  const chainedEvents: BaselineEvent[] = [];

  for (const raw of rawEvents) {
    const eventHash = hashBaselineEvent(
      raw.sequenceNumber,
      raw.eventType,
      raw.payload,
      raw.timestamp,
      raw.authorDid,
      prevHash
    );
    const fullEvent: BaselineEvent = { ...raw, prevHash, eventHash };
    chainedEvents.push(fullEvent);
    prevHash = eventHash;
  }

  const eventHashes = chainedEvents.map((event) => event.eventHash);
  const eventLogHash = CryptoJS.SHA256(eventHashes.join('')).toString(CryptoJS.enc.Hex);
  const stateRoot = CryptoJS.SHA256(`STATE_SNAPSHOT_${eventLogHash}`).toString(CryptoJS.enc.Hex);
  const merkleRoot = computeMerkleRoot([...eventHashes, stateRoot]);
  const snapshotId = `KM-BASELINE-CANDIDATE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

  return {
    snapshotId,
    version: 'KM-MASTER-002-v0.6',
    hashVersion: 'KM-AUTH-HASH-V2',
    height: chainedEvents.length,
    timestamp: new Date().toISOString(),
    previousSnapshotHash,
    merkleRoot,
    eventLogHash,
    stateRoot,
    immutable: false,
    provenance: 'SOURCE_CLAIM',
    verifiedBy: 'NOT_ESTABLISHED',
    signature: 'UNSIGNED',
    events: chainedEvents,
  };
}

/**
 * Checks local event-chain and digest consistency only.
 * A local match does not establish independent provenance, signer identity,
 * hardware attestation, or runtime capture.
 */
export function verifyAndReplayBaseline(snapshot: BaselineSnapshot): ReplayVerificationResult {
  const startTime = performance.now();
  const auditTrail: string[] = [];
  let currentPrevHash = snapshot.previousSnapshotHash;
  let chainValid = true;

  auditTrail.push(`[LOCAL CHECK] Baseline fixture ${snapshot.snapshotId}`);
  auditTrail.push(`[LOCAL CHECK] Replaying ${snapshot.events.length} supplied events`);

  for (const event of snapshot.events) {
    if (event.prevHash !== currentPrevHash) {
      chainValid = false;
      auditTrail.push(`[ERROR] Broken previous-hash link at event #${event.sequenceNumber}`);
      break;
    }

    const recomputedHash = hashBaselineEvent(
      event.sequenceNumber,
      event.eventType,
      event.payload,
      event.timestamp,
      event.authorDid,
      currentPrevHash
    );

    if (recomputedHash !== event.eventHash) {
      chainValid = false;
      auditTrail.push(`[ERROR] Event hash mismatch at event #${event.sequenceNumber}`);
      break;
    }

    currentPrevHash = event.eventHash;
    auditTrail.push(`[OK] Local event hash matches at #${event.sequenceNumber}`);
  }

  const recomputedEventHashes = snapshot.events.map((event) => event.eventHash);
  const calculatedEventLogHash = CryptoJS.SHA256(recomputedEventHashes.join('')).toString(CryptoJS.enc.Hex);
  const calculatedMerkleRoot = computeMerkleRoot([...recomputedEventHashes, snapshot.stateRoot]);
  const logHashMatches = calculatedEventLogHash === snapshot.eventLogHash;
  const rootMatches = calculatedMerkleRoot === snapshot.merkleRoot;
  const integrityValid = chainValid && logHashMatches && rootMatches;
  const elapsedMs = Math.round((performance.now() - startTime) * 100) / 100;

  if (integrityValid) {
    auditTrail.push(`[LOCAL MATCH] Fixture integrity matches. Root: ${calculatedMerkleRoot}`);
    auditTrail.push('[HOLD] Independent provenance and signer verification have not been performed.');
  } else {
    auditTrail.push(`[FAIL] Local consistency mismatch: LogMatch=${logHashMatches}, RootMatch=${rootMatches}, ChainValid=${chainValid}`);
  }

  return {
    verified: false,
    integrityValid,
    independentProvenanceVerified: false,
    verificationScope: 'LOCAL_FIXTURE_INTEGRITY_ONLY',
    eventsReplayed: snapshot.events.length,
    calculatedEventLogHash,
    expectedEventLogHash: snapshot.eventLogHash,
    calculatedMerkleRoot,
    expectedMerkleRoot: snapshot.merkleRoot,
    chainIntegrity: chainValid,
    verdict: integrityValid ? 'LOCAL_INTEGRITY_MATCH_ONLY' : (!chainValid ? 'FAIL_CHAIN_BROKEN' : 'FAIL_ROOT_MISMATCH'),
    elapsedMs,
    auditTrail,
  };
}

/** Synthetic sample events; they are not evidence of a live production baseline. */
export const DEFAULT_BASELINE_EVENTS: Array<Omit<BaselineEvent, 'prevHash' | 'eventHash'>> = [
  {
    eventId: 'evt-001',
    sequenceNumber: 1,
    eventType: 'GENESIS',
    payload: { architecture: 'M00-M16', model: 'KEYMATRIX_MASTER_SYSTEM_MODEL_002', genesisNode: 'baku-core-hub-01' },
    timestamp: '2026-08-29T00:00:00.000Z',
    authorDid: 'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK',
  },
  {
    eventId: 'evt-002',
    sequenceNumber: 2,
    eventType: 'SHURA_RULE_RATIFIED',
    payload: { ruleId: 'SHURA_RULE_42', invariant: 'ZAKAT != TREASURY != WAQF != PRIVATE', failClosed: true },
    timestamp: '2026-08-29T00:05:00.000Z',
    authorDid: 'did:key:z6MkjTgpK3b98U8vQ7oP3Vq2E9L4hN1cM5gZ7rX3yW8aD6F',
  },
  {
    eventId: 'evt-003',
    sequenceNumber: 3,
    eventType: 'VAULT_INITIALIZED',
    payload: { vault: 'ZAKAT_VAULT', categories: 8, tamlikRequired: true, balance: 250000 },
    timestamp: '2026-08-29T00:10:00.000Z',
    authorDid: 'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK',
  },
  {
    eventId: 'evt-004',
    sequenceNumber: 4,
    eventType: 'VAULT_INITIALIZED',
    payload: { vault: 'WAQF_VAULT', aslAlWaqfInalienable: true, yieldDistributionOnly: true, capital: 5000000 },
    timestamp: '2026-08-29T00:15:00.000Z',
    authorDid: 'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK',
  },
  {
    eventId: 'evt-005',
    sequenceNumber: 5,
    eventType: 'POLICY_PROMULGATED',
    payload: { policyId: 'FAMILY_FARAAID_01', basis: 'Surah An-Nisa 4:11-12', awlAndRaddSupported: true },
    timestamp: '2026-08-29T00:20:00.000Z',
    authorDid: 'did:key:z6MkjTgpK3b98U8vQ7oP3Vq2E9L4hN1cM5gZ7rX3yW8aD6F',
  },
];

export const INITIAL_BASELINE_CANDIDATE: BaselineSnapshot = captureIndependentBaseline(DEFAULT_BASELINE_EVENTS);
/** @deprecated Legacy name; this is a candidate fixture, not a verified baseline. */
export const INITIAL_VERIFIED_BASELINE = INITIAL_BASELINE_CANDIDATE;

export function getHistoricalVerification(): {
  date: string;
  verdict: string;
  baselineHash: string;
  restoredHash: string;
  provenance: string;
  match: boolean;
  runtimeObserved: false;
  verificationScope: 'STATIC_HISTORICAL_FIXTURE';
} {
  const fixtureHash = 'cb118293954bdf367f469da0c78e74d31e4f880cec923de107ed8f2482f0020d';
  return {
    date: '2026-08-29',
    verdict: 'HOLD_NO_RUNTIME_EVIDENCE',
    baselineHash: fixtureHash,
    restoredHash: fixtureHash,
    provenance: 'SOURCE_CLAIM',
    match: true,
    runtimeObserved: false,
    verificationScope: 'STATIC_HISTORICAL_FIXTURE',
  };
}
