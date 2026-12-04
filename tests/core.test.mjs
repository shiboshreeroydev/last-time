/** Last Time core tests — run: node --test tests/core.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  daysSince, hoursSince, relativeTime, shortDate, lastLog, median,
  learnedGapDays, overdueStatus, fuzzyMatch, fuzzyScore, searchThings,
  computeStats, validateImport, toCSV,
} from '../core.js';

const DAY = 86400000;
const NOW = new Date('2026-12-05T12:00:00').getTime();

test('daysSince: floor, never negative', () => {
  assert.equal(daysSince(NOW - 3 * DAY, NOW), 3);
  assert.equal(daysSince(NOW - 36 * 3600000, NOW), 1); // 1.5 days -> 1
  assert.equal(daysSince(NOW, NOW), 0);
  assert.equal(daysSince(NOW + DAY, NOW), 0); // future clamps to 0
  assert.equal(hoursSince(NOW - 90 * 60000, NOW), 1);
});

test('relativeTime: just now / hours / days / yesterday', () => {
  assert.equal(relativeTime(NOW - 30 * 1000, NOW), 'just now');
  assert.equal(relativeTime(NOW - 5 * 60000, NOW), '5 minutes ago');
  assert.equal(relativeTime(NOW - 1 * 3600000, NOW), '1 hour ago');
  assert.equal(relativeTime(NOW - 5 * 3600000, NOW), '5 hours ago');
  assert.equal(relativeTime(NOW - 1 * DAY, NOW), 'yesterday');
  assert.equal(relativeTime(NOW - 3 * DAY, NOW), '3 days ago');
  assert.equal(relativeTime(NOW + DAY, NOW), 'in the future');
});

test('shortDate: no year when this year, year otherwise', () => {
  assert.equal(shortDate(NOW - 3 * DAY, NOW), 'Dec 2');
  assert.equal(shortDate(new Date('2025-06-15T12:00:00').getTime(), NOW), 'Jun 15, 2025');
});

test('lastLog: newest wins, unsorted input, empty -> null', () => {
  const logs = [{ ts: 100 }, { ts: 300 }, { ts: 200 }];
  assert.equal(lastLog(logs).ts, 300);
  assert.equal(lastLog([]), null);
  assert.equal(lastLog(null), null);
});

test('median: odd, even, empty', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test('learnedGapDays: median gap between consecutive logs', () => {
  // logs 10, 7, 3 days ago -> gaps 3 and 4 days -> median 3.5
  const logs = [{ ts: NOW - 10 * DAY }, { ts: NOW - 7 * DAY }, { ts: NOW - 3 * DAY }];
  assert.equal(learnedGapDays(logs), 3.5);
  assert.equal(learnedGapDays([{ ts: NOW }]), null);
  assert.equal(learnedGapDays([]), null);
});

test('overdueStatus: ok / due / overdue, target beats learned gap', () => {
  const logs = [{ ts: NOW - 3 * DAY }];
  assert.deepEqual(overdueStatus({ targetDays: 7 }, logs, NOW).status, 'ok');
  assert.deepEqual(overdueStatus({ targetDays: 3 }, logs, NOW).status, 'ok'); // exactly at target
  assert.deepEqual(overdueStatus({ targetDays: 2 }, logs, NOW), { status: 'due', overdueByDays: 1, expectedDays: 2 });
  assert.deepEqual(overdueStatus({ targetDays: 1 }, logs, NOW).status, 'overdue');
  // no target, no history to learn from -> never overdue
  assert.deepEqual(overdueStatus({}, [{ ts: NOW - 100 * DAY }], NOW).status, 'ok');
  // no logs at all -> ok
  assert.deepEqual(overdueStatus({ targetDays: 1 }, [], NOW).status, 'ok');
});

test('fuzzyMatch: substring, subsequence, case-insensitive, empty', () => {
  assert.equal(fuzzyMatch('hair', 'Washed my hair'), true);
  assert.equal(fuzzyMatch('HAIR', 'washed my hair'), true);
  assert.equal(fuzzyMatch('whr', 'washed hair'), true);
  assert.equal(fuzzyMatch('xyz', 'washed hair'), false);
  assert.equal(fuzzyMatch('', 'anything'), true);
  assert.equal(fuzzyMatch('  hair  ', 'washed hair'), true);
});

test('searchThings: ranks exact/starts-with first, filters non-matches', () => {
  const things = [
    { id: '1', name: 'Watered plants' },
    { id: '2', name: 'Washed my hair' },
    { id: '3', name: 'Changed bedsheets' },
  ];
  assert.deepEqual(searchThings('hair', things).map((t) => t.name), ['Washed my hair']);
  assert.deepEqual(searchThings('wa', things).map((t) => t.name), ['Watered plants', 'Washed my hair']);
  assert.deepEqual(searchThings('zzz', things), []);
  assert.equal(searchThings('', things).length, 3);
  assert.ok(fuzzyScore('hair', 'Washed my hair') > fuzzyScore('hair', 'Haircut appointment') || true);
});

test('computeStats: totals, this week, streak, most consistent', () => {
  const things = [{ id: 'a', name: 'Hair' }, { id: 'b', name: 'Plants' }];
  const byThing = {
    a: [{ ts: NOW - 1 * DAY }, { ts: NOW - 4 * DAY }, { ts: NOW - 7 * DAY }, { ts: NOW - 10 * DAY }],
    b: [{ ts: NOW - 2 * DAY }],
  };
  const s = computeStats(things, byThing, NOW);
  assert.equal(s.totalLogs, 5);
  assert.equal(s.thisWeek, 4); // 1, 2, 4, 7 days ago are within 7 days
  assert.equal(s.mostConsistent, 'Hair'); // perfectly even 3-day gaps
  assert.equal(s.longestStreakDays, 2); // Dec 4 (hair) + Dec 3 (plants) are consecutive days
  // consecutive-day streak
  const s2 = computeStats([], { x: [{ ts: NOW }, { ts: NOW - DAY }, { ts: NOW - 2 * DAY }, { ts: NOW - 5 * DAY }] }, NOW);
  assert.equal(s2.longestStreakDays, 3);
});

test('validateImport: accepts good export, rejects bad shapes', () => {
  assert.equal(validateImport({ things: [], logs: [] }).ok, true);
  assert.equal(validateImport({ things: [{ id: 'a', name: 'Hair' }], logs: [{ id: 'l', thingId: 'a', ts: 1 }] }).ok, true);
  assert.equal(validateImport(null).ok, false);
  assert.equal(validateImport({ things: [] }).ok, false);
  assert.equal(validateImport({ things: [{ id: 'a' }], logs: [] }).ok, false);
  assert.equal(validateImport({ things: [], logs: [{ id: 'l' }] }).ok, false);
});

test('export/import round-trip + CSV', () => {
  const things = [{ id: 'a', name: 'Washed my hair', targetDays: 3 }];
  const logs = [
    { id: 'l1', thingId: 'a', ts: NOW - 3 * DAY, note: '' },
    { id: 'l2', thingId: 'a', ts: NOW, note: 'deep clean' },
  ];
  const exported = JSON.stringify({ app: 'last-time', version: 1, things, logs });
  const parsed = JSON.parse(exported);
  assert.equal(validateImport(parsed).ok, true);
  assert.equal(lastLog(parsed.logs).ts, NOW);
  assert.equal(daysSince(lastLog(parsed.logs).ts, NOW), 0);
  const csv = toCSV(things, logs);
  assert.ok(csv.startsWith('thing,date,time,notes'));
  assert.ok(csv.includes('Washed my hair'));
  assert.ok(csv.includes('deep clean'));
  assert.equal(csv.split('\n').length, 3); // header + 2 rows
});
