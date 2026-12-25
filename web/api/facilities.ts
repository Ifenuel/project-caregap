import { readFile } from "node:fs/promises";
import path from "node:path";

type CompactFacility = [
  string, // facility_id
  string, // facility_name
  string, // state_code
  string, // state
  string, // lga
  string, // facility_type
  string, // facility_level
  string, // ownership_group
  string, // latitude
  string, // longitude
  string, // coordinate_flag
];

const PAGE_SIZE = 25;

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
};

let cache: Promise<{
  rows: CompactFacility[];
  totalAll: number;
  geolocated: number;
  unlocated: number;
}> | null = null;

async function readFacilityJson(origin: string): Promise<string> {
  try {
    return await readFile(path.join(process.cwd(), "public", "data", "facility_search.json"), "utf8");
  } catch {
    const res = await fetch(new URL("/data/facility_search.json", origin));
    if (!res.ok) throw new Error("Facility data file unavailable");
    return await res.text();
  }
}

function loadFacilities(origin: string) {
  if (!cache) {
    cache = readFacilityJson(origin)
      .then((text) => {
        const rows = JSON.parse(text) as CompactFacility[];
        let geolocated = 0;
        for (const r of rows) {
          if (r[10] === "valid") geolocated += 1;
        }
        return {
          rows,
          totalAll: rows.length,
          geolocated,
          unlocated: rows.length - geolocated,
        };
      })
      .catch((err) => {
        cache = null;
        throw err;
      });
  }
  return cache;
}

function clean(value: string | null, max: number): string {
  return (value ?? "").trim().slice(0, max);
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const q = clean(url.searchParams.get("q"), 100).toLowerCase();
    const state = clean(url.searchParams.get("state"), 10) || "ALL";
    const lga = clean(url.searchParams.get("lga"), 120) || "ALL";
    const ownership = clean(url.searchParams.get("ownership"), 40) || "All";
    const level = clean(url.searchParams.get("level"), 40) || "All";
    const coord = clean(url.searchParams.get("coord"), 40) || "All";
    const requestedPage = Number.parseInt(clean(url.searchParams.get("page"), 6), 10);
    const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

    const data = await loadFacilities(url.origin);
    const filtered: CompactFacility[] = [];

    for (const f of data.rows) {
      if (state !== "ALL" && f[2] !== state) continue;
      if (lga !== "ALL" && f[4] !== lga) continue;
      if (ownership !== "All" && f[7] !== ownership) continue;
      if (level !== "All") {
        if (level === "Missing" && f[6] !== "") continue;
        if (level !== "Missing" && f[6] !== level) continue;
      }
      if (coord !== "All" && f[10] !== coord) continue;
      if (q) {
        const hay = `${f[1]} ${f[3]} ${f[4]} ${f[5]} ${f[0]}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      filtered.push(f);
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    const rows = filtered.slice(start, start + PAGE_SIZE).map((f) => ({
      facility_id: f[0],
      facility_name: f[1],
      state_code: f[2],
      state: f[3],
      lga: f[4],
      facility_type: f[5] || null,
      facility_level: f[6] || null,
      ownership_group: f[7] || "Unknown",
      latitude: f[8] === "" ? null : Number(f[8]),
      longitude: f[9] === "" ? null : Number(f[9]),
      coordinate_flag: f[10] || "valid",
    }));

    return new Response(
      JSON.stringify({
        total,
        page: safePage,
        totalPages,
        pageSize: PAGE_SIZE,
        totalAll: data.totalAll,
        geolocated: data.geolocated,
        unlocated: data.unlocated,
        rows,
      }),
      {
        status: 200,
        headers: { ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8" },
      }
    );
  } catch {
    return new Response(JSON.stringify({ error: "Facility directory is temporarily unavailable." }), {
      status: 500,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
}
