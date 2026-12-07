// The in-game clock. Time advances one in-game minute per real second, so a day
// is 24 real minutes and the newspaper lands each in-game morning at 5am.
// Everything downstream (economy, news, future admin behaviour) is driven off
// the single minute counter in game state, so the whole world shares one clock.

export const EPOCH = Date.UTC(1999, 5, 1, 0, 0, 0); // in-world Tue 1 Jun 1999, 00:00
export const DAY = 1440;       // minutes per day
export const PAPER_MIN = 300;  // 05:00 — when the paper is published
export const START_MIN = 6 * 60; // new games begin at 06:00 on day 0

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dateOf(min) { return new Date(EPOCH + min * 60000); }

export function fmt(min) {
  const d = dateOf(min);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return {
    time: `${hh}:${mm}`,
    date: `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`,
    long: `${DOW[d.getUTCDay()]}, ${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`,
    day: Math.floor(min / DAY),
  };
}

// Which paper edition covers a given moment (index 0 = first 5am after epoch).
export function paperIndex(min) { return Math.floor((min - PAPER_MIN) / DAY); }

// Wall-clock time is not simulation time while the page is hidden or suspended.
// A late foreground callback is capped to prevent a trace/economy catch-up spike.
export function foregroundDelta(elapsedSeconds, visible, maxSeconds=1) {
  if (!visible || !Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return 0;
  return Math.min(elapsedSeconds, maxSeconds);
}
