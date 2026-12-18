import { describe, expect, it } from 'vitest';
import { canonicalStringify } from '../dr/canonicalHash';
import { reconcileCrossSystemEvidence } from '../dr/evidenceConsistency';
import { recomputeDbHashes } from '../authority/dbBinding';
import { kmPa3DrProbe } from '../dr/observerProbe';

describe('Evidence truth boundary', () => {
  it('preserves distinct fractional values and Unicode code-point sequences', () => {
    expect(canonicalStringify({ value: 1.0000001 })).not.toBe(canonicalStringify({ value: 1.0000002 }));
    expect(canonicalStringify({ value: '\u00e9' })).not.toBe(canonicalStringify({ value: 'e\u0301' }));
  });

  it('rejects values that cannot be represented unambiguously as canonical JSON', () => {
    expect(() => canonicalStringify({ value: undefined })).toThrow();
    expect(() => canonicalStringify({ value: Number.NaN })).toThrow();
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => canonicalStringify(cyclic)).toThrow();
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

  it('does not claim a live DR invocation from a local fixture', async () => {
    const report = await kmPa3DrProbe('eu-central-1');
    expect(report.invocation).toBe('NOT_PERFORMED');
    expect(report.evidenceSource).toBe('SYNTHETIC_FIXTURE');
    expect(report.runtimeObserved).toBe(false);
    expect(report.match).toBe(false);
    expect(report.outcome).toBe('HOLD');
  });
});
