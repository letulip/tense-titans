// Verb selection & scheduling queues: what to ask next, what's due, what's "trouble".
// store and verbs are passed in (not module globals), so this is unit-testable.
import { minLvl, formDue, SCHEDULE_GATE, FORM_MAX, STAGE_MIN } from './srs.js';

// "Trouble spots": verbs you keep missing — but only while a missed form still sits below the
// stable gate. Once correct answers lift it back, the verb counts as fixed (score 0).
export function troubleScore(v, store) {
  const p = store.progress[v.id];
  if (!p) return 0;
  const wrongs = p.past.wrong + p.pp.wrong;
  if (wrongs === 0) return 0;
  if (minLvl(p) >= SCHEDULE_GATE) return 0;
  const total = wrongs + p.past.correct + p.pp.correct;
  const acc = total ? (p.past.correct + p.pp.correct) / total : 1;
  return wrongs * 2 + (1 - acc) * 10 + (SCHEDULE_GATE - minLvl(p)) * 2;
}

export function troubleList(verbs, store, n = 10) {
  return verbs.filter(v => troubleScore(v, store) > 0)
    .sort((a, b) => troubleScore(b, store) - troubleScore(a, store))
    .slice(0, n);
}

export function troubleCount(verbs, store) {
  return verbs.filter(v => troubleScore(v, store) > 0).length;
}

// A form is worth reviewing once it's been learned at least once (correct >= 1) and its scheduled
// review date has arrived. Broad on purpose — EVERY level, not just high ones — so a large
// vocabulary keeps review varied instead of cycling the same handful of advanced verbs.
function reviewEligible(verbs, store, now) {
  const out = [];
  for (const v of verbs) {
    const p = store.progress[v.id];
    if (!p) continue;
    for (const which of ['past', 'pp']) {
      const f = p[which];
      if (f.correct >= 1 && now >= (f.due || 0)) out.push({ v, which, lastSeen: p.lastSeen || 0 });
    }
  }
  return out;
}

// How many forms are due for review right now (drives the banner + "due now" count).
export function reviewCount(verbs, store, now = Date.now()) {
  return reviewEligible(verbs, store, now).length;
}

// The daily review queue: the LEAST-recently-practised due forms first (so you never grind the same
// words day after day), capped so a session stays short and fresh. Deterministic; caller may shuffle.
export function buildReviewQueue(verbs, store, now = Date.now(), cap = 12) {
  return reviewEligible(verbs, store, now)
    .sort((a, b) => a.lastSeen - b.lastSeen)
    .slice(0, cap)
    .map(({ v, which }) => ({ v, which }));
}

// Weighted random pick of the next verb: weak / overdue verbs surface most; brand-new verbs are
// gated by newBudgetRef.left (decremented when a new verb is chosen). Excludes the previous verb.
export function pickVerb(verbs, store, excludeId, newBudgetRef) {
  const pool = [];
  for (const v of verbs) {
    if (v.id === excludeId) continue;
    const p = store.progress[v.id];
    let weight;
    if (!p) {
      weight = newBudgetRef.left > 0 ? 12 : 0.2;   // gate how many new verbs appear (urgent forgotten verbs still outrank)
    } else {
      const m = minLvl(p);
      weight = (FORM_MAX + 1 - m);                // weaker verbs -> higher priority
      if (formDue(p.past) || formDue(p.pp)) weight *= 2.2;   // due for review -> surface it
      else weight *= 0.3;                                    // not due -> show rarely
      if (m >= STAGE_MIN.mastered) weight *= 0.6;            // mastered shows less (unless due)
    }
    if (weight > 0) pool.push({ v, weight });
  }
  if (!pool.length) return verbs[Math.floor(Math.random() * verbs.length)];
  const total = pool.reduce((a, b) => a + b.weight, 0);
  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) {
      if (!store.progress[item.v.id]) newBudgetRef.left--;
      return item.v;
    }
  }
  return pool[pool.length - 1].v;
}

// Which form to test: the one that needs it most (due / lower level). Ties break randomly.
export function chooseForm(v, store) {
  const p = store.progress[v.id];
  if (!p) return Math.random() < 0.5 ? 'past' : 'pp';
  const need = (f) => (formDue(f) ? 100 : 0) + (FORM_MAX - f.lvl);
  const np = need(p.past), npp = need(p.pp);
  if (np === npp) return Math.random() < 0.5 ? 'past' : 'pp';
  return np > npp ? 'past' : 'pp';
}
