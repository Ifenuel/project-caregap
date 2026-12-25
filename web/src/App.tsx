import { useCallback, useEffect, useState } from "react";
import type {
  FacilityRow,
  LgaRecord,
  StateRecord,
  SummaryData,
  TabId,
  ThemeMode,
} from "./types";
import { loadCoreData, loadFacilitiesCsv } from "./utils/csvLoader";
import {
  VALID_COORDS,
  VALID_LEVELS,
  VALID_OWNERSHIPS,
  sanitizeAllowed,
  sanitizeLgaFilter,
  sanitizePage,
  sanitizeSearchQuery,
  sanitizeSearchState,
  sanitizeStateCode,
  sanitizeStateGroup,
  sanitizeTab,
} from "./utils/sanitize";
import { NationalOverview } from "./components/NationalOverview";
import { StateProfile } from "./components/StateProfile";
import { AccessMap } from "./components/AccessMap";
import { FacilitySearch } from "./components/FacilitySearch";
import { NotesAndSources } from "./components/NotesAndSources";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "National Overview" },
  { id: "map", label: "Nigeria Map" },
  { id: "state", label: "State Profile" },
  { id: "search", label: "Facility Search" },
  { id: "notes", label: "Notes & Sources" },
];

function readUrlState() {
  const sp = new URLSearchParams(window.location.search);
  return {
    tab: sanitizeTab(sp.get("tab")),
    state: sanitizeStateCode(sp.get("state"), "NG-LA"),
    group: sanitizeStateGroup(sp.get("group")),
    mapState: sanitizeStateCode(sp.get("mapState"), "NG-LA"),
    q: sanitizeSearchQuery(sp.get("q")),
    searchState: sanitizeSearchState(sp.get("s_state")),
    lga: sanitizeLgaFilter(sp.get("lga")),
    ownership: sanitizeAllowed(sp.get("ownership"), VALID_OWNERSHIPS, "All"),
    level: sanitizeAllowed(sp.get("level"), VALID_LEVELS, "All"),
    coord: sanitizeAllowed(sp.get("coord"), VALID_COORDS, "All"),
    page: sanitizePage(sp.get("page")),
  };
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem("caregap-theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore storage access errors
  }
  return "light";
}

