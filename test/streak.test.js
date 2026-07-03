import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freezeAllowance, advanceStreak, rescueCost, rescueOffer } from '../src/core/streak.js';

test('freezeAllowance grows every 60 days', () => {
  assert.equal(freezeAllowance(0), 1);
  assert.equal(freezeAllowance(59), 1);
  assert.equal(freezeAllowance(60), 2);
  assert.equal(freezeAllowance(119), 2);
  assert.equal(freezeAllowance(120), 3);
});

test('first ever active day starts the streak at 1', () => {
  assert.deepEqual(advanceStreak(0, null, '2026-07-10'), { streak: 1, froze: false, daysSaved: 0, sameDay: false });
});

test('playing again the same day changes nothing', () => {
  const r = advanceStreak(12, '2026-07-10', '2026-07-10');
  assert.equal(r.streak, 12);
  assert.equal(r.sameDay, true);
});

test('playing the next day extends the streak normally', () => {
  const r = advanceStreak(12, '2026-07-10', '2026-07-11');
  assert.deepEqual(r, { streak: 13, froze: false, daysSaved: 0, sameDay: false });
});

test('a one-day gap under 60 is frozen, not reset', () => {
  // last studied 2 days ago -> missed 1 day; streak 30 allows 1
  const r = advanceStreak(30, '2026-07-08', '2026-07-10');
  assert.equal(r.streak, 31);
  assert.equal(r.froze, true);
  assert.equal(r.daysSaved, 1);
});

test('longer streaks tolerate a bigger gap', () => {
  // streak 70 -> allowance 2; missed 2 days (last studied 3 days ago)
  const r = advanceStreak(70, '2026-07-07', '2026-07-10');
  assert.equal(r.streak, 71);
  assert.equal(r.froze, true);
  assert.equal(r.daysSaved, 2);
});

test('a gap beyond the allowance resets the streak', () => {
  // streak 30 allows 1; missed 2 days -> reset
  const r = advanceStreak(30, '2026-07-07', '2026-07-10');
  assert.deepEqual(r, { streak: 1, froze: false, daysSaved: 0, sameDay: false });
});

test('a long absence always resets', () => {
  const r = advanceStreak(200, '2026-06-01', '2026-07-10');   // ~39 days missed, allowance 4
  assert.equal(r.streak, 1);
  assert.equal(r.froze, false);
});

test('rescueCost grows with both the streak and the days away', () => {
  assert.equal(rescueCost(30, 3), 3 * (50 + 30 * 4));   // 510
  assert.ok(rescueCost(100, 3) > rescueCost(30, 3));    // bigger streak costs more
  assert.ok(rescueCost(30, 5) > rescueCost(30, 3));     // more days cost more
});

test('rescueOffer: null when safe, auto-frozen, tiny, or long gone', () => {
  assert.equal(rescueOffer(30, null, '2026-07-10'), null);            // never studied
  assert.equal(rescueOffer(30, '2026-07-10', '2026-07-10'), null);    // same day
  assert.equal(rescueOffer(30, '2026-07-09', '2026-07-10'), null);    // yesterday
  assert.equal(rescueOffer(30, '2026-07-08', '2026-07-10'), null);    // 1 missed -> auto-freeze
  assert.equal(rescueOffer(3, '2026-07-05', '2026-07-10'), null);     // streak too small
  assert.equal(rescueOffer(30, '2026-06-01', '2026-07-10'), null);    // gap > maxGap
});

test('rescueOffer: returns cost when a meaningful streak is at risk beyond the freeze', () => {
  // streak 30 (allowance 1), last studied 4 days ago -> 3 missed days
  const o = rescueOffer(30, '2026-07-06', '2026-07-10');
  assert.equal(o.daysAway, 3);
  assert.equal(o.streak, 30);
  assert.equal(o.cost, rescueCost(30, 3));
});
