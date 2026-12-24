import { useCallback, useEffect, useState } from "react";
import type { FacilitiesBundle, LgaRecord, StateRecord, SummaryData, TabId } from "./types";
import { NationalOverview } from "./components/NationalOverview";
import { StateProfile } from "./components/StateProfile";
import { AccessMap } from "./components/AccessMap";
import { FacilitySearch } from "./components/FacilitySearch";
import { NotesAndSources } from "./components/NotesAndSources";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "National Overview" },
  { id: "state", label: "State Profile" },
  { id: "map", label: "Access Map" },
  { id: "search", label: "Facility Search" },
  { id: "notes", label: "Notes & Sources" },
];

function readUrlState() {
  const sp = new URLSearchParams(window.location.search);
  const rawTab = sp.get("tab") as TabId | null;
  const tab: TabId = TABS.some((t) => t.id === rawTab) ? (rawTab as TabId) : "overview";
  return {
    tab,
    state: sp.get("state") || "NG-LA",
    mapState: sp.get("mapState") || "ALL",
    q: sp.get("q") || "",
    searchState: sp.get("s_state") || "ALL",
    lga: sp.get("lga") || "ALL",
    ownership: sp.get("ownership") || "All",
    level: sp.get("level") || "All",
    coord: sp.get("coord") || "All",
    page: Math.max(1, Number.parseInt(sp.get("page") || "1", 10) || 1),
  };
}

export function App() {
  const [urlState, setUrlState] = useState(readUrlState);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [states, setStates] = useState<StateRecord[]>([]);
  const [lgas, setLgas] = useState<LgaRecord[]>([]);
  const [facilities, setFacilities] = useState<FacilitiesBundle | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onPop = () => setUrlState(readUrlState());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        setLoading(true);
        const [sumRes, stRes, lgaRes, facRes] = await Promise.all([
          fetch("/data/summary.json"),
          fetch("/data/states.json"),
          fetch("/data/lgas.json"),
          fetch("/data/facilities.json"),
        ]);
        if (!sumRes.ok || !stRes.ok || !lgaRes.ok || !facRes.ok) {
          throw new Error("Unable to load CareGap NG data files.");
        }
        const [sumJson, stJson, lgaJson, facJson] = await Promise.all([
          sumRes.json(),
          stRes.json(),
          lgaRes.json(),
          facRes.json(),
        ]);
        if (!cancelled) {
          setSummary(sumJson);
          setStates(stJson);
          setLgas(lgaJson);
          setFacilities(facJson);
          setErrorMsg(null);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            "We could not load the public health dataset right now. Please refresh the page to try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
  }, []);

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

  function handleSelectStateFromOverview(stateCode: string) {
    updateUrl({ tab: "state", state: stateCode });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleOpenMapForState(stateCode: string) {
    updateUrl({ tab: "map", mapState: stateCode });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen bg-[#F5F5F4] text-black flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-serif-editorial font-bold tracking-tight text-black">
                CareGap NG
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-stone-600 max-w-2xl">
                Public health facility access, state health budgets, H1 2026 spending, and health insurance coverage
                across Nigeria&apos;s 36 states and FCT.
              </p>
            </div>
            <div className="text-xs text-stone-500">
              Latest published years: 2026 (Facilities, Budgets, Q3 Insurance) · 2023 Pop. Baseline
            </div>
          </div>

          {/* Mobile: wraps cleanly into 2 visible rows (never horizontal overflow). Every tap target >= 44px */}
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
                    className={`min-h-[44px] px-2.5 sm:px-4 py-2 rounded-md text-xs sm:text-sm font-medium border transition-colors text-center leading-tight ${
                      active
                        ? "bg-[#0F766E] text-white border-[#0F766E]"
                        : "bg-white text-black border-stone-300 hover:border-stone-500"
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
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {loading ? (
          <div className="bg-white border border-stone-200 rounded-lg p-10 text-center">
            <p className="text-sm font-medium text-black">Loading CareGap NG dataset...</p>
            <p className="mt-1 text-xs text-stone-500">
              Preparing 19,618 located facilities, 37 state profiles, and official financing tables.
            </p>
          </div>
        ) : errorMsg || !summary || !facilities ? (
          <div className="bg-white border border-stone-200 rounded-lg p-8 text-center">
            <p className="text-sm font-medium text-black">{errorMsg ?? "Data is temporarily unavailable."}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[44px] px-4 py-2 rounded-md bg-[#0F766E] text-white text-sm font-medium"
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
                onSelectState={handleSelectStateFromOverview}
              />
            )}
            {urlState.tab === "state" && (
              <StateProfile
                states={states}
                selectedStateCode={urlState.state}
                onChangeState={(code) => updateUrl({ state: code })}
                onOpenMapForState={handleOpenMapForState}
              />
            )}
            {urlState.tab === "map" && (
              <AccessMap
                states={states}
                lgas={lgas}
                facilities={facilities.rows}
                initialStateCode={urlState.mapState}
                onChangeState={(code) => updateUrl({ mapState: code === "ALL" ? null : code })}
                onOpenState={handleSelectStateFromOverview}
              />
            )}
            {urlState.tab === "search" && (
              <FacilitySearch
                states={states}
                lgas={lgas}
                facilities={facilities.rows}
                query={urlState.q}
                stateCode={urlState.searchState}
                lga={urlState.lga}
                ownership={urlState.ownership}
                level={urlState.level}
                coordStatus={urlState.coord}
                page={urlState.page}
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
      <footer className="bg-white border-t border-stone-200 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row justify-between gap-2 text-xs text-stone-600">
          <span>
            CareGap NG · Publicly published sources (WHO Africa RDHUB 2026, NBS 2023, BudgIT Nov 2026, JAR 2026 /
            NHIA, GRID3 / geoBoundaries).
          </span>
          <span>Facility presence is not quality or readiness. Missing official values stay blank.</span>
        </div>
      </footer>
    </div>
  );
}
