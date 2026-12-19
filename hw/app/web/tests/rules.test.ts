import { afterEach, describe, expect, it } from 'vitest';
import {
  admitNormal, bangkokDate, csvReport, evaluateStatus, MAX_ATTEMPTS, okRate, pickGroup,
  reasonOk, retryAfterSeconds, shouldRetry, validAnswer, validateBatch,
} from '../lib/rules';

const jpeg = (name = 'image.jpg', size = 3) => ({
  name, size,
  async arrayBuffer() { return Uint8Array.from([0xff, 0xd8, 0xff]).buffer; },
});

afterEach(() => { delete process.env.BUG_MODE; });

describe('SiteGate business rules', () => {
  it('applies R1-R4 priority and exact integer boundaries', () => {
    expect(evaluateStatus({ P: 0, NH: 0, NM: 0, NV: 0 })).toBe('INVALID');
    expect(evaluateStatus({ P: 16, NH: 0, NM: 0, NV: 0 })).toBe('INVALID');
    expect(evaluateStatus({ P: 4, NH: 1, NM: 0, NV: 0 })).toBe('ALERT');
    expect(evaluateStatus({ P: 4, NH: 0, NM: 1, NV: 0 })).toBe('WARN');
    expect(evaluateStatus({ P: 4, NH: 0, NM: 2, NV: 0 })).toBe('ALERT');
    expect(evaluateStatus({ P: 4, NH: 0, NM: 0, NV: 2 })).toBe('WARN');
    expect(evaluateStatus({ P: 4, NH: 0, NM: 0, NV: 3 })).toBe('ALERT');
    expect(evaluateStatus({ P: 3, NH: 0, NM: 0, NV: 0 })).toBe('OK');
  });

  it('enables only the three documented edge bugs at runtime', async () => {
    process.env.BUG_MODE = '1';
    expect(evaluateStatus({ P: 4, NH: 0, NM: 0, NV: 2 })).toBe('ALERT');
    expect(evaluateStatus({ P: 16, NH: 0, NM: 0, NV: 0 })).toBe('OK');
    expect(evaluateStatus({ P: 4, NH: 0, NM: 0, NV: 1 })).toBe('WARN');
    expect((await validateBatch(Array.from({ length: 5 }, (_, i) => jpeg(`f${i}.jpg`)), true)).ok).toBe(false);
    expect((await validateBatch(Array.from({ length: 5 }, (_, i) => jpeg(`f${i}.jpg`)), false)).ok).toBe(true);
  });

  it('validates file count, urgent limit, extension, magic bytes and size', async () => {
    expect((await validateBatch([], false)).ok).toBe(false);
    expect((await validateBatch(Array.from({ length: 31 }, (_, i) => jpeg(`${i}.jpg`)), false)).ok).toBe(false);
    expect((await validateBatch(Array.from({ length: 6 }, (_, i) => jpeg(`${i}.jpg`)), true)).ok).toBe(false);
    expect((await validateBatch([jpeg('fake.gif')], false)).ok).toBe(false);
    expect((await validateBatch([{ ...jpeg(), async arrayBuffer() { return Uint8Array.from([0, 1, 2]).buffer; } }], false)).ok).toBe(false);
    expect((await validateBatch([jpeg('too-big.jpg', 5_242_881)], false)).ok).toBe(false);
    expect((await validateBatch([jpeg('limit.jpg', 5_242_880)], false)).ok).toBe(true);
  });

  it('validates upstream answer fields and retry budget', () => {
    expect(validAnswer({ P: 999, NH: 0, NM: 3, NV: 4 })).toBe(true);
    expect(validAnswer({ P: 1, NH: 0, NM: 0 })).toBe(false);
    expect(validAnswer({ P: 1000, NH: 0, NM: 0, NV: 0 })).toBe(false);
    expect(MAX_ATTEMPTS).toBe(3);
    expect(shouldRetry(1)).toBe(true);
    expect(shouldRetry(2)).toBe(true);
    expect(shouldRetry(3)).toBe(false);
  });

  it('enforces the urgent ratio and normal queue admission', () => {
    expect(pickGroup(true, 3)).toBe('urgent');
    expect(pickGroup(true, 4)).toBe('normal');
    expect(pickGroup(false, 9)).toBe('urgent');
    expect(admitNormal(199, 1)).toBe(true);
    expect(admitNormal(199, 2)).toBe(false);
    expect(retryAfterSeconds(199, 2)).toBe(60);
    expect(retryAfterSeconds(200, 9)).toBe(120);
  });

  it('counts Unicode code points and rounds report rates as specified', () => {
    expect(reasonOk('  abcdefghi  ')).toBe(false);
    expect(reasonOk('  abcdefghij  ')).toBe(true);
    expect(reasonOk('ไทยภาษาไทย!')).toBe(true);
    expect(okRate(0, 0, 0)).toEqual({ text: 'NA', red: false });
    expect(okRate(9, 1, 0)).toEqual({ text: '90.0', red: false });
    expect(okRate(89, 11, 0)).toEqual({ text: '89.0', red: true });
    expect(bangkokDate('2026-12-18T17:30:00.000Z')).toBe('2026-12-19');
    const csv = csvReport([{ date: '2026-12-19', unit: 'U1', total: 2, ok: 1, warn: 1, alert: 0, invalid: 0, error: 0, ok_rate: '50.0', red: true }]);
    expect(csv).toBe('date,unit,total,ok,warn,alert,invalid,error,ok_rate\r\n2026-12-19,U1,2,1,1,0,0,0,50.0\r\n');
  });
});
