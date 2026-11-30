"use client";

import { SchoolSearchForm } from "@/components/SchoolSearchForm";
import { SchoolCard } from "@/components/SchoolCard";
import { getFilteredSchools, School } from "@/lib/supabase";
import type { GeminiRoute } from "@/lib/gemini";
import { getRouteForSchool } from "@/lib/routeClient";
import { SortingDropdown, SortOption } from "@/components/SortingDropdown";
import { KERALA_DISTRICTS } from "@/constants/districts";
import { useState } from "react";

export default function Home() {
  const districts = KERALA_DISTRICTS;
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<(School & { route?: GeminiRoute | null, routeLoading?: boolean })[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>('score');
  const [error, setError] = useState<string | null>(null);

  // Cache for Gemini routes
  const geminiRouteCache: Record<string, GeminiRoute> = {};
  // Load cache from localStorage if available
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const cached = window.localStorage.getItem('geminiRouteCache');
      if (cached) Object.assign(geminiRouteCache, JSON.parse(cached));
    } catch { }
  }

  // Helper to save cache to localStorage
  function saveCache() {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('geminiRouteCache', JSON.stringify(geminiRouteCache));
    }
  }

  // Concurrency-limited pool
  async function promisePool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
    const results: T[] = [];
    let i = 0;
    async function worker() {
      while (i < tasks.length) {
        const cur = i++;
        results[cur] = await tasks[cur]();
      }
    }
    await Promise.all(Array(Math.min(limit, tasks.length)).fill(0).map(worker));
    return results;
  }

  async function handleSearch(selectedDistricts: string[], post: string, userLocation: string) {
    setLoading(true);
    setError(null);
    try {
      const schools = await getFilteredSchools(selectedDistricts, post);
      // Set loading state for each card
      setResults(schools.map(s => ({ ...s, routeLoading: true })));

      // Prepare tasks for Gemini API (with cache)
      const tasks = schools.map((school) => {
        const key = `${userLocation}|${school.school}, ${school.district}, Kerala`;
        return async () => {
          // Older versions also saved failures as null. Skip those so they are retried.
          if (geminiRouteCache[key]) {
            return geminiRouteCache[key];
          }
          const route = await getRouteForSchool(userLocation, school.school, school.district);
          if (route) {
            geminiRouteCache[key] = route;
            saveCache();
          }
          return route;
        };
      });
      // Limit concurrency to 5
      const routes = await promisePool(tasks, 5);
      // Attach routes
      let schoolsWithRoutes = schools.map((school, idx) => ({
        ...school,
        route: routes[idx],
        routeLoading: false
      }));
      // Sort dynamically
      schoolsWithRoutes = sortSchools(schoolsWithRoutes, sortBy);
      setResults(schoolsWithRoutes);
    } catch (err: Error | unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch schools/routes");
    }
    setLoading(false);
  }
  // Sorting logic
  function sortSchools(
    schools: (School & { route?: GeminiRoute | null, routeLoading?: boolean })[],
    sortBy: SortOption
  ) {
    return [...schools].sort((a, b) => {
      if (!a.route || !b.route) return 0;
      const parseTime = (t: string) => parseInt(t.split(" ")[0]) || 9999;
      switch (sortBy) {
        case "score":
          return a.route.score - b.route.score;
        case "time":
          return parseTime(a.route.total_time) - parseTime(b.route.total_time);
        case "switches":
          return a.route.switches - b.route.switches;
        case "walk":
          return a.route.walk_km - b.route.walk_km;
        default:
          return 0;
      }
    }).map(s => ({
      ...s,
      route: s.route ?? null,
      routeLoading: typeof s.routeLoading === 'boolean' ? s.routeLoading : false,
    }));
  }
  // Handle sort change
  function handleSortChange(opt: SortOption) {
    setSortBy(opt);
    setResults(results => sortSchools(results, opt));
  }

  // Reset filters
  function handleReset() {
    setResults([]);
  }

  return (
    <main className="flex flex-col items-center min-h-screen w-full p-4 sm:p-6 section-fade-in" style={{ background: 'var(--gradient-bg)' }}>
      <header className="flex flex-col items-center mb-4 animate-fade-in">
        <h1 className="header-title text-center" style={{ fontSize: '3.2rem', letterSpacing: '-2.5px', color: 'var(--header-text)' }}>ShiftEd</h1>
        <div className="header-tagline text-center max-w-xl" style={{ color: '#388e6d', fontWeight: 400, fontSize: '1.3rem' }}>
        Find the right school for your next transfer — sorted by distance, convenience, and your staff position        </div>
      </header>
      <section className="card-ui pastel-card w-full max-w-2xl flex flex-col items-center animate-scale-in">
        <div className="flex flex-col sm:flex-row items-center gap-4 w-full mb-4 justify-center">
          <SortingDropdown value={sortBy} onChange={handleSortChange} />
          <button
            className="btn-modern"
            onClick={handleReset}
            disabled={loading}
          >
            Reset Filters
          </button>
        </div>
        <SchoolSearchForm
          allDistricts={districts}
          onSearch={handleSearch}
          loading={loading}
        />
        {error && <div className="text-red-500 mt-4 animate-fade-in">{error}</div>}
      </section>
      <section className="w-full max-w-6xl mt-14">
        <div className="grid gap-8 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 items-stretch">
          {results.map((school, idx) => {
            const colorClasses = [
              "card-lavender",
              "card-mint",
              "card-peach",
              "card-yellow"
            ];
            const colorClass = colorClasses[idx % colorClasses.length];
            return (
              <SchoolCard
                key={school.school + idx}
                school={school}
                route={school.route}
                routeLoading={school.routeLoading}
                onSeeRoute={() => { }}
                colorClass={colorClass}
              />
            );
          })}
        </div>
      </section>
      <footer className="w-full flex flex-col items-center mt-16 mb-4">
        <div className="text-xs text-gray-500 mb-1">© 2024 ShiftEd. All rights reserved.</div>
        <div className="text-xs text-gray-400 italic mb-1">* Currently for HSE staff only</div>
        <div className="mt-1 flex gap-3 text-xs text-gray-400">
          <a href="https://github.com/aakash414/shifted" target="_blank" rel="noopener noreferrer" className="hover:underline">Project on GitHub</a>
          {/* <span>™ ShiftEd is a trademark of [Your Name/Org]</span> */}
        </div>
      </footer>
    </main>
  );
}

