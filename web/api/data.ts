import { readFile } from "node:fs/promises";
import path from "node:path";

const RATE_LIMIT = 60;
const WINDOW_MS = 60_000;
const MAX_TRACKED_IPS = 5_000;

const ipHits = new Map<string, number[]>();

const ALLOWED_FILES: Record<string, string> = {
  "dim_state.csv": "text/csv; charset=utf-8",
  "dim_lga.csv": "text/csv; charset=utf-8",
  "dim_population.csv": "text/csv; charset=utf-8",
  "dim_facility.csv": "text/csv; charset=utf-8",
  "dim_facility_part1.csv": "text/csv; charset=utf-8",
  "dim_facility_part2.csv": "text/csv; charset=utf-8",
  "dim_facility_part3.csv": "text/csv; charset=utf-8",
  "dim_facility_part4.csv": "text/csv; charset=utf-8",
  "fact_state_health.csv": "text/csv; charset=utf-8",
  "fact_state_disease_immunization.csv": "text/csv; charset=utf-8",
  "fact_state_workforce_readiness.csv": "text/csv; charset=utf-8",
  "fact_state_oop_spending.csv": "text/csv; charset=utf-8",
  "data_dictionary.csv": "text/csv; charset=utf-8",
  "agg_state_facilities.csv": "text/csv; charset=utf-8",
  "agg_lga_facilities.csv": "text/csv; charset=utf-8",
  "manifest.csv": "text/csv; charset=utf-8",
  "validation_summary.json": "application/json; charset=utf-8",
  "nigeria_states.geojson": "application/geo+json; charset=utf-8",
};

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 64);
  return "unknown";
}

function checkRateLimit(ip: string, now: number): {
  allowed: boolean;
  remaining: number;
  resetSec: number;
  retryAfterSec: number;
} {
  if (ipHits.size > MAX_TRACKED_IPS) {
    for (const [k, stamps] of ipHits) {
      const recent = stamps.filter((t) => now - t < WINDOW_MS);
      if (recent.length === 0) ipHits.delete(k);
      else ipHits.set(k, recent);
    }
  }
  const stamps = (ipHits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (stamps.length >= RATE_LIMIT) {
    const oldest = stamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    ipHits.set(ip, stamps);
    return {
      allowed: false,
      remaining: 0,
      resetSec: Math.ceil((oldest + WINDOW_MS) / 1000),
      retryAfterSec,
    };
  }
  stamps.push(now);
  ipHits.set(ip, stamps);
  const oldest = stamps[0] ?? now;
  return {
    allowed: true,
    remaining: Math.max(0, RATE_LIMIT - stamps.length),
    resetSec: Math.ceil((oldest + WINDOW_MS) / 1000),
    retryAfterSec: 0,
  };
}

export async function GET(request: Request): Promise<Response> {
  const now = Date.now();
  const ip = getClientIp(request);
  const rl = checkRateLimit(ip, now);

  const rlHeaders: Record<string, string> = {
    ...SECURITY_HEADERS,
    "X-RateLimit-Limit": String(RATE_LIMIT),
    "X-RateLimit-Remaining": String(rl.remaining),
    "X-RateLimit-Reset": String(rl.resetSec),
  };

  if (!rl.allowed) {
    return new Response(
      JSON.stringify({
        error: "Rate limit exceeded. Please retry after the indicated window.",
        retry_after_seconds: rl.retryAfterSec,
      }),
      {
        status: 429,
        headers: {
          ...rlHeaders,
          "Content-Type": "application/json; charset=utf-8",
          "Retry-After": String(rl.retryAfterSec),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const url = new URL(request.url);
  const rawFile = url.searchParams.get("file");

  if (!rawFile) {
    return new Response(
      JSON.stringify({
        service: "CareGap NG Public Health Data API",
        datasets: Object.keys(ALLOWED_FILES),
        usage: "/api/data?file=fact_state_health.csv",
      }),
      {
        status: 200,
        headers: {
          ...rlHeaders,
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      }
    );
  }

  const file = rawFile.trim();
  const contentType = Object.prototype.hasOwnProperty.call(ALLOWED_FILES, file)
    ? ALLOWED_FILES[file]
    : undefined;

  if (!contentType) {
    return new Response(
      JSON.stringify({
        error: "Invalid dataset requested.",
        allowed_files: Object.keys(ALLOWED_FILES),
      }),
      {
        status: 400,
        headers: {
          ...rlHeaders,
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  try {
    const filePath = path.join(process.cwd(), "public", "data", file);
    const body = await readFile(filePath);
    return new Response(body, {
      status: 200,
      headers: {
        ...rlHeaders,
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
      },
    });
  } catch {
    // Fallback to same-origin static asset served by Vercel CDN
    const assetUrl = new URL(`/data/${encodeURIComponent(file)}`, request.url);
    const upstream = await fetch(assetUrl, { method: "GET" });
    if (upstream.ok) {
      const text = await upstream.text();
      return new Response(text, {
        status: 200,
        headers: {
          ...rlHeaders,
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
        },
      });
    }
    return new Response(JSON.stringify({ error: "Dataset temporarily unavailable." }), {
      status: 404,
      headers: {
        ...rlHeaders,
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}
