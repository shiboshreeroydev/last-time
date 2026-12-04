/**
 * Last Time — pure core logic (no DOM, no storage).
 * Shared by the app (app.js) and the tests (tests/core.test.mjs).
 * All times are epoch milliseconds. All functions are pure.
 */

/** Whole days between `fromMs` and `nowMs` (floor, never negative). */
export function daysSince(fromMs, nowMs = Date.now()) {
  const d = Math.floor((nowMs - fromMs) / 86400000);
  return d < 0 ? 0 : d;
}

/** Hours between two timestamps (floor, never negative). */
export function hoursSince(fromMs, nowMs = Date.now()) {
  const h = Math.floor((nowMs - fromMs) / 3600000);
  return h < 0 ? 0 : h;
}

/** Human relative time: "just now", "2 hours ago", "3 days ago", "in the future". */
export function relativeTime(fromMs, nowMs = Date.now()) {
  const diff = nowMs - fromMs;
  if (diff < 0) return 'in the future';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins === 1 ? '1 minute ago' : `${mins} minutes ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? 'yesterday' : `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  const years = Math.floor(days / 365);
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

/** "Dec 2" / "Dec 2, 2025" — short date, year only when not this year. */
export function shortDate(ms, nowMs = Date.now()) {
  const d = new Date(ms);
  const now = new Date(nowMs);
  const opts = d.getFullYear() === now.getFullYear()
    ? { month: 'short', day: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' };
  return d.toLocaleDateString(undefined, opts);
}

/** "Dec 2, 2026, 3:04 PM" — full date + time for history rows. */
export function fullDateTime(ms) {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

/** The most recent log for a thing, or null. Logs need not be sorted. */
export function lastLog(logs) {
  if (!logs || logs.length === 0) return null;
  let best = logs[0];
  for (const l of logs) if (l.ts > best.ts) best = l;
  return best;
}

/** Median of a numeric array, or null when empty. */
export function median(values) {
  if (!values || values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Learned usual gap (in days) between logs for a thing.
 * Gaps are whole days between consecutive log timestamps (oldest → newest).
 * Needs at least 2 logs; returns null otherwise.
 */
export function learnedGapDays(logs) {
  if (!logs || logs.length < 2) return null;
  const sorted = [...logs].sort((a, b) => a.ts - b.ts);
  const gaps = [];
  for (let i = 1; i < sorted.length; i++) {
    gaps.push(Math.max(0, daysSince(sorted[i - 1].ts, sorted[i].ts)));
  }
  return median(gaps);
}

/**
 * Overdue status for a thing.
 * targetDays: user-set "every X days" (null = no target).
 * Returns { status: 'ok'|'due'|'overdue', overdueByDays, expectedDays }.
 * - ok: within the expected gap.
 * - due: within 1 day past the expected gap (gentle nudge, amber).
 * - overdue: more than 1 day past (soft red).
 * Expected gap = targetDays, else learned median gap, else null (never overdue).
 */
export function overdueStatus(thing, logs, nowMs = Date.now()) {
  const last = lastLog(logs);
  if (!last) return { status: 'ok', overdueByDays: 0, expectedDays: null };
  const expected = thing.targetDays ?? learnedGapDays(logs);
  if (!expected || expected <= 0) return { status: 'ok', overdueByDays: 0, expectedDays: expected ?? null };
  const since = daysSince(last.ts, nowMs);
  const overdueBy = since - expected;
  if (overdueBy <= 0) return { status: 'ok', overdueByDays: 0, expectedDays: expected };
  if (overdueBy <= 1) return { status: 'due', overdueByDays: overdueBy, expectedDays: expected };
  return { status: 'overdue', overdueByDays: overdueBy, expectedDays: expected };
}

/**
 * Fuzzy match: true when every character of `query` appears in `text`
 * in order (subsequence), case-insensitive, ignoring extra spaces.
 * "hair" matches "washed hair"; "whr" also matches "washed hair".
 * Empty query matches everything.
 */
export function fuzzyMatch(query, text) {
  const q = (query || '').toLowerCase().replace(/\s+/g, '');
  if (!q) return true;
  const t = (text || '').toLowerCase();
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  return qi === q.length;
}

/** Score a fuzzy match for ranking: exact substring first, then early matches. */
export function fuzzyScore(query, text) {
  const q = (query || '').toLowerCase().trim();
  const t = (text || '').toLowerCase();
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 90;
  if (t.includes(q)) return 80;
  if (fuzzyMatch(q, t)) return 50 - t.indexOf(q[0]);
  return -1;
}

/** Search things by name; returns things sorted by match quality. */
export function searchThings(query, things) {
  const q = (query || '').trim();
  if (!q) return [...things];
  return things
    .map((th) => ({ th, score: fuzzyScore(q, th.name) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.th);
}

/**
 * Stats across all things.
 * Returns { totalLogs, thisWeek, mostConsistent, longestStreakDays }.
 * mostConsistent: name of the thing with the smallest gap variance
 * (needs >= 3 logs); longestStreakDays: longest run of consecutive
 * days with at least one log of any thing.
 */
export function computeStats(things, logsByThing, nowMs = Date.now()) {
  const allLogs = Object.values(logsByThing).flat();
  const totalLogs = allLogs.length;
  const weekAgo = nowMs - 7 * 86400000;
  const thisWeek = allLogs.filter((l) => l.ts >= weekAgo).length;

  let mostConsistent = null;
  let bestSpread = Infinity;
  for (const th of things) {
    const logs = [...(logsByThing[th.id] || [])].sort((a, b) => a.ts - b.ts);
    if (logs.length < 3) continue;
    const gaps = [];
    for (let i = 1; i < logs.length; i++) gaps.push(daysSince(logs[i - 1].ts, logs[i].ts));
    const med = median(gaps) ?? 0;
    const spread = gaps.reduce((s, g) => s + Math.abs(g - med), 0) / gaps.length;
    if (spread < bestSpread) { bestSpread = spread; mostConsistent = th.name; }
  }

  // Longest streak: consecutive calendar days (local) with >= 1 log.
  const daySet = new Set(allLogs.map((l) => {
    const d = new Date(l.ts);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  }));
  let longestStreakDays = 0;
  for (const key of daySet) {
    const [y, m, d] = key.split('-').map(Number);
    const prev = new Date(y, m, d - 1);
    const prevKey = `${prev.getFullYear()}-${prev.getMonth()}-${prev.getDate()}`;
    if (daySet.has(prevKey)) continue; // not a streak start
    let len = 1;
    let cur = new Date(y, m, d);
    for (;;) {
      cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
      const k = `${cur.getFullYear()}-${cur.getMonth()}-${cur.getDate()}`;
      if (!daySet.has(k)) break;
      len++;
    }
    if (len > longestStreakDays) longestStreakDays = len;
  }

  return { totalLogs, thisWeek, mostConsistent, longestStreakDays };
}

/** Validate imported data shape; returns { ok, error? }. */
export function validateImport(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'File is not a Last Time export (expected an object).' };
  if (!Array.isArray(data.things) || !Array.isArray(data.logs)) return { ok: false, error: 'Export is missing "things" or "logs" arrays.' };
  for (const th of data.things) {
    if (!th || typeof th.id !== 'string' || typeof th.name !== 'string' || !th.name.trim()) {
      return { ok: false, error: 'A thing is missing an id or name.' };
    }
  }
  for (const l of data.logs) {
    if (!l || typeof l.id !== 'string' || typeof l.thingId !== 'string' || typeof l.ts !== 'number') {
      return { ok: false, error: 'A log entry is missing an id, thing, or date.' };
    }
  }
  return { ok: true };
}

/** Build CSV text for things + logs. */
export function toCSV(things, logs) {
  const byId = new Map(things.map((t) => [t.id, t.name]));
  const rows = [['thing', 'date', 'time', 'notes']];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  for (const l of [...logs].sort((a, b) => a.ts - b.ts)) {
    const d = new Date(l.ts);
    rows.push([
      esc(byId.get(l.thingId) ?? l.thingId),
      d.toISOString().slice(0, 10),
      d.toTimeString().slice(0, 5),
      esc(l.note ?? ''),
    ]);
  }
  return rows.map((r) => r.join(',')).join('\n');
}

/** Small id helper: timestamp + random suffix. */
export function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
