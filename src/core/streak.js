// Day-streak with an EARNED freeze budget: you bank freezes over time and spend them to skip a day.
// You earn ~1 freeze per week (every 7 streak-days) up to a cap that grows with the streak, so a
// short accidental gap is free only if you've saved one up — otherwise it's a paid rescue or a reset.
// Pure and DOM-free; the store I/O and messages live in app.js.

// Max freezes you can bank: 1 under 60 days, 2 under 120, ... (grows with the streak).
export function freezeCap(streak) { return 1 + Math.floor((streak || 0) / 60); }

// Grant a freeze for each 7-day boundary the streak just crossed, capped by the streak's cap.
function grantWeekly(prevStreak, newStreak, freezes) {
  const crossed = Math.floor(newStreak / 7) - Math.floor((prevStreak || 0) / 7);
  return Math.min(freezeCap(newStreak), (freezes || 0) + Math.max(0, crossed));
}

// Compute the streak on an ACTIVE day. Takes the current freeze balance; returns the new balance too.
// Returns { streak, froze, daysSaved, freezes, sameDay }.
export function advanceStreak(prevStreak, lastDate, today, freezes = 0, DAY = 86400000) {
  const prev = prevStreak || 0, fz = freezes || 0;
  if (!lastDate) return { streak: 1, froze: false, daysSaved: 0, freezes: Math.min(freezeCap(1), fz), sameDay: false };
  if (lastDate === today) return { streak: prev, froze: false, daysSaved: 0, freezes: fz, sameDay: true };
  const dayDiff = Math.round((Date.parse(today) - Date.parse(lastDate)) / DAY);
  if (dayDiff <= 1) {                                    // studied yesterday → normal continuation
    const streak = prev + 1;
    return { streak, froze: false, daysSaved: 0, freezes: grantWeekly(prev, streak, fz), sameDay: false };
  }
  const gap = dayDiff - 1;                                // missed days
  if (gap <= fz) {                                       // banked freezes cover the whole gap
    const streak = prev + 1;
    return { streak, froze: true, daysSaved: gap, freezes: grantWeekly(prev, streak, fz - gap), sameDay: false };
  }
  return { streak: 1, froze: false, daysSaved: 0, freezes: 0, sameDay: false };   // not enough → reset, freezes lost
}

// XP cost to rescue a streak when freezes can't cover the gap — grows with the streak and the days away.
export function rescueCost(streak, daysAway) {
  return Math.round(Math.max(1, daysAway) * (50 + (streak || 0) * 4));
}

// On app open (BEFORE playing), decide whether to offer a paid rescue. Returns null when not needed
// (studied recently, banked freezes cover the gap, streak too small, or gone too long), else
// { streak, daysAway, cost }.
export function rescueOffer(streak, lastDate, today, freezes = 0, DAY = 86400000, opts = {}) {
  const minStreak = opts.minStreak ?? 5, maxGap = opts.maxGap ?? 14;
  if (!lastDate || lastDate === today) return null;
  const dayDiff = Math.round((Date.parse(today) - Date.parse(lastDate)) / DAY);
  if (dayDiff <= 1) return null;                         // studied today or yesterday — safe
  const gap = dayDiff - 1;
  if (gap <= (freezes || 0)) return null;                // banked freezes already cover it (free)
  if ((streak || 0) < minStreak || gap > maxGap) return null;
  return { streak, daysAway: gap, cost: rescueCost(streak, gap) };
}
