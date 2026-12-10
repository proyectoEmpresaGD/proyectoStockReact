import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidISODateString, safeISO, compareISO, laborCalendarEntriesForYear,
  buildNonWorkingSetForYears, buildDateList, daysBetweenInclusive,
  shiftRangeToYear, buildComparisonDateLists, getLaborCalendarStatsForRange,
} from '../../src/features/facturacion/laborCalendar.js';

test('facturación: fechas ISO imposibles y bisiestos se distinguen', () => {
  assert.equal(isValidISODateString('2024-02-29'), true);
  assert.equal(isValidISODateString('2026-02-29'), false);
  assert.equal(isValidISODateString('2026-13-01'), false);
  assert.equal(safeISO('2026-02-30', '2026-02-28'), '2026-02-28');
  assert.equal(compareISO('2026-02-28', '2026-03-01'), -1);
  assert.equal(compareISO('inválida', '2026-03-01'), null);
});

test('facturación: se conservan los festivos registrados de Montilla en 2025 y 2026', () => {
  const y2025 = laborCalendarEntriesForYear(2025).map((item) => item.date);
  const y2026 = laborCalendarEntriesForYear(2026).map((item) => item.date);
  assert.ok(y2025.includes('2025-07-14'));
  assert.ok(y2025.includes('2025-09-08'));
  assert.ok(y2026.includes('2026-07-14'));
  assert.ok(y2026.includes('2026-09-07'));
  assert.ok(y2026.includes('2026-12-07'));
});

test('facturación: comparar rangos de diciembre/enero conserva salto de año', () => {
  assert.deepEqual(shiftRangeToYear('2026-12-30', '2027-01-05', 2025), {
    from: '2025-12-30', to: '2026-01-05',
  });
  assert.deepEqual(shiftRangeToYear('2024-02-29', '2024-03-01', 2025), {
    from: '2025-02-28', to: '2025-03-01',
  });
});

test('facturación: fines de semana y festivos se excluyen solamente en modo laborable', () => {
  const nonWorkingSet = buildNonWorkingSetForYears([2026]);
  const all = buildDateList('2026-12-05', '2026-12-08').map((d) => d.toISOString().slice(0,10));
  const working = buildDateList('2026-12-05', '2026-12-08', {
    excludeNonWorking: true, nonWorkingSet,
  });
  assert.deepEqual(all, ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']);
  assert.deepEqual(working, []);
  assert.equal(daysBetweenInclusive('2026-12-05', '2026-12-08'), 4);
});

test('facturación: comparativa contable y comparativa de días laborables no se mezclan', () => {
  const nonWorkingSet = buildNonWorkingSetForYears([2025, 2026]);
  const calendar = buildComparisonDateLists('2026-12-05','2026-12-08',2025,'calendar_date',nonWorkingSet);
  const business = buildComparisonDateLists('2026-12-05','2026-12-08',2025,'business_day',nonWorkingSet);
  assert.equal(calendar.currentDates.length,4);
  assert.equal(business.currentDates.length,0);
  const stats = getLaborCalendarStatsForRange('2026-12-05','2026-12-08',laborCalendarEntriesForYear(2026));
  assert.equal(stats.workingDays,0);
});
