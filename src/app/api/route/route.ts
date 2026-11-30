import { NextRequest, NextResponse } from "next/server";

import { Coords, fetchRoute, GeminiError, isGeminiConfigured } from "@/lib/gemini";
import { takeSlot } from "@/lib/rateLimit";
import { schoolExists } from "@/lib/supabase";

export const maxDuration = 30;

const MAX_BODY = 6_000;
// Long enough for a full Google Maps link.
const MAX_ORIGIN = 1_000;
const MAX_NAME = 200;

type RouteRequest = {
  origin: string;
  school: string;
  district: string;
  originCoords: Coords | null;
  destinationCoords: Coords | null;
};

function fail(status: number, error: string, headers?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers });
}

function parseText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text && text.length <= max ? text : null;
}

/** Missing coordinates are fine. They only add a railway station hint. */
function parseCoords(value: unknown): Coords | null {
  if (typeof value !== "object" || value === null) return null;
  const { lat, lon } = value as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

function parseBody(text: string): RouteRequest | null {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof body !== "object" || body === null) return null;

  const raw = body as Record<string, unknown>;
  const origin = parseText(raw.origin, MAX_ORIGIN);
  // Not trimmed, because these must match the database exactly.
  const { school, district } = raw;
  if (!origin || !parseText(school, MAX_NAME) || !parseText(district, MAX_NAME)) return null;

  return {
    origin,
    school: school as string,
    district: district as string,
    originCoords: parseCoords(raw.originCoords),
    destinationCoords: parseCoords(raw.destinationCoords),
  };
}

function visitorId(req: NextRequest): string {
  // Vercel sets these headers itself, so visitors can't choose their own value there.
  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  // Requiring JSON means browsers block other websites from calling this route.
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return fail(415, "Send the request as JSON.");
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) {
    return fail(413, "The request is too large.");
  }

  const text = await req.text();
  if (text.length > MAX_BODY) return fail(413, "The request is too large.");

  const query = parseBody(text);
  if (!query) return fail(400, "Enter a starting point and choose a school.");

  if (!isGeminiConfigured()) {
    console.error("GEMINI_API_KEY is not set");
    return fail(503, "Route planning isn't available right now.");
  }

  const waitSeconds = takeSlot(visitorId(req));
  if (waitSeconds > 0) {
    return fail(429, "Too many route requests. Please wait a moment.", {
      "Retry-After": String(waitSeconds),
    });
  }

  try {
    // Only plan routes to listed schools, so this can't be used as a general Gemini proxy.
    if (!(await schoolExists(query.school, query.district))) {
      return fail(404, "That school isn't listed.");
    }

    const route = await fetchRoute({
      origin: query.origin,
      destination: `${query.school}, ${query.district}, Kerala`,
      originCoords: query.originCoords,
      destinationCoords: query.destinationCoords,
    });
    return NextResponse.json(route, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // Log only the message. The request holds the visitor's starting point.
    console.error("Route request failed:", error instanceof Error ? error.message : "unknown");
    if (error instanceof GeminiError && error.status === 429) {
      return fail(429, "Too many route requests. Please wait a moment.", { "Retry-After": "30" });
    }
    return fail(502, "Couldn't plan this route. Please try again.");
  }
}
