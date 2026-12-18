import { canonicalStringifyV2, sha256CanonicalV2 } from './canonicalHash';

export interface CrossSystemNodeState {
  systemId: 'PRIMARY_BAKU' | 'DR_FRANKFURT' | 'EDGE_SINGAPORE';
  nodeName: string;
  role: 'PRIMARY' | 'DISASTER_RECOVERY' | 'EDGE_REPLICA';
  rawStatus: 'PENDING_RUNTIME_RECOVERY' | 'PASS_CONTROLLED_EXTERNAL_RECOVERY' | 'SYNCED';
  rawHash: string;
  canonicalHash: string;
  serializationType: 'UNCANONICALIZED_RAW' | 'CANONICAL_HASH_002' | 'CANONICAL_HASH_002';
  verified: boolean;
}

export interface CanonicalSerializationReport {
  timestamp: string;
  specVersion: 'HASH-002-CANONICAL-v2';
  primaryBeforeHash: string;
  drBeforeHash: string;
  reconciliationStatus: 'MATCHED' | 'DISCREPANCY';
  unifiedCanonicalHash: string;
  authorityHashBindingStatus: 'FULLY_REMEDIATED' | 'PARTIALLY_REMEDIATED' | 'OPEN';
  crossSystemVerdict: 'PASS' | 'HOLD_EVIDENCE_CLOSURE_IN_PROGRESS';
  evidenceSource: 'SYNTHETIC_FIXTURE';
  runtimeObserved: false;
  appliedRules: string[];
  nodes: CrossSystemNodeState[];
}

/** Canonical JSON serialization used by local fixture calculations. */
export function canonicalSerializeJson(input: any): string {
  return canonicalStringifyV2(input);
}

/**
 * Legacy diagnostic normalization only; sorting SQL dump lines is not a
 * canonical state serializer and must not be used as cryptographic evidence.
 */
export function canonicalPostgresText(rawRow: string): string {
  return rawRow
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('--'))
    .sort()
    .join('\n');
}

/** Calculates a local deterministic hash; it does not bind a database record. */
export function computeCanonicalHash(payload: Record<string, any>): string {
  return `0x${sha256CanonicalV2(payload)}`;
}

/**
 * Compares two local synthetic fixtures only. This does not read Primary, DR,
 * runtime state, PostgreSQL, TEE evidence, or an independent witness.
 */
export function reconcileCrossSystemEvidence(): CanonicalSerializationReport {
  const primaryRawState = {
    system_version: '2.0.0',
    authority_rule: 'SHURA_RULE_42',
    fail_closed: true,
    vault_zakat_balance: 250000.0,
    vault_waqf_balance: 5000000.0,
    node_id: 'baku-primary-core-01',
    evidence_status: 'PA-P2',
  };

  const drRawState = {
    evidence_status: 'PA-P2',
    fail_closed: true,
    node_id: 'baku-primary-core-01',
    system_version: '2.0.0',
    vault_waqf_balance: 5000000.0,
    authority_rule: 'SHURA_RULE_42',
    vault_zakat_balance: 250000.0,
  };

  const primaryRawHash = 'cb110c73e9262f0020d912ae01844fa03487c92b8d4e9281e7790b8f440a2341';
  const drRawHash = '8f003a28b030b114ea02241947b198129bbcf45781a7428cb20919428b49e102';
  const unifiedCanonicalHash = computeCanonicalHash(primaryRawState);
  const drCanonicalHash = computeCanonicalHash(drRawState);
  const hashesMatch = unifiedCanonicalHash === drCanonicalHash;

  const nodes: CrossSystemNodeState[] = [
    {
      systemId: 'PRIMARY_BAKU',
      nodeName: 'Primary Cluster (Baku Hub)',
      role: 'PRIMARY',
      rawStatus: 'PENDING_RUNTIME_RECOVERY',
      rawHash: primaryRawHash,
      canonicalHash: unifiedCanonicalHash,
      serializationType: 'CANONICAL_HASH_001',
      verified: false,
    },
    {
      systemId: 'DR_FRANKFURT',
      nodeName: 'Disaster Recovery (Frankfurt Enclave)',
      role: 'DISASTER_RECOVERY',
      rawStatus: 'PENDING_RUNTIME_RECOVERY',
      rawHash: drRawHash,
      canonicalHash: drCanonicalHash,
      serializationType: 'CANONICAL_HASH_001',
      verified: false,
    },
    {
      systemId: 'EDGE_SINGAPORE',
      nodeName: 'Edge Mesh Node (Singapore Edge)',
      role: 'EDGE_REPLICA',
      rawStatus: 'PENDING_RUNTIME_RECOVERY',
      rawHash: drRawHash,
      canonicalHash: unifiedCanonicalHash,
      serializationType: 'CANONICAL_HASH_001',
      verified: false,
    },
  ];

  return {
    timestamp: new Date().toISOString(),
    specVersion: 'HASH-002-CANONICAL-v2',
    primaryBeforeHash: primaryRawHash,
    drBeforeHash: drRawHash,
    reconciliationStatus: hashesMatch ? 'MATCHED' : 'DISCREPANCY',
    unifiedCanonicalHash,
    authorityHashBindingStatus: 'OPEN',
    crossSystemVerdict: 'HOLD_EVIDENCE_CLOSURE_IN_PROGRESS',
    evidenceSource: 'SYNTHETIC_FIXTURE',
    runtimeObserved: false,
    appliedRules: [
      'RULE_01: Recursive object-key ordering for deterministic fixture serialization',
      'RULE_02: ECMAScript number serialization without six-decimal rounding',
      'RULE_03: Compact JSON output without non-semantic whitespace',
      'RULE_04: Unicode scalar sequences are preserved; no normalization is applied',
      'RULE_05: No PostgreSQL, TEE, or external evidence binding is performed by this fixture',
    ],
    nodes,
  };
}
