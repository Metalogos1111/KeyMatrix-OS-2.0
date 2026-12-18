import { describe, expect, it } from 'vitest';
import { canonicalStringifyV1, canonicalStringifyV2, verifyCanonicalHashSample } from '../dr/canonicalHash';
import { reconcileCrossSystemEvidence } from '../dr/evidenceConsistency';
import { recomputeDbHashes } from '../authority/dbBinding';
import { kmPa3DrProbe } from '../dr/observerProbe';
import { captureIndependentBaseline, DEFAULT_BASELINE_EVENTS, verifyAndReplayBaseline, getHistoricalVerification } from '../dr/baselineProvenance';

describe('Evidence truth boundary', () => {
  it('preserves distinct fractional values and Unicode code-point sequences in V2', () => {
    expect(canonicalStringifyV2({ value: 1.0000001 })).not.toBe(canonicalStringifyV2({ value: 1.0000002 }));
    expect(canonicalStringifyV2({ value: '\u00e9' })).not.toBe(canonicalStringifyV2({ value: 'e\u0301' }));
  });

  it('keeps legacy V1 hashes stable and exposes their compatibility sample', () => {
    expect(verifyCanonicalHashSample().matchesExpected).toBe(true);
    expect(canonicalStringifyV1({ value: 1.0000001 })).toBe(canonicalStringifyV1({ value: 1.0000002 }));
    expect(canonicalStringifyV2({ value: 1.0000001 })).not.toBe(canonicalStringifyV2({ value: 1.0000002 }));
  });

  it('rejects values that cannot be represented unambiguously as canonical JSON', () => {
    expect(() => canonicalStringifyV2({ value: undefined })).toThrow();
    expect(() => canonicalStringifyV2({ value: Number.NaN })).toThrow();
    expect(() => canonicalStringifyV2(new Array(1))).toThrow();
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => canonicalStringifyV2(cyclic)).toThrow();
  });

  it('does not promote a synthetic cross-system hash comparison', () => {
    const report = reconcileCrossSystemEvidence();
    expect(report.evidenceSource).toBe('SYNTHETIC_FIXTURE');
    expect(report.runtimeObserved).toBe(false);
    expect(report.authorityHashBindingStatus).toBe('OPEN');
    expect(report.crossSystemVerdict).toBe('HOLD_EVIDENCE_CLOSURE_IN_PROGRESS');
    expect(report.nodes.every((node) => node.verified === false)).toBe(true);
  });

  it('does not report static database declarations as live remediation', () => {
    const report = recomputeDbHashes();
    expect(report.evidenceSource).toBe('STATIC_DECLARATION');
    expect(report.runtimeObserved).toBe(false);
    expect(report.authorityHashBindingStatus).toBe('NOT_OBSERVED');
    expect(report.recomputedRecordsCount).toBeNull();
    expect(report.requestHashMismatchGuards).toBeNull();
    expect(report.registeredSurfaces.every((surface) => surface.status === 'DECLARED')).toBe(true);
  });

  it('keeps local baseline integrity separate from independent provenance', () => {
    const baseline = captureIndependentBaseline(DEFAULT_BASELINE_EVENTS);
    const replay = verifyAndReplayBaseline(baseline);
    expect(baseline.provenance).toBe('SOURCE_CLAIM');
    expect(baseline.hashVersion).toBe('KM-AUTH-HASH-V2');
    expect(baseline.immutable).toBe(false);
    expect(baseline.signature).toBe('UNSIGNED');
    expect(replay.integrityValid).toBe(true);
    expect(replay.verified).toBe(false);
    expect(replay.independentProvenanceVerified).toBe(false);
    expect(replay.verdict).toBe('LOCAL_INTEGRITY_MATCH_ONLY');
    const historical = getHistoricalVerification();
    expect(historical.verdict).toBe('HOLD_NO_RUNTIME_EVIDENCE');
    expect(historical.match).toBeNull();
    expect(historical.runtimeObserved).toBe(false);
  });

  it('does not claim a live DR invocation from a local fixture', async () => {
    const report = await kmPa3DrProbe('eu-central-1');
    expect(report.invocation).toBe('NOT_PERFORMED');
    expect(report.evidenceSource).toBe('SYNTHETIC_FIXTURE');
    expect(report.hashVersion).toBe('KM-AUTH-HASH-V2');
    expect(report.runtimeObserved).toBe(false);
    expect(report.match).toBe(false);
    expect(report.outcome).toBe('HOLD');
  });
});
