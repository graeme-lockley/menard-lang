/** Host mirrors of the native `std/float` runtime intrinsics (LIB-01). */
import { canonicalFloat } from "./float-order.ts";

/** Strict decimal bytes already validated by Menard; also accepts nan/inf/-inf. */
export function parseDecimal(bytes: Uint8Array): number {
  const s = new TextDecoder().decode(bytes);
  if (s === "nan") return canonicalFloat(Number.NaN);
  if (s === "inf") return Number.POSITIVE_INFINITY;
  if (s === "-inf") return Number.NEGATIVE_INFINITY;
  return canonicalFloat(Number(s));
}

export function isNan(f: number): boolean {
  return Number.isNaN(f);
}

export function isInfinite(f: number): boolean {
  return f === Number.POSITIVE_INFINITY || f === Number.NEGATIVE_INFINITY;
}

export function toIntTrunc(f: number): bigint {
  if (!(f >= -4611686018427387904 && f < 4611686018427387904)) {
    throw new RangeError("float to-int trunc out of range");
  }
  return BigInt(Math.trunc(f));
}

export function floatSqrt(f: number): number {
  if (f === 0) return canonicalFloat(f);
  return canonicalFloat(Math.sqrt(f));
}

export function floatFloor(f: number): number {
  if (f === 0) return canonicalFloat(f);
  return canonicalFloat(Math.floor(f));
}

export function floatCeil(f: number): number {
  if (f === 0) return canonicalFloat(f);
  return canonicalFloat(Math.ceil(f));
}

export function floatRound(f: number): number {
  if (Number.isNaN(f) || !Number.isFinite(f) || f === 0) return canonicalFloat(f);
  if (Math.abs(f) >= 4503599627370496) return canonicalFloat(f);
  const r = Math.floor(Math.abs(f) + 0.5);
  return canonicalFloat(f < 0 ? -r : r);
}

export function floatTrunc(f: number): number {
  if (f === 0) return canonicalFloat(f);
  return canonicalFloat(Math.trunc(f));
}
