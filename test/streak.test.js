import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freezeCap, advanceStreak, rescueCost, rescueOffer } from '../src/core/streak.js';

test('freezeCap grows every 60 days', () => {
  assert.equal(freezeCap(0), 1);
  assert.equal(freezeCap(59), 1);
  assert.equal(freezeCap(60), 2);
  assert.equal(freezeCap(119), 2);
  assert.equal(freezeCap(120), 3);
});

test('first ever active day starts the streak at 1', () => {
  const r = advanceStreak(0, null, '2026-07-10', 0);
  assert.equal(r.streak, 1);
  assert.equal(r.froze, false);
});

test('same day changes nothing and keeps the freeze balance', () => {
  const r = advanceStreak(12, '2026-07-10', '2026-07-10', 1);
  assert.equal(r.streak, 12);
  assert.equal(r.freezes, 1);
  assert.equal(r.sameDay, true);
});

test('the next day extends the streak normally', () => {
  const r = advanceStreak(12, '2026-07-10', '2026-07-11', 1);
  assert.equal(r.streak, 13);
  assert.equal(r.froze, false);
});

test('you earn a freeze each time the streak crosses a 7-day boundary (capped)', () => {
  const at7 = advanceStreak(6, '2026-07-09', '2026-07-10', 0);   // 6 -> 7
  assert.equal(at7.streak, 7);
  assert.equal(at7.freezes, 1);                                   // earned one
  const at14 = advanceStreak(13, '2026-07-09', '2026-07-10', 1);  // 13 -> 14, already hold 1
  assert.equal(at14.freezes, 1);                                  // capped at 1 under 60 days
});

test('a gap is frozen only if you have a banked freeze — and it spends one', () => {
  const covered = advanceStreak(30, '2026-07-08', '2026-07-10', 1);  // 1 missed, have 1 freeze
  assert.equal(covered.streak, 31);
  assert.equal(covered.froze, true);
  assert.equal(covered.daysSaved, 1);
  assert.equal(covered.freezes, 0);                                  // spent it

  const empty = advanceStreak(30, '2026-07-08', '2026-07-10', 0);    // same gap, no freeze
  assert.equal(empty.streak, 1);                                     // resets
  assert.equal(empty.froze, false);
  assert.equal(empty.freezes, 0);
});

test('longer streaks can bank and spend more freezes at once', () => {
  const r = advanceStreak(70, '2026-07-07', '2026-07-10', 2);        // 2 missed, have 2 (cap for 70 is 2)
  assert.equal(r.streak, 71);
  assert.equal(r.froze, true);
  assert.equal(r.daysSaved, 2);
  assert.equal(r.freezes, 0);
});

test('a reset wipes the freeze balance', () => {
  const r = advanceStreak(40, '2026-06-20', '2026-07-10', 1);        // ~19 missed, only 1 freeze
  assert.equal(r.streak, 1);
  assert.equal(r.freezes, 0);
});

test('rescueCost grows with both the streak and the days away', () => {
  assert.equal(rescueCost(30, 3), 3 * (50 + 30 * 4));   // 510
  assert.ok(rescueCost(100, 3) > rescueCost(30, 3));
  assert.ok(rescueCost(30, 5) > rescueCost(30, 3));
});

test('rescueOffer: null when freezes cover it, tiny, safe, or long gone', () => {
  assert.equal(rescueOffer(30, '2026-07-08', '2026-07-10', 1), null);   // 1 missed, 1 freeze covers
  assert.equal(rescueOffer(30, '2026-07-09', '2026-07-10', 0), null);   // yesterday
  assert.equal(rescueOffer(3, '2026-07-06', '2026-07-10', 0), null);    // streak too small
  assert.equal(rescueOffer(30, '2026-06-01', '2026-07-10', 0), null);   // gap > maxGap
});

test('rescueOffer: offers a cost when freezes cannot cover a meaningful gap', () => {
  const o = rescueOffer(30, '2026-07-06', '2026-07-10', 0);   // 3 missed, 0 freezes
  assert.equal(o.daysAway, 3);
  assert.equal(o.streak, 30);
  assert.equal(o.cost, rescueCost(30, 3));
});
