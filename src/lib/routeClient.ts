import type { GeminiRoute } from "./gemini";
import { geocodePlace } from "./geocode";

const MAX_ATTEMPTS = 8;
const MAX_WAIT_SECONDS = 60;

const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/**
 * Asks our server for a route. The server holds the Gemini key.
 * Waits and retries when rate limited, and returns null if no route could be planned.
 */
export async function getRouteForSchool(
  origin: string,
  school: string,
  district: string
): Promise<GeminiRoute | null> {
  const [originCoords, destinationCoords] = await Promise.all([
    geocodePlace(origin).catch(() => null),
    geocodePlace(`${school}, ${district}, Kerala`).catch(() => null),
  ]);
  const body = JSON.stringify({ origin, school, district, originCoords, destinationCoords });

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch("/api/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }).catch(() => null);

    if (res?.ok) return res.json();
    if (res?.status !== 429 || attempt === MAX_ATTEMPTS) return null;

    const retryAfter = Number(res.headers.get("Retry-After")) || 10;
    // The random delay stops waiting requests from all retrying at once.
    await wait(Math.min(retryAfter, MAX_WAIT_SECONDS) + Math.random() * 2);
  }
  return null;
}
