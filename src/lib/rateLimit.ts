import "server-only";

// Counts live in this server instance's memory. Vercel can run several instances and restart them,
// so this limits ordinary overuse but isn't a hard cap. The README lists the limits to set in
// Google and Vercel as well.

const WINDOW_MS = 60_000;
const PER_VISITOR = 10;
const DEFAULT_TOTAL = 15;

let windowStart = 0;
let total = 0;
let visitors = new Map<string, number>();

function totalLimit(): number {
  const configured = Number(process.env.GEMINI_REQUESTS_PER_MINUTE);
  return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_TOTAL;
}

/** Returns 0 if the request is allowed, or the number of seconds to wait. */
export function takeSlot(visitor: string, now = Date.now()): number {
  if (now - windowStart >= WINDOW_MS) {
    windowStart = now;
    total = 0;
    visitors = new Map();
  }

  const used = visitors.get(visitor) ?? 0;
  if (total >= totalLimit() || used >= PER_VISITOR) {
    return Math.max(1, Math.ceil((windowStart + WINDOW_MS - now) / 1000));
  }

  total += 1;
  visitors.set(visitor, used + 1);
  return 0;
}
