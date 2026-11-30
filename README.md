# ShiftEd

> **Discover government higher secondary schools in Kerala, with your post for transfer application.**

ShiftEd is a web app that helps teachers find Kerala government higher secondary schools based on location, preferences and their designation which could be used to create the list of schools for transfer application.

---

## How It Works
1. **Search:** Enter your location, select districts.
2. **Geocoding & Proximity:** The app geocodes your location to latitude/longitude, then finds nearby railway stations and schools for accurate results.
3. **Smart Processing:** The app fetches and filters government higher secondary schools using an optimized backend and caching for speed.
4. **Route Calculation:** For each school, routes and relevant info are fetched and displayed with minimal delay.
5. **Explore Results:** Review, sort and interact with school cards—each showing details and route.

---

## Tech Stack
- **Framework:** Next.js (App Router, Server Components)
- **Language:** TypeScript
- **backend:** Supabase
- **Routing Intelligence:** Gemini API

---

## Getting Started
```bash
pnpm install
pnpm run dev
```

## Environment variables

Set these in `.env.local` for local development and in Vercel for the live site.

| Name | Visible in the browser? | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key. Protect the data with row-level security. |
| `GEMINI_API_KEY` | **No** | Gemini key. Never add `NEXT_PUBLIC_` to its name. |
| `GEMINI_MODEL` | No | Optional. Defaults to `gemini-3.5-flash-lite`. |
| `GEMINI_REQUESTS_PER_MINUTE` | No | Optional limit for each server instance. Defaults to 15. |

## Protecting the Gemini key

The browser calls `POST /api/route`, and only the server talks to Gemini. The route accepts only
schools listed in the database and allows 10 requests a minute per visitor.

Those limits are counted separately on each server instance, so they aren't a hard cap. Also:

1. Restrict the key to the Gemini API, and set a quota or spending limit in Google.
2. Add a rate limit for `/api/route` in the Vercel Firewall.
