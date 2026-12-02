import { expect, it } from 'vitest';
import { dateLabel, initials, timeLabel } from './format';

it('formats optional dates explicitly and consistently in UTC', () => {
  expect(dateLabel(null)).toBe('Not set'); expect(dateLabel('2026-12-02')).toBe('Dec 2, 2026');
  expect(timeLabel('2026-12-02T23:10:00-05:00')).toBe('Dec 3, 4:10 AM UTC');
});
it('derives short visual company labels without altering the full name', () => {
  expect(initials('  Northstar Studio ')).toBe('NS'); expect(initials('One')).toBe('O'); expect(initials('A Very Long Name')).toBe('AV');
});
