import { useMemo, useState } from "react";
import type { StateRecord, SummaryData } from "../types";
import { fmtDec, fmtInt, fmtNairaCompact, fmtNairaPerPerson, fmtPct, fmtPopCompact } from "../utils/format";
import { DashboardCharts } from "./DashboardCharts";

interface Props {
  summary: SummaryData;
  states: StateRecord[];
  onSelectState: (stateCode: string) => void;
}

type SortKey =
  | "state"
  | "facilities_per_100k"
  | "people_per_primary"
  | "insurance_coverage_pct_q3_2026"
  | "budget_2026_per_person_naira"
  | "spending_h1_2026_per_person_naira";

const ZONES = ["All zones", "North Central", "North East", "North West", "South East", "South South", "South West"];

export function NationalOverview({ summary, states, onSelectState }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("facilities_per_100k");
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [zoneFilter, setZoneFilter] = useState<string>("All zones");

  const h = summary.headlines;

  const sortedStates = useMemo(() => {
    const filtered = zoneFilter === "All zones" ? states : states.filter((s) => s.zone === zoneFilter);
    return [...filtered].sort((a, b) => {
      if (sortKey === "state") {
        return sortAsc ? a.state.localeCompare(b.state) : b.state.localeCompare(a.state);
      }
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null && bv === null) return a.state.localeCompare(b.state);
      if (av === null) return 1;
      if (bv === null) return -1;
      return sortAsc ? av - bv : bv - av;
    });
  }, [states, sortKey, sortAsc, zoneFilter]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === "state" || key === "facilities_per_100k");
    }
  }

  function sortMark(key: SortKey) {
    if (sortKey !== key) return "";
    return sortAsc ? " ↑" : " ↓";
  }

  return (
    <div className="space-y-8">
      {/* Headline KPI strip */}
      <section aria-label="National headline indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-600">
              Located Health Facilities (WHO 2026)
            </p>
            <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums text-black">
              {fmtInt(h.who_located_facilities)}
            </p>
            <p className="mt-1 text-xs text-stone-600">
              Out of {fmtInt(h.who_total_facilities)} published ({fmtPct(h.who_located_pct)} with coordinates;{" "}
              {fmtInt(h.who_unlocated_facilities)} unlocated omitted by API).
            </p>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-600">
              Facility Density (2026 / 2023 Pop)
            </p>
            <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums text-black">
              {fmtDec(h.facilities_per_100k_located, 2)}{" "}
              <span className="text-base font-sans font-normal text-stone-600">per 100k</span>
            </p>
            <p className="mt-1 text-xs text-stone-600">
              {fmtInt(h.people_per_located_facility)} people per located facility against{" "}
              {fmtPopCompact(h.population_2023)} NBS 2023 projection.
            </p>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-600">
              Health Insurance Coverage (Q3 2026)
            </p>
            <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums text-[#0F766E]">
              {fmtPct(h.insurance_coverage_pct_q3_2026, 2)}
            </p>
            <p className="mt-1 text-xs text-stone-600">
              {fmtInt(h.insurance_enrolled_q3_2026)} enrolled (up from {fmtPopCompact(h.insurance_enrolled_q3_2025)} in
              Q3 2025); {fmtPopCompact(h.uninsured_q3_2026_vs_2023_pop)} uninsured vs 2023 pop.
            </p>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-600">
              Approved State Health Budgets (2026)
            </p>
            <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums text-black">
              {fmtNairaCompact(h.approved_budget_2026_total_naira)}
            </p>
            <p className="mt-1 text-xs text-stone-600">
              {fmtNairaPerPerson(h.approved_budget_2026_per_person_34_states)} per person across{" "}
              {h.approved_budget_2026_states_reporting} reporting states (Rivers, Osun, FCT blank).
            </p>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-600">
              Actual Health Spending (H1 2026)
            </p>
            <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums text-black">
              {fmtNairaCompact(h.spending_h1_2026_total_naira)}
            </p>
            <p className="mt-1 text-xs text-stone-600">
              {fmtNairaPerPerson(h.spending_h1_2026_per_person_34_states)} per person ({fmtPct(h.h1_2026_execution_pct_34_states, 2)}{" "}
              of 2026 annual budget spent by June 2026).
            </p>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-600">
              Facility Metadata Gap (WHO 2026)
            </p>
            <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums text-black">
              {fmtPct(h.unknown_ownership_pct, 2)}
            </p>
            <p className="mt-1 text-xs text-stone-600">
              {fmtInt(h.unknown_ownership_count)} of {fmtInt(h.who_located_facilities)} records have Unknown ownership;
              100% lack operating status.
            </p>
          </div>
        </div>
      </section>

      {/* Main editorial findings */}
      <section className="bg-white border border-stone-200 rounded-lg p-6">
        <h2 className="text-xl font-serif-editorial font-bold text-black">
          Key Findings Across Access, Financing, Insurance and Data Quality
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5 text-sm leading-relaxed text-stone-800">
          <div className="border-l-2 border-[#0F766E] pl-4">
            <h3 className="font-semibold text-black">1. Primary facility pressure is sharpest in populous urban states</h3>
            <p className="mt-1">
              Lagos has 62,040 people per listed primary facility (221 primary facilities for 13.71M projected
              residents), followed by Rivers (24,811), Abia (21,484), FCT (19,697), and Anambra (18,535). By contrast,
              Nasarawa (5,617), Taraba (6,078), and Adamawa (6,458) have the highest listed primary density — though
              density reflects neither travel time nor private-clinic under-reporting in WHO&apos;s master list.
            </p>
          </div>

          <div className="border-l-2 border-[#0F766E] pl-4">
            <h3 className="font-semibold text-black">2. Financial protection lags far behind physical presence</h3>
            <p className="mt-1">
              Even after enrolment rose from 21.10M (Q3 2025) to 24.10M (Q3 2026), 89.11% of Nigeria&apos;s 2023
              projected population remains uninsured. Delta (54.67%), Ekiti (31.81%), FCT (30.30%), and Lagos (24.79%)
              account for 36% of all enrollees, while Bauchi (4.03%), Akwa Ibom (4.15%), Zamfara (4.57%), and Benue
              (4.79%) remain below 5%.
            </p>
          </div>

          <div className="border-l-2 border-[#0F766E] pl-4">
            <h3 className="font-semibold text-black">3. Approved 2026 budgets rarely translate into mid-year spending</h3>
            <p className="mt-1">
              Across 34 reporting states, 2026 approved health budgets average ₦14,906 per person (led by Abia at
              ₦36,012 and Ogun at ₦32,712), yet H1 2026 actual spending averaged just ₦3,017 per person (20.24% of the
              annual allocation). Akwa Ibom spent ₦77 per person in H1 2026 and Cross River ₦323, while Rivers and Osun
              published no H1 2026 execution reports as of August 2026.
            </p>
          </div>

          <div className="border-l-2 border-[#0F766E] pl-4">
            <h3 className="font-semibold text-black">4. Registry metadata gaps constrain planning</h3>
            <p className="mt-1">
              In WHO Africa RDHUB&apos;s December 2026 Nigeria list, 19,282 of 19,618 located records (98.29%) carry
              Unknown ownership — leaving only 42 explicitly tagged public primary facilities nationwide — and zero
              records carry operating status. Facility presence cannot be treated as service readiness.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive charts */}
      <DashboardCharts states={states} onSelectState={onSelectState} />

      {/* State Ranking Table */}
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-stone-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-serif-editorial font-bold text-black">
              State Ranking Table (36 States + FCT)
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              Click any column header to sort, or click a state name to open its full profile. Missing official values
              are shown as — and never treated as zero.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="zone-filter" className="text-xs font-medium text-stone-700">
              Zone
            </label>
            <select
              id="zone-filter"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="min-h-[44px] rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            >
              {ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sort pills for quick mobile/desktop access */}
        <div className="px-5 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap gap-2 items-center">
          <span className="text-xs font-medium text-stone-600 mr-1">Sort by:</span>
          {(
            [
              ["facilities_per_100k", "Facilities / 100k (2026)"],
              ["people_per_primary", "People / Primary (2026)"],
              ["insurance_coverage_pct_q3_2026", "Insurance % (Q3 2026)"],
              ["budget_2026_per_person_naira", "Budget / Person (2026)"],
              ["spending_h1_2026_per_person_naira", "H1 Spend / Person (2026)"],
            ] as [SortKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleSort(key)}
              className={`min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                sortKey === key
                  ? "bg-[#0F766E] text-white border-[#0F766E]"
                  : "bg-white text-black border-stone-300 hover:border-stone-500"
              }`}
            >
              {label}
              {sortMark(key)}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-700">
                <th className="sticky left-0 z-10 bg-stone-50 py-3 pl-5 pr-3 whitespace-nowrap">
                  <button type="button" onClick={() => handleSort("state")} className="min-h-[44px] text-left font-semibold">
                    State{sortMark("state")}
                  </button>
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Zone</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Pop. (2023 proj.)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Located Fac. (2026)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("facilities_per_100k")}
                    className="min-h-[44px] text-right font-semibold"
                  >
                    Fac. / 100k (2026){sortMark("facilities_per_100k")}
                  </button>
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("people_per_primary")}
                    className="min-h-[44px] text-right font-semibold"
                  >
                    People / Primary (2026){sortMark("people_per_primary")}
                  </button>
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("insurance_coverage_pct_q3_2026")}
                    className="min-h-[44px] text-right font-semibold"
                  >
                    Insurance % (Q3 2026){sortMark("insurance_coverage_pct_q3_2026")}
                  </button>
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("budget_2026_per_person_naira")}
                    className="min-h-[44px] text-right font-semibold"
                  >
                    Budget / Person (2026){sortMark("budget_2026_per_person_naira")}
                  </button>
                </th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort("spending_h1_2026_per_person_naira")}
                    className="min-h-[44px] text-right font-semibold"
                  >
                    H1 Spend / Person (2026){sortMark("spending_h1_2026_per_person_naira")}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {sortedStates.map((s) => (
                <tr key={s.state_code} className="hover:bg-stone-50 transition-colors">
                  <td className="sticky left-0 bg-white py-2.5 pl-5 pr-3 whitespace-nowrap font-medium">
                    <button
                      type="button"
                      onClick={() => onSelectState(s.state_code)}
                      className="min-h-[44px] text-left text-[#0F766E] hover:underline font-semibold"
                    >
                      {s.state}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-stone-600 text-xs">{s.zone}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">{fmtInt(s.population_2023)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">{fmtInt(s.facilities_total)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap font-medium">
                    {fmtDec(s.facilities_per_100k, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                    {fmtInt(s.people_per_primary)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap font-medium">
                    {fmtPct(s.insurance_coverage_pct_q3_2026, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                    {fmtNairaPerPerson(s.budget_2026_per_person_naira)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right tabular-nums whitespace-nowrap">
                    {fmtNairaPerPerson(s.spending_h1_2026_per_person_naira)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
