export interface AuthoritySurfaceInfo {
  surfaceId: string;
  name: string;
  rpcGranteeCheck: boolean | null;
  requestHashGuardActive: boolean | null;
  evidenceHashGuardActive: boolean | null;
  status: 'DECLARED' | 'OPEN';
}

export interface DbRecomputationReport {
  timestamp: string;
  totalSurfaces: number;
  evidenceSource: 'STATIC_DECLARATION';
  runtimeObserved: false;
  dbRpcExecuteGrantees: string[] | null;
  anonymousExecuteCount: number | null;
  authenticatedExecuteCount: number | null;
  verifyJwt: boolean | null;
  recomputedRecordsCount: number | null;
  requestHashMismatchGuards: number | null;
  evidenceHashMismatchGuards: number | null;
  authorityHashBindingStatus: 'NOT_OBSERVED' | 'DECLARED_ONLY';
  registeredSurfaces: AuthoritySurfaceInfo[];
}

/**
 * Legacy report shape retained for UI compatibility.
 * Values are static declarations only; this function performs no DB query.
 */
export function recomputeDbHashes(): DbRecomputationReport {
  const registeredSurfaces: AuthoritySurfaceInfo[] = [
    { surfaceId: 'km-authority-gate', name: 'KeyMatrix Authority Gate', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-tee-isolation', name: 'TEE Enclave Memory Isolation', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-shura-vote-engine', name: 'Shura Ratification Engine', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-zakat-vault', name: 'PrimeCore Zakat Vault', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-waqf-vault', name: 'PrimeCore Waqf Vault', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-treasury-vault', name: 'PrimeCore Treasury Vault', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-faraaid-engine', name: 'Family Faraaid Inheritance Engine', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-burial-support', name: 'Civilization Burial Support Vault', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-dr-sync-probe', name: 'Disaster Recovery Sync Probe', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-por-resonance', name: 'Proof of Resonance Diagnostic Probe', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
    { surfaceId: 'km-wan-byz-validator', name: 'WAN Byzantine Consensus Engine', rpcGranteeCheck: null, requestHashGuardActive: null, evidenceHashGuardActive: null, status: 'DECLARED' },
  ];

  return {
    timestamp: new Date().toISOString(),
    totalSurfaces: registeredSurfaces.length,
    evidenceSource: 'STATIC_DECLARATION',
    runtimeObserved: false,
    dbRpcExecuteGrantees: null,
    anonymousExecuteCount: null,
    authenticatedExecuteCount: null,
    verifyJwt: null,
    recomputedRecordsCount: null,
    requestHashMismatchGuards: null,
    evidenceHashMismatchGuards: null,
    authorityHashBindingStatus: 'NOT_OBSERVED',
    registeredSurfaces,
  };
}