export function App() {
  const [urlState, setUrlState] = useState(readUrlState);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [states, setStates] = useState<StateRecord[]>([]);
  const [lgas, setLgas] = useState<LgaRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Lazy-loaded facility CSV state for Facility Search
  const [facilities, setFacilities] = useState<FacilityRow[] | null>(null);
  const [facilitiesLoading, setFacilitiesLoading] = useState<boolean>(false);
  const [facilitiesError, setFacilitiesError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("caregap-theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const onPop = () => setUrlState(readUrlState());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Load core star-schema CSVs directly in the browser on mount
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setLoading(true);
        const data = await loadCoreData();
        if (!cancelled) {
          setSummary(data.summary);
          setStates(data.states);
          setLgas(data.lgas);
          setErrorMsg(null);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            "Unable to load the CareGap NG public health CSV files right now. Please refresh to try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchFacilitiesIfNeeded = useCallback(async () => {
    if (facilities !== null || facilitiesLoading) return;
    try {
      setFacilitiesLoading(true);
      setFacilitiesError(null);
      const rows = await loadFacilitiesCsv();
      setFacilities(rows);
    } catch {
      setFacilitiesError("Could not load dim_facility.csv. Please try again.");
    } finally {
      setFacilitiesLoading(false);
    }
  }, [facilities, facilitiesLoading]);

  useEffect(() => {
    if (urlState.tab === "search" && facilities === null && !facilitiesLoading && !facilitiesError) {
      void fetchFacilitiesIfNeeded();
    }
  }, [urlState.tab, facilities, facilitiesLoading, facilitiesError, fetchFacilitiesIfNeeded]);

  const updateUrl = useCallback((updates: Record<string, string | number | null>) => {
    const sp = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "" || v === undefined) {
        sp.delete(k);
      } else {
        sp.set(k, String(v));
      }
    }
    const qs = sp.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
    setUrlState(readUrlState());
  }, []);

  function setTab(tab: TabId) {
    updateUrl({ tab });
  }

  function handleSelectState(stateCode: string) {
    updateUrl({ tab: "state", state: stateCode });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleOpenMapForState(stateCode: string) {
    updateUrl({ tab: "map", mapState: stateCode });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen bg-[var(--cg-bg)] text-[var(--cg-text)] flex flex-col transition-colors">
      {/* IBM Carbon Architectural Header */}
      <header className="bg-[var(--cg-surface)] border-b border-[var(--cg-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="inline-block w-2.5 h-6 bg-[var(--cg-accent)]" aria-hidden="true" />
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cg-text)]">
                  CareGap NG
                </h1>
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-[var(--cg-text-muted)] max-w-2xl">
                Public health facility access, state health budgets, H1 2026 spending, insurance coverage, NHFS 2025 readiness, and NMIS 2025 malaria indicators across Nigeria&apos;s 36 states and FCT.
              </p>
            </div>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
              className="min-h-[44px] px-3 py-2 rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface-alt)] text-[var(--cg-text)] text-xs font-medium inline-flex items-center gap-2 hover:border-[var(--cg-accent)] shrink-0"
            >
              {theme === "light" ? (
                <>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
                  </svg>
                  <span>Dark</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
                  </svg>
                  <span>Light</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-2 font-mono-data text-[11px] text-[var(--cg-text-muted)]">
            Published data: FMOH NHFR 2026 (base) · WHO RDHUB 2026 (supplemental) · BudgIT &amp; Osun BIR 2026 · JAR Q3 2026 · NBS Pop. &amp; NHFS 2025
          </div>

          {/* Mobile: wraps cleanly into 2 visible rows (3 + 2), never overflows sideways. Every tap target >= 44px */}
          <nav aria-label="Primary navigation" className="mt-4">
            <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5">
              {TABS.map((t) => {
                const active = urlState.tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    aria-current={active ? "page" : undefined}
                    className={`min-h-[44px] px-2.5 sm:px-4 py-2 rounded-[2px] text-xs sm:text-sm font-medium border transition-colors text-center leading-tight ${
                      active
                        ? "bg-[var(--cg-accent)] text-white dark:text-[#161616] border-[var(--cg-accent)] font-semibold"
                        : "bg-[var(--cg-surface)] text-[var(--cg-text)] border-[var(--cg-border-strong)] hover:border-[var(--cg-accent)]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {loading ? (
          <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-10 text-center">
            <p className="text-sm font-semibold text-[var(--cg-text)]">
              Loading CareGap NG CSV tables...
            </p>
            <p className="mt-1 text-xs text-[var(--cg-text-muted)]">
              Parsing official state, population, financing, insurance, and readiness datasets in your browser.
            </p>
          </div>
        ) : errorMsg || !summary ? (
          <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-8 text-center">
            <p className="text-sm font-medium text-[var(--cg-text)]">
              {errorMsg ?? "Data is temporarily unavailable."}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[44px] px-4 py-2 rounded-[2px] bg-[var(--cg-accent)] text-white dark:text-[#161616] text-xs font-semibold"
            >
              Reload page
            </button>
          </div>
        ) : (
          <>
            {urlState.tab === "overview" && (
              <NationalOverview
                summary={summary}
                states={states}
                theme={theme}
                onSelectState={handleSelectState}
              />
            )}
            {urlState.tab === "map" && (
              <AccessMap
                states={states}
                lgas={lgas}
                theme={theme}
                initialStateCode={urlState.mapState}
                onOpenStateProfile={handleSelectState}
              />
            )}
            {urlState.tab === "state" && (
              <StateProfile
                states={states}
                lgas={lgas}
                initialGroup={urlState.group}
                onChangeGroup={(group) => updateUrl({ group: group === "insurance" ? null : group })}
                selectedStateCode={urlState.state}
                theme={theme}
                onChangeState={(code) => updateUrl({ state: code })}
                onOpenMapForState={handleOpenMapForState}
              />
            )}
            {urlState.tab === "search" && (
              <FacilitySearch
                states={states}
                lgas={lgas}
                facilities={facilities}
                facilitiesLoading={facilitiesLoading}
                facilitiesError={facilitiesError}
                query={urlState.q}
                stateCode={urlState.searchState}
                lga={urlState.lga}
                ownership={urlState.ownership}
                level={urlState.level}
                coordStatus={urlState.coord}
                page={urlState.page}
                onRetryLoad={() => {
                  setFacilitiesError(null);
                  void fetchFacilitiesIfNeeded();
                }}
                onUpdateParams={(updates) => {
                  const mapped: Record<string, string | number | null> = { ...updates };
                  if ("state" in updates) {
                    mapped.s_state = updates.state;
                    delete mapped.state;
                  }
                  updateUrl(mapped);
                }}
              />
            )}
            {urlState.tab === "notes" && <NotesAndSources summary={summary} />}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[var(--cg-surface)] border-t border-[var(--cg-border)] mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row justify-between gap-2 text-xs text-[var(--cg-text-muted)]">
          <span>
            CareGap NG · Official public sources only (FMOH NHFR via GRID3 v4.0 2026, WHO Africa RDHUB 2026, NBS Pop. &amp; NHFS 2025, BudgIT &amp;
            Osun BIR 2026, JAR Q3 2026).
          </span>
          <span>Facility presence is not quality or readiness. Missing official values stay blank.</span>
        </div>
      </footer>
    </div>
  );
}
