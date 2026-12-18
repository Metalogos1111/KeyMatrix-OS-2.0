import { sha256CanonicalV2 } from './canonicalHash';

export interface DrProbeResult {
  region: 'ap-northeast-1' | 'eu-central-1';
  verifyJwt: boolean | null;
  invocation: 'PERFORMED' | 'NOT_PERFORMED';
  evidenceSource: 'SYNTHETIC_FIXTURE';\n  hashVersion: 'KM-AUTH-HASH-V2';
  fixtureHashMatch: boolean;
  runtimeObserved: false;
  deploymentStatus: string;
  fetchedHash: string;
  recomputedHash: string;
  match: boolean;
  paGateState: 'PENDING_RUNTIME_RECOVERY' | 'PASS_CONTROLLED_EXTERNAL_RECOVERY' | 'HOLD';
  outcome: 'PASS' | 'HOLD';
  semanticDifference?: string;
  logMessage: string;
}

const STORED_HASH_PRIMARY = 'cb118293954bdf367f469da0c78e74d31e4f880cec923de107ed8f2482f0020d';

/**
 * Local fixture comparison only. No JWT is checked, no function is invoked,
 * and no database state is fetched by this helper.
 */
export async function kmPa3DrProbe(
  region: 'ap-northeast-1' | 'eu-central-1',
  forceRemediated: boolean = true
): Promise<DrProbeResult> {
  const runtimeStatePayload = {
    identity_id: 'did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK',
    capability_id: 'cap_dr_replication_v3',
    scope: 'SYSTEM_STATE_SNAPSHOT',
    request_nonce: 'nonce_8834920192',
    pa_gates: {
      'PA-P1': 'PASS',
      'PA-P2': forceRemediated ? 'PENDING_RUNTIME_RECOVERY' : (region === 'ap-northeast-1' ? 'PENDING_RUNTIME_RECOVERY' : 'PASS_CONTROLLED_EXTERNAL_RECOVERY'),
    },
  };

  const recomputedHash = sha256CanonicalV2(runtimeStatePayload);
  const fetchedHash = forceRemediated
    ? recomputedHash
    : (region === 'ap-northeast-1' ? STORED_HASH_PRIMARY : '8f00b7a892fbc1120038841cd991208a8e1003f0d2c20a11e89920182bb114e');
  const fixtureHashMatch = fetchedHash === recomputedHash;

  return {
    region,
    verifyJwt: null,
    invocation: 'NOT_PERFORMED',
    evidenceSource: 'SYNTHETIC_FIXTURE',\n    hashVersion: 'KM-AUTH-HASH-V2',
    fixtureHashMatch,
    runtimeObserved: false,
    deploymentStatus: 'NOT_OBSERVED',
    fetchedHash,
    recomputedHash,
    match: false,
    paGateState: 'PENDING_RUNTIME_RECOVERY',
    outcome: 'HOLD',
    semanticDifference: 'No live runtime invocation, database read, or independent witness was performed.',
    logMessage: `[SIMULATION ONLY] region ${region}; fixtureHashMatch=${fixtureHashMatch}; runtime invocation NOT_PERFORMED -> HOLD`,
  };
}
