import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/utils/dateUtils.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { fitsAvailabilityPeriod, getWatDateString, getWatDayName, buildWatIso, findNextAvailableSlot } =
  await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

const morning = { day: 'Monday', enabled: true, start: '09:00', end: '12:00' };
const afternoon = { day: 'Monday', enabled: true, start: '13:00', end: '17:00' };

test('slots fit the period and align with its duration', () => {
  assert.equal(fitsAvailabilityPeriod(540, 30, morning), true);
  assert.equal(fitsAvailabilityPeriod(690, 30, morning), true);
  assert.equal(fitsAvailabilityPeriod(700, 30, morning), false);
  assert.equal(fitsAvailabilityPeriod(720, 30, morning), false);
  assert.equal(fitsAvailabilityPeriod(750, 30, afternoon), false);
  assert.equal(fitsAvailabilityPeriod(780, 30, afternoon), true);
  assert.equal(fitsAvailabilityPeriod(540, 30, { ...morning, enabled: false }), false);
  assert.equal(fitsAvailabilityPeriod(540, 0, morning), false);
});

test('WAT dates and slot timestamps cross UTC midnight consistently', () => {
  assert.equal(getWatDateString(new Date('2026-02-01T23:30:00Z')), '2026-02-02');
  assert.equal(getWatDayName('2026-02-02'), 'Monday');
  assert.equal(buildWatIso('2026-02-02', '09:00'), '2026-02-02T08:00:00.000Z');
});

test('next available slot skips bookings and blocked dates', () => {
  const now = Date.parse('2026-02-02T07:00:00Z');
  const booked = [{ start: Date.parse('2026-02-02T08:00:00Z'), end: Date.parse('2026-02-02T08:30:00Z') }];
  assert.equal(findNextAvailableSlot([morning], [], 30, booked, now), '2026-02-02T08:30:00.000Z');
  assert.equal(findNextAvailableSlot([morning], ['2026-02-02'], 30, booked, now), '2026-02-09T08:00:00.000Z');
  assert.equal(findNextAvailableSlot([], [], 30, [], now), null);
  assert.equal(findNextAvailableSlot([morning], [], 0, [], now), null);
});
