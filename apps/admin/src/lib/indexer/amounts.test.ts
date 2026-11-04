import { expect, it } from 'vitest';
import { usdcDecimalToStroops, usdcStroopsToDecimal } from '@fondealo/sdk/amounts';

it('converts USDC token units exactly across seven decimal places', () => {
  expect(usdcDecimalToStroops('1.0000001')).toBe('10000001');
  expect(usdcStroopsToDecimal('10000001')).toBe('1.0000001');
  expect(usdcStroopsToDecimal('10000000')).toBe('1');
  expect(usdcDecimalToStroops('1000000')).toBe('10000000000000');
});

it('rejects precision loss and scientific notation', () => {
  expect(() => usdcDecimalToStroops('1.00000001')).toThrow();
  expect(() => usdcDecimalToStroops('1e3')).toThrow();
  expect(() => usdcDecimalToStroops('-1')).toThrow();
});
