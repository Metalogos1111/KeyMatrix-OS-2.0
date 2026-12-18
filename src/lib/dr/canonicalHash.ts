import CryptoJS from 'crypto-js';

export const KM_AUTH_HASH_V1 = 'KM-AUTH-HASH-V1';
export const KM_AUTH_HASH_V2 = 'KM-AUTH-HASH-V2';

/**
 * Legacy V1 canonicalizer retained for compatibility with existing stored hashes.
 * V1 rounds fractional numbers to six decimal places and NFC-normalizes strings.
 * Do not use V1 for new evidence chains.
 */
export function canonicalStringifyV1(value: any): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'null';
    return Number.isInteger(value) ? value.toString() : parseFloat(value.toFixed(6)).toString();
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return JSON.stringify(value.normalize('NFC'));
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringifyV1(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key.normalize('NFC'))}:${canonicalStringifyV1(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** @deprecated Use canonicalStringifyV2 for new evidence. */
export const canonicalStringify = canonicalStringifyV1;

/**
 * Strict V2 serializer for new evidence hashes.
 * Sorted UTF-16 object keys and ECMAScript number serialization are used.
 * Unsupported or ambiguous values fail closed; Unicode is not normalized.
 * This implementation does not claim full RFC 8785 conformance.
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

function stringifyCanonicalV2(value: any, ancestors: Set<object>): string {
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
            items.push(stringifyCanonicalV2(value[i], ancestors));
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
          return `${JSON.stringify(key)}:${stringifyCanonicalV2(value[key], ancestors)}`;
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

export function canonicalStringifyV2(value: any): string {
  return stringifyCanonicalV2(value, new Set<object>());
}

export function sha256CanonicalV1(value: any): string {
  return CryptoJS.SHA256(canonicalStringifyV1(value)).toString(CryptoJS.enc.Hex);
}

/** @deprecated Use sha256CanonicalV2 for new evidence. */
export const sha256Canonical = sha256CanonicalV1;

export function sha256CanonicalV2(value: any): string {
  return CryptoJS.SHA256(canonicalStringifyV2(value)).toString(CryptoJS.enc.Hex);
}

/** Legacy V1 runtime hash helper retained only for compatibility. */
export function rehashRuntimeState(runtimeStateText: string): string {
  try {
    return sha256CanonicalV1(JSON.parse(runtimeStateText));
  } catch {
    const sanitized = runtimeStateText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('--'))
      .sort()
      .join('\n');
    return CryptoJS.SHA256(sanitized).toString(CryptoJS.enc.Hex);
  }
}

/** Strict V2 runtime hash helper: malformed JSON is rejected, never line-sorted. */
export function rehashRuntimeStateV2(runtimeStateText: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(runtimeStateText);
  } catch {
    throw new TypeError('Runtime state must be valid JSON before V2 canonical hashing');
  }
  return sha256CanonicalV2(parsed);
}

/**
 * V1 compatibility sample. Expected hash uses sorted-key V1 serialization.
 */
export function verifyCanonicalHashSample(): {
  samplePayload: any;
  canonicalStr: string;
  hash: string;
  matchesExpected: boolean;
} {
  const samplePayload = {
    identity_id: 'id',
    capability_id: 'cap',
    scope: 's',
    request_nonce: 'n',
  };
  const canonicalStr = canonicalStringifyV1(samplePayload);
  const hash = sha256CanonicalV1(samplePayload);
  const expectedHash = 'f6c3713681e4eef71c9e3cdf157297dc1401d85c0e9e267750c871dc633fcfde';
  return { samplePayload, canonicalStr, hash, matchesExpected: hash === expectedHash };
}
