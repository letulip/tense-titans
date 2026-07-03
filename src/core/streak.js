// Day-streak with a dynamic "freeze": a short accidental gap doesn't reset the streak.
// The allowance grows with the streak — the longer your streak, the more forgiving it is.
// Pure and DOM-free; the store I/O and the "saved!" message live in app.js.

// Missed days you're allowed to skip without breaking the streak: 1 under 60 days, 2 under 120, …
export function freezeAllowance(streak) { return 1 + Math.floor((streak || 0) / 60); }

// Compute the streak on an ACTIVE day, given the previous streak and the two dates ('YYYY-MM-DD').
// Returns { streak, froze, daysSaved, sameDay }.
export function advanceStreak(prevStreak, lastDate, today, DAY = 86400000) {
  const prev = prevStreak || 0;
  if (!lastDate) return { streak: 1, froze: false, daysSaved: 0, sameDay: false };   // first ever day
  if (lastDate === today) return { streak: prev, froze: false, daysSaved: 0, sameDay: true };
  const dayDiff = Math.round((Date.parse(today) - Date.parse(lastDate)) / DAY);
  if (dayDiff <= 1) return { streak: prev + 1, froze: false, daysSaved: 0, sameDay: false };  // yesterday → normal
  const gap = dayDiff - 1;                                    // days actually missed
  if (gap <= freezeAllowance(prev)) return { streak: prev + 1, froze: true, daysSaved: gap, sameDay: false };
  return { streak: 1, froze: false, daysSaved: 0, sameDay: false };   // gap too long → reset
}
