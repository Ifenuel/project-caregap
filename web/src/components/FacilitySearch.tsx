import { useMemo } from "react";
import type { FacilityRow, LgaRecord, StateRecord } from "../types";
import { fmtInt } from "../utils/format";
import { sanitizeSearchQuery } from "../utils/sanitize";

interface Props {
  states: StateRecord[];
  lgas: LgaRecord[];
  facilities: FacilityRow[] | null;
  facilitiesLoading: boolean;
  facilitiesError: string | null;
  query: string;
  stateCode: string;
  lga: string;
  ownership: string;
  level: string;
  coordStatus: string;
  page: number;
  onUpdateParams: (updates: Record<string, string | number | null>) => void;
  onRetryLoad: () => void;
}

const PAGE_SIZE = 25;

export function FacilitySearch({
  states,
  lgas,
  facilities,
  facilitiesLoading,
  facilitiesError,
  query,
  stateCode,
  lga,
  ownership,
  level,
  coordStatus,
  page,
  onUpdateParams,
  onRetryLoad,
}: Props) {
  const availableLgas = useMemo(() => {
    const list = stateCode === "ALL" ? lgas : lgas.filter((l) => l.state_code === stateCode);
    return [...new Set(list.map((l) => l.lga))].sort((a, b) => a.localeCompare(b));
  }, [lgas, stateCode]);

  const filtered = useMemo(() => {
    if (!facilities) return [];
    const q = query.trim().toLowerCase();
    return facilities.filter((f) => {
      if (stateCode !== "ALL" && f.state_code !== stateCode) return false;
      if (lga !== "ALL" && f.lga !== lga) return false;
      if (ownership !== "All" && f.ownership_group !== ownership) return false;
      if (level !== "All") {
        if (level === "Missing" && f.facility_level !== null) return false;
        if (level !== "Missing" && f.facility_level !== level) return false;
      }
      if (coordStatus !== "All" && f.coordinate_flag !== coordStatus) return false;
      if (q) {
        const hay = `${f.facility_name} ${f.state} ${f.lga} ${f.facility_type ?? ""} ${f.facility_id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [facilities, query, stateCode, lga, ownership, level, coordStatus]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  if (facilitiesLoading) {
    return (
      <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-10 text-center">
        <p className="text-sm font-semibold text-[var(--cg-text)]">
          Loading dim_facility.csv (FMOH NHFR base registry + supplemental WHO RDHUB records)...
        </p>
        <p className="mt-1 text-xs text-[var(--cg-text-muted)]">
          Parsing the official facility CSV directly in your browser.
        </p>
      </div>
    );
  }

  if (facilitiesError || !facilities) {
    return (
      <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-8 text-center">
        <p className="text-sm font-medium text-[var(--cg-text)]">
          {facilitiesError ?? "Could not load the facility directory."}
        </p>
        <button
          type="button"
          onClick={onRetryLoad}
          className="mt-4 min-h-[44px] px-4 py-2 rounded-[2px] bg-[var(--cg-accent)] text-white dark:text-[#161616] text-xs font-semibold"
        >
          Retry loading facilities
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter Controls */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <div>
            <h2 className="text-base font-semibold text-[var(--cg-text)]">
              National Health Facility Directory (FMOH NHFR base + WHO RDHUB 2026)
            </h2>
            <p className="text-xs text-[var(--cg-text-muted)]">
              Search and filter all {fmtInt(facilities.length)} facilities from the FMOH NHFR base registry plus supplemental WHO Africa RDHUB records ({" "}
              {fmtInt(facilities.filter((f) => f.coordinate_flag === "valid").length)} geolocated,{" "}
              {fmtInt(facilities.filter((f) => f.coordinate_flag !== "valid").length)} flagged without coordinates) parsed client-side from{" "}
              <span className="font-mono-data">dim_facility.csv</span>. Filters and page number stay in the URL.
            </p>
          </div>
          <span className="font-mono-data text-xs font-semibold text-[var(--cg-accent)]">
            {fmtInt(filtered.length)} matching records
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2">
            <label htmlFor="fac-q" className="block text-[11px] font-semibold uppercase text-[var(--cg-text-muted)] mb-1">
              Search Name, LGA, Type, or ID
            </label>
            <input
              id="fac-q"
              type="search"
              value={query}
              maxLength={100}
              onChange={(e) => onUpdateParams({ q: sanitizeSearchQuery(e.target.value), page: 1 })}
              placeholder="e.g. General Hospital, Surulere, HFL_"
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)]"
            />
          </div>

          <div>
            <label htmlFor="fac-state" className="block text-[11px] font-semibold uppercase text-[var(--cg-text-muted)] mb-1">
              State
            </label>
            <select
              id="fac-state"
              value={stateCode}
              onChange={(e) => onUpdateParams({ state: e.target.value, lga: "ALL", page: 1 })}
              className="w-full min-h-[44px] px-2.5 py-2 text-xs rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)]"
            >
              <option value="ALL">All 37 States</option>
              {states.map((s) => (
                <option key={s.state_code} value={s.state_code}>
                  {s.state}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fac-lga" className="block text-[11px] font-semibold uppercase text-[var(--cg-text-muted)] mb-1">
              LGA
            </label>
            <select
              id="fac-lga"
              value={lga}
              onChange={(e) => onUpdateParams({ lga: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-2.5 py-2 text-xs rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)]"
            >
              <option value="ALL">All LGAs ({availableLgas.length})</option>
              {availableLgas.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fac-level" className="block text-[11px] font-semibold uppercase text-[var(--cg-text-muted)] mb-1">
              Level
            </label>
            <select
              id="fac-level"
              value={level}
              onChange={(e) => onUpdateParams({ level: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-2.5 py-2 text-xs rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)]"
            >
              <option value="All">All Levels</option>
              <option value="Primary">Primary</option>
              <option value="Secondary">Secondary</option>
              <option value="Tertiary">Tertiary</option>
              <option value="Missing">Missing Level</option>
            </select>
          </div>

          <div>
            <label htmlFor="fac-own" className="block text-[11px] font-semibold uppercase text-[var(--cg-text-muted)] mb-1">
              Ownership
            </label>
            <select
              id="fac-own"
              value={ownership}
              onChange={(e) => onUpdateParams({ ownership: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-2.5 py-2 text-xs rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)]"
            >
              <option value="All">All Ownership</option>
              <option value="Public">Public</option>
              <option value="Private">Private</option>
              <option value="Faith-Based">Faith-Based</option>
              <option value="NGO / CBO">NGO / CBO</option>
              <option value="Unknown">Unknown</option>
            </select>
          </div>
        </div>
      </section>

      {/* Results: Desktop Table + Stacked Mobile Cards */}
      {pageRows.length === 0 ? (
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-8 text-center">
          <p className="text-sm font-medium text-[var(--cg-text)]">
            No facilities match these filters.
          </p>
          <button
            type="button"
            onClick={() =>
              onUpdateParams({
                q: "",
                state: "ALL",
                lga: "ALL",
                ownership: "All",
                level: "All",
                coord: "All",
                page: 1,
              })
            }
            className="mt-3 min-h-[44px] px-4 py-2 rounded-[2px] border border-[var(--cg-border-strong)] text-xs font-medium text-[var(--cg-text)]"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
                  <th className="py-2.5 px-3">Facility Name</th>
                  <th className="py-2.5 px-3">State / LGA</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Level</th>
                  <th className="py-2.5 px-3">Ownership</th>
                  <th className="py-2.5 px-3 text-right">Coordinates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cg-border)]">
                {pageRows.map((f) => (
                  <tr key={f.facility_id} className="hover:bg-[var(--cg-surface-alt)]">
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-[var(--cg-text)]">{f.facility_name}</span>
                      <span className="block font-mono-data text-[10px] text-[var(--cg-text-muted)]">
                        {f.facility_id}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-[var(--cg-text)]">{f.state}</span>
                      <span className="block text-[11px] text-[var(--cg-text-muted)]">{f.lga}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--cg-text-muted)]">
                      {f.facility_type ?? "—"}
                    </td>
                    <td className="py-2.5 px-3">{f.facility_level ?? "—"}</td>
                    <td className="py-2.5 px-3">{f.ownership_group}</td>
                    <td className="py-2.5 px-3 text-right font-mono-data text-[11px] text-[var(--cg-text-muted)]">
                      {f.latitude !== null && f.longitude !== null
                        ? `${f.latitude.toFixed(4)}, ${f.longitude.toFixed(4)}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked cards */}
          <div className="md:hidden space-y-2.5">
            {pageRows.map((f) => (
              <div
                key={f.facility_id}
                className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-3.5 space-y-1.5"
              >
                <p className="text-sm font-semibold text-[var(--cg-text)]">{f.facility_name}</p>
                <p className="text-xs text-[var(--cg-text-muted)]">
                  {f.state} · {f.lga}
                </p>
                <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                  <span className="px-2 py-0.5 bg-[var(--cg-surface-alt)] border border-[var(--cg-border)]">
                    {f.facility_level ?? "Level —"}
                  </span>
                  <span className="px-2 py-0.5 bg-[var(--cg-surface-alt)] border border-[var(--cg-border)]">
                    {f.facility_type ?? "Type —"}
                  </span>
                  <span className="px-2 py-0.5 bg-[var(--cg-surface-alt)] border border-[var(--cg-border)]">
                    {f.ownership_group}
                  </span>
                </div>
                <p className="font-mono-data text-[11px] text-[var(--cg-text-muted)]">
                  {f.facility_id} ·{" "}
                  {f.latitude !== null && f.longitude !== null
                    ? `${f.latitude.toFixed(4)}, ${f.longitude.toFixed(4)}`
                    : "No coordinates"}
                </p>
              </div>
            ))}
          </div>

          {/* Pagination Bar */}
          <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-mono-data text-[var(--cg-text-muted)]">
              Showing {fmtInt(startIdx + 1)}–{fmtInt(Math.min(startIdx + PAGE_SIZE, filtered.length))} of{" "}
              {fmtInt(filtered.length)} · Page {safePage} / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => onUpdateParams({ page: safePage - 1 })}
                className="min-h-[44px] px-3.5 py-1.5 rounded-[2px] border border-[var(--cg-border-strong)] disabled:opacity-40 text-[var(--cg-text)]"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => onUpdateParams({ page: safePage + 1 })}
                className="min-h-[44px] px-3.5 py-1.5 rounded-[2px] border border-[var(--cg-border-strong)] disabled:opacity-40 text-[var(--cg-text)]"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
