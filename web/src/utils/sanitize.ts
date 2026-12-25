import type { StateMetricGroup, TabId } from "../types";

export const VALID_TABS: readonly TabId[] = ["overview", "map", "state", "search", "diseases", "notes"] as const;

export const VALID_STATE_CODES = new Set<string>([
  "NG-AB", "NG-AD", "NG-AK", "NG-AN", "NG-BA", "NG-BE", "NG-BO", "NG-BY",
  "NG-CR", "NG-DE", "NG-EB", "NG-ED", "NG-EK", "NG-EN", "NG-FC", "NG-GO",
  "NG-IM", "NG-JI", "NG-KD", "NG-KE", "NG-KN", "NG-KO", "NG-KT", "NG-KW",
  "NG-LA", "NG-NA", "NG-NI", "NG-OG", "NG-ON", "NG-OS", "NG-OY", "NG-PL",
  "NG-RI", "NG-SO", "NG-TA", "NG-YO", "NG-ZA",
]);

export const VALID_OWNERSHIPS = new Set<string>([
  "All",
  "Public",
  "Private",
  "Faith-Based",
  "NGO / CBO",
  "Unknown",
]);

export const VALID_LEVELS = new Set<string>([
  "All",
  "Primary",
  "Secondary",
  "Tertiary",
  "Missing",
]);

export const VALID_COORDS = new Set<string>(["All", "Valid"]);

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

export function sanitizeText(raw: string | null | undefined, maxLen = 100): string {
  if (!raw) return "";
  return raw.replace(CONTROL_CHARS_RE, "").slice(0, maxLen);
}

export function sanitizeSearchQuery(raw: string | null | undefined): string {
  return sanitizeText(raw, 100);
}

export function sanitizeLgaFilter(raw: string | null | undefined): string {
  const cleaned = sanitizeText(raw, 80).trim();
  return cleaned || "ALL";
}

export function sanitizeTab(raw: string | null | undefined): TabId {
  if (raw && (VALID_TABS as readonly string[]).includes(raw)) {
    return raw as TabId;
  }
  return "overview";
}

export function sanitizeStateCode(raw: string | null | undefined, fallback = "NG-LA"): string {
  if (raw && VALID_STATE_CODES.has(raw)) {
    return raw;
  }
  return fallback;
}

export function sanitizeSearchState(raw: string | null | undefined): string {
  if (!raw || raw === "ALL") return "ALL";
  return VALID_STATE_CODES.has(raw) ? raw : "ALL";
}

export function sanitizeAllowed(raw: string | null | undefined, allowed: Set<string>, fallback: string): string {
  if (raw && allowed.has(raw)) return raw;
  return fallback;
}

export function sanitizePage(raw: string | null | undefined): number {
  const parsed = Number.parseInt(raw || "1", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 10_000);
}

export function sanitizeCsvCell(raw: string | undefined): string {
  if (raw === undefined || raw === null) return "";
  return raw.replace(CONTROL_CHARS_RE, "").trim();
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export const VALID_STATE_GROUPS: readonly StateMetricGroup[] = [
  "insurance",
  "facilities",
  "budget",
  "population",
  "diseases",
] as const;

export function sanitizeStateGroup(raw: string | null | undefined): StateMetricGroup {
  if (raw && (VALID_STATE_GROUPS as readonly string[]).includes(raw)) {
    return raw as StateMetricGroup;
  }
  return "insurance";
}
