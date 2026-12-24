import { useEffect, useMemo } from "react";
import type { FacilityTuple, LgaRecord, StateRecord } from "../types";
import { fmtInt } from "../utils/format";

interface Props {
  states: StateRecord[];
  lgas: LgaRecord[];
  facilities: FacilityTuple[];
  query: string;
  stateCode: string;
  lga: string;
  ownership: string;
  level: string;
  coordStatus: string;
  page: number;
  onUpdateParams: (updates: Record<string, string | number | null>) => void;
}

const PAGE_SIZE = 25;
const OWNERSHIP_OPTIONS = ["All", "Public", "Private", "Faith-based", "NGO / CBO", "Unknown"];
const LEVEL_OPTIONS = ["All", "Primary", "Secondary", "Tertiary", "Missing"];

export function FacilitySearch({
  states,
  lgas,
  facilities,
  query,
  stateCode,
  lga,
  ownership,
  level,
  coordStatus,
  page,
  onUpdateParams,
}: Props) {
  const lgaOptions = useMemo(() => {
    return stateCode === "ALL" ? [] : lgas.filter((x) => x.state_code === stateCode);
  }, [lgas, stateCode]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return facilities.filter((f) => {
      if (stateCode !== "ALL" && f[2] !== stateCode) return false;
      if (lga !== "ALL" && f[4] !== lga) return false;
      if (ownership !== "All" && f[7] !== ownership) return false;
      if (level !== "All") {
        const lvl = f[6] ?? "Missing";
        if (lvl !== level) return false;
      }
      if (coordStatus !== "All" && f[10] !== coordStatus) return false;
      if (q) {
        const hay = `${f[1]} ${f[0]} ${f[3]} ${f[4]} ${f[5] ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [facilities, query, stateCode, lga, ownership, level, coordStatus]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page !== safePage) {
      onUpdateParams({ page: safePage });
    }
  }, [page, safePage]);

  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  function resetAll() {
    onUpdateParams({
      q: null,
      state: null,
      lga: null,
      ownership: null,
      level: null,
      coord: null,
      page: 1,
    });
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-stone-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-xl font-serif-editorial font-bold text-black">Facility Directory Search</h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Search all {fmtInt(facilities.length)} located WHO Africa RDHUB records (Dec 2026). Search terms, filters,
              and page number are synced in the URL.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="min-h-[44px] px-3.5 py-2 rounded-md border border-stone-300 text-xs font-medium text-black hover:bg-stone-50 self-start sm:self-auto"
          >
            Reset filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="fac-search-q" className="block text-xs font-medium text-stone-700 mb-1">
              Facility name, ID, LGA or type
            </label>
            <input
              id="fac-search-q"
              type="search"
              value={query}
              onChange={(e) => onUpdateParams({ q: e.target.value || null, page: 1 })}
              placeholder="e.g. General Hospital, Ikeja, PHC..."
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fac-state" className="block text-xs font-medium text-stone-700 mb-1">
              State
            </label>
            <select
              id="fac-state"
              value={stateCode}
              onChange={(e) =>
                onUpdateParams({
                  state: e.target.value === "ALL" ? null : e.target.value,
                  lga: null,
                  page: 1,
                })
              }
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            >
              <option value="ALL">All 36 states &amp; FCT</option>
              {states.map((s) => (
                <option key={s.state_code} value={s.state_code}>
                  {s.state}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fac-lga" className="block text-xs font-medium text-stone-700 mb-1">
              LGA
            </label>
            <select
              id="fac-lga"
              value={lga}
              disabled={stateCode === "ALL"}
              onChange={(e) => onUpdateParams({ lga: e.target.value === "ALL" ? null : e.target.value, page: 1 })}
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black disabled:bg-stone-100 disabled:text-stone-500 focus:border-[#0F766E] focus:outline-none"
            >
              <option value="ALL">{stateCode === "ALL" ? "Select state first" : "All LGAs"}</option>
              {lgaOptions.map((x) => (
                <option key={x.lga_id} value={x.lga}>
                  {x.lga}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fac-ownership" className="block text-xs font-medium text-stone-700 mb-1">
              Ownership
            </label>
            <select
              id="fac-ownership"
              value={ownership}
              onChange={(e) =>
                onUpdateParams({ ownership: e.target.value === "All" ? null : e.target.value, page: 1 })
              }
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            >
              {OWNERSHIP_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fac-level" className="block text-xs font-medium text-stone-700 mb-1">
              Level
            </label>
            <select
              id="fac-level"
              value={level}
              onChange={(e) => onUpdateParams({ level: e.target.value === "All" ? null : e.target.value, page: 1 })}
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            >
              {LEVEL_OPTIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fac-coord" className="block text-xs font-medium text-stone-700 mb-1">
              Coordinates
            </label>
            <select
              id="fac-coord"
              value={coordStatus}
              onChange={(e) =>
                onUpdateParams({ coord: e.target.value === "All" ? null : e.target.value, page: 1 })
              }
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            >
              <option value="All">All statuses</option>
              <option value="valid">Valid</option>
              <option value="missing">Missing</option>
              <option value="invalid">Invalid</option>
            </select>
          </div>
        </div>
      </section>

      {/* Results */}
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
          <span>
            Showing{" "}
            <strong className="text-black tabular-nums">
              {filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)}
            </strong>{" "}
            of <strong className="text-black tabular-nums">{fmtInt(filtered.length)}</strong> matching facilities
          </span>
          <span className="tabular-nums">
            Page {fmtInt(safePage)} of {fmtInt(totalPages)}
          </span>
        </div>

        {pageRows.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-black">No facilities match your current search and filters.</p>
            <p className="mt-1 text-xs text-stone-600">Try clearing one of the filters or searching a broader term.</p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-4 min-h-[44px] px-4 py-2 rounded-md bg-[#0F766E] text-white text-sm font-medium"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <>
            {/* Mobile stacked cards (< md) */}
            <div className="md:hidden divide-y divide-stone-200">
              {pageRows.map((f) => (
                <article key={f[0]} className="p-4 space-y-1.5 text-sm">
                  <div className="font-semibold text-black">{f[1]}</div>
                  <div className="text-xs text-stone-600">
                    {f[3]} · {f[4]} · <span className="font-mono">{f[0]}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1 text-xs">
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-800">{f[6] ?? "Level missing"}</span>
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-800">{f[5] ?? "Type missing"}</span>
                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-800">Ownership: {f[7]}</span>
                  </div>
                  <div className="text-xs text-stone-500 tabular-nums">
                    Coords: {f[8] !== null && f[9] !== null ? `${f[8].toFixed(4)}, ${f[9].toFixed(4)}` : "Missing"} (
                    {f[10]})
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
                  <tr>
                    <th className="py-3 pl-5 pr-3">Facility Name</th>
                    <th className="py-3 px-3">State</th>
                    <th className="py-3 px-3">LGA</th>
                    <th className="py-3 px-3">Level</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Ownership</th>
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Coordinates</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {pageRows.map((f) => (
                    <tr key={f[0]} className="hover:bg-stone-50">
                      <td className="py-2.5 pl-5 pr-3 font-medium text-black">
                        <div>{f[1]}</div>
                        <div className="text-xs font-mono text-stone-500">{f[0]}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{f[3]}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-stone-700">{f[4]}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{f[6] ?? "—"}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-stone-700">{f[5] ?? "—"}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-stone-700">{f[7]}</td>
                      <td className="py-2.5 pl-3 pr-5 text-right tabular-nums whitespace-nowrap text-xs text-stone-600">
                        {f[8] !== null && f[9] !== null ? `${f[8].toFixed(4)}, ${f[9].toFixed(4)}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination */}
        {filtered.length > PAGE_SIZE ? (
          <div className="p-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => onUpdateParams({ page: 1 })}
                className="min-h-[44px] px-3.5 py-2 rounded-md border border-stone-300 text-xs font-medium disabled:opacity-40"
              >
                First
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => onUpdateParams({ page: safePage - 1 })}
                className="min-h-[44px] px-3.5 py-2 rounded-md border border-stone-300 text-xs font-medium disabled:opacity-40"
              >
                Previous
              </button>
            </div>
            <span className="text-xs text-stone-600 tabular-nums">
              Page {fmtInt(safePage)} / {fmtInt(totalPages)}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => onUpdateParams({ page: safePage + 1 })}
                className="min-h-[44px] px-3.5 py-2 rounded-md border border-stone-300 text-xs font-medium disabled:opacity-40"
              >
                Next
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => onUpdateParams({ page: totalPages })}
                className="min-h-[44px] px-3.5 py-2 rounded-md border border-stone-300 text-xs font-medium disabled:opacity-40"
              >
                Last
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
