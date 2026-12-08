import { describe, expect, it } from 'vitest';
import {
  formatDateInRD,
  formatTimeInRD,
  getRDGreeting,
  getRDHours,
  parseDateSafely,
  toRDDateString,
} from './rd-date.util';

describe('rd-date.util (Dominican Republic AST / UTC-4 regression tests)', () => {
  it('keeps Dominican night-time UTC timestamps (20:00–23:59 RD) on the same calendar day', () => {
    // 2026-12-09T02:30:00Z is 2026-12-08 22:30 (10:30 PM) in Santo Domingo (UTC-4)
    const lateNightUtc = '2026-12-09T02:30:00Z';

    expect(toRDDateString(lateNightUtc)).toBe('2026-12-08');
    expect(formatDateInRD(lateNightUtc)).toBe('08/12/2026');
    expect(getRDHours(lateNightUtc)).toBe(22);
    expect(getRDGreeting(lateNightUtc)).toBe('Buenas noches');
  });

  it('rolls over to the next RD calendar day strictly after 04:00:00Z (00:00 RD)', () => {
    // 2026-12-09T03:59:59Z -> 2026-12-08 23:59:59 RD
    expect(toRDDateString('2026-12-09T03:59:59Z')).toBe('2026-12-08');
    // 2026-12-09T04:05:00Z -> 2026-12-09 00:05:00 RD
    expect(toRDDateString('2026-12-09T04:05:00Z')).toBe('2026-12-09');
    expect(getRDHours('2026-12-09T04:05:00Z')).toBe(0);
  });

  it('never shifts YYYY-MM-DD date-only strings backward by one day in RD', () => {
    expect(toRDDateString('2026-12-08')).toBe('2026-12-08');
    expect(formatDateInRD('2026-12-08')).toBe('08/12/2026');
  });

  it('treats backend ISO timestamps without a trailing Z as UTC and converts them to RD (UTC-4)', () => {
    // .NET/PostgreSQL sometimes serializes UTC timestamps without trailing 'Z'
    const noZNight = '2026-12-09T02:30:00';
    expect(toRDDateString(noZNight)).toBe('2026-12-08');
    expect(formatDateInRD(noZNight)).toBe('08/12/2026');

    // 2026-12-08T18:30:00Z -> 14:30 (02:30 p. m.) in RD
    const noZAfternoon = '2026-12-08T18:30:00';
    const parsed = parseDateSafely(noZAfternoon);
    expect(parsed.toISOString()).toBe('2026-12-08T18:30:00.000Z');
    expect(getRDHours(parsed)).toBe(14);
    expect(formatTimeInRD(noZAfternoon)).toContain('02:30');
  });

  it('handles null/empty/invalid dates safely and defaults to today when omitted', () => {
    expect(toRDDateString(null)).toBe('');
    expect(toRDDateString('')).toBe('');
    expect(toRDDateString('not-a-date')).toBe('');
    expect(toRDDateString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(formatDateInRD(null)).toBe('-');
    expect(formatDateInRD('not-a-date')).toBe('-');
    expect(formatTimeInRD(null)).toBe('-');
    expect(formatTimeInRD('not-a-date')).toBe('-');
  });
});
