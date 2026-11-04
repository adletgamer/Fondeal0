const SCALE = 10_000_000n;

/** Exact Stellar asset units; rejects floats, scientific notation and excess precision. */
export function usdcDecimalToStroops(value: string): string {
  if (!/^(0|[1-9]\d*)(\.\d{1,7})?$/.test(value))
    throw new Error('USDC amount must be a nonnegative decimal with at most seven places');
  const [whole, fraction = ''] = value.split('.');
  return (BigInt(whole!) * SCALE + BigInt(fraction.padEnd(7, '0') || '0')).toString();
}

export function usdcStroopsToDecimal(value: string): string {
  if (!/^-?\d+$/.test(value)) throw new Error('Invalid token units');
  const units = BigInt(value);
  const sign = units < 0n ? '-' : '';
  const absolute = units < 0n ? -units : units;
  const fraction = (absolute % SCALE).toString().padStart(7, '0').replace(/0+$/, '');
  return `${sign}${absolute / SCALE}${fraction ? `.${fraction}` : ''}`;
}
