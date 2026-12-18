import CryptoJS from 'crypto-js';

export const KM_AUTH_HASH_V1 = 'KM-AUTH-HASH-V1';

/**
 * Deterministic JSON serialization for evidence hashing.
 * Object keys are sorted by UTF-16 code units and ECMAScript number formatting
 * is preserved. Unsupported values fail closed; no rounding or Unicode folding.
 */
function assertUnicodeScalarString(value: string): void {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        throw new TypeError('Canonical JSON rejects unpaired UTF-16 surrogates');
      }
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new TypeError('Canonical JSON rejects unpaired UTF-16 surrogates');
    }
  }
}

function stringifyCanonical(value: any, ancestors: Set<object>): string {
  if (value === null) return 'null';

  switch (typeof value) {
    case 'string':
      assertUnicodeScalarString(value);
      return JSON.stringify(value);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) {
        throw new TypeError('Canonical JSON requires finite numbers');
      }
      // ECMAScript JSON number serialization; do not round or truncate precision.
      return JSON.stringify(value);
    case 'object': {
      if (ancestors.has(value)) {
        throw new TypeError('Canonical JSON does not support cyclic values');
      }
      ancestors.add(value);
      try {
        if (Array.isArray(value)) {
          const items: string[] = [];
          for (let i = 0; i < value.length; i++) {
            if (!Object.prototype.hasOwnProperty.call(value, i)) {
              throw new TypeError('Canonical JSON does not support sparse arrays');
            }
            items.push(stringifyCanonical(value[i], ancestors));
          }
          return `[${items.join(',')}]`;
        }

        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) {
          throw new TypeError('Canonical JSON accepts only plain objects');
        }
        if (Object.getOwnPropertySymbols(value).length > 0) {
          throw new TypeError('Canonical JSON does not support symbol keys');
        }

        const keys = Object.keys(value).sort();
        const pairs = keys.map((key) => {
          assertUnicodeScalarString(key);
          if (value[key] === undefined || typeof value[key] === 'function') {
            throw new TypeError(`Canonical JSON does not support undefined/function at key: ${key}`);
          }
          return `${JSON.stringify(key)}:${stringifyCanonical(value[key], ancestors)}`;
        });
        return `{${pairs.join(',')}}`;
      } finally {
        ancestors.delete(value);
      }
    }
    default:
      throw new TypeError(`Canonical JSON does not support values of type ${typeof value}`);
  }
}

/**
 * Deterministic JSON canonicalization using sorted UTF-16 object keys and
 * ECMAScript number serialization. Unsupported or ambiguous values fail closed.
 * This implementation does not claim full RFC 8785 conformance.
 */
export function canonicalStringify(obj: any): string {
  return stringifyCanonical(obj, new Set<object>());
}

/**
 * SHA-256 hash of canonicalized JSON
 */
export function sha256Canonical(obj: any): string {
  const canonicalStr = canonicalStringify(obj);
  return CryptoJS.SHA256(canonicalStr).toString(CryptoJS.enc.Hex);
}

/**
 * Re-hashes raw PostgreSQL text or JSON payload string deterministically
 */
export function rehashRuntimeState(runtimeStateText: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(runtimeStateText);
  } catch {
    throw new TypeError('Runtime state must be valid JSON before canonical hashing');
  }
  return sha256Canonical(parsed);
}

/**
 * Verification test assertion for remediation run sample payload
 * Payload: {"identity_id":"id","capability_id":"cap","scope":"s","request_nonce":"n"}
 * Expected Hash: 517c116cebb201101113ec99ca135ba8dd506d9a1d90ec57ef3705984113a338
 */
export function verifyCanonicalHashSample(): { samplePayload: any; canonicalStr: string; hash: string; matchesExpected: boolean } {
  const samplePayload = {
    identity_id: 'id',
    capability_id: 'cap',
    scope: 's',
    request_nonce: 'n',
  };

  const canonicalStr = canonicalStringify(samplePayload);
  const hash = sha256Canonical(samplePayload);
  const expectedHash = '517c116cebb201101113ec99ca135ba8dd506d9a1d90ec57ef3705984113a338';

  return {
    samplePayload,
    canonicalStr,
    hash,
    matchesExpected: hash === expectedHash,
  };
}
