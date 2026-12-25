import { useMemo, useState } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { StateRecord, SummaryData, ThemeMode } from "../types";
import {
  fmtDec,
  fmtInt,
  fmtNairaPerPerson,
  fmtPct,
  fmtPopCompact,
} from "../utils/format";

interface Props {
  summary: SummaryData;
  states: StateRecord[];
  theme: ThemeMode;
  onSelectState: (stateCode: string) => void;
}

type SortKey =
  | "state"
  | "population_2023"
  | "facilities_total"
  | "facilities_per_100k"
  | "insurance_coverage_pct_q3_2026"
  | "nhfs_2025_essential_drugs_pct"
  | "oop_total_per_capita_2025_26_naira"
  | "vacc_fully_basic_2025_pct";

const ZONES = [
  "ALL",
  "North Central",
  "North East",
  "North West",
  "South East",
  "South South",
  "South West",
];

export function NationalOverview({ summary, states, theme, onSelectState }: Props) {
  const [selectedZone, setSelectedZone] = useState<string>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("insurance_coverage_pct_q3_2026");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const isDark = theme === "dark";
  const gridColor = isDark ? "#393939" : "#E0E0E0";
  const axisColor = isDark ? "#C6C6C6" : "#525252";
  const accentPrimary = isDark ? "#08BDBA" : "#007D79";
  const accentSecondary = isDark ? "#8D8D8D" : "#525252";
  const tooltipStyle = {
    backgroundColor: isDark ? "#262626" : "#FFFFFF",
    border: `1px solid ${isDark ? "#525252" : "#C6C6C6"}`,
    borderRadius: "2px",
    color: isDark ? "#F4F4F4" : "#000000",
    fontSize: "12px",
    fontFamily: '"IBM Plex Sans", sans-serif',
  };

  const filteredStates = useMemo(
    () => (selectedZone === "ALL" ? states : states.filter((s) => s.zone === selectedZone)),
    [states, selectedZone]
  );

  // Live recalculated KPIs for selected zone or All Nigeria
  const kpis = useMemo(() => {
    const pop = filteredStates.reduce((s, r) => s + r.population_2023, 0);
    const fac = filteredStates.reduce((s, r) => s + r.facilities_total, 0);
    const prim = filteredStates.reduce((s, r) => s + r.facilities_primary, 0);
    const ins26 = filteredStates.reduce((s, r) => s + (r.insurance_enrolled_q3_2026 ?? 0), 0);

    const drugsVals = filteredStates
      .map((r) => r.nhfs_2025_essential_drugs_pct)
      .filter((v): v is number => v !== null);
    const avgDrugs =
      selectedZone === "ALL"
        ? summary.headlines.nhfs_2025_essential_drugs_national_pct
        : drugsVals.length > 0
        ? drugsVals.reduce((a, b) => a + b, 0) / drugsVals.length
        : null;

    return {
      stateCount: filteredStates.length,
      pop,
      fac,
      prim,
      facPer100k: pop > 0 ? (fac / pop) * 100_000 : null,
      peoplePerPrimary: prim > 0 ? pop / prim : null,
      ins26,
      insPct: pop > 0 ? (ins26 / pop) * 100 : null,
      uninsured: Math.max(0, pop - ins26),
      avgDrugs,
    };
  }, [filteredStates, selectedZone, summary.headlines.nhfs_2025_essential_drugs_national_pct]);

  // Chart 1: Insurance Coverage % (Q3 2026) vs Out-of-Pocket Spending per Person (2025–26)
  const oopInsuranceData = useMemo(() => {
    return [...filteredStates]
      .filter(
        (s) => s.oop_total_per_capita_2025_26_naira !== null && s.insurance_coverage_pct_q3_2026 !== null
      )
      .map((s) => ({
        state_code: s.state_code,
        state: s.state,
        zone: s.zone,
        oopPerPerson: Math.round(s.oop_total_per_capita_2025_26_naira ?? 0),
        insurancePct: s.insurance_coverage_pct_q3_2026 ?? 0,
        pop: s.population_2023,
      }));
  }, [filteredStates]);

  // Chart 2: Insurance Coverage % (Q3 2026) vs Facilities per 100k (2026)
  const scatterData = useMemo(() => {
    return filteredStates
      .filter(
        (s) => s.facilities_per_100k !== null && s.insurance_coverage_pct_q3_2026 !== null
      )
      .map((s) => ({
        state_code: s.state_code,
        state: s.state,
        zone: s.zone,
        facilitiesPer100k: s.facilities_per_100k ?? 0,
        insurancePct: s.insurance_coverage_pct_q3_2026 ?? 0,
        pop: s.population_2023,
        drugsPct: s.nhfs_2025_essential_drugs_pct,
      }));
  }, [filteredStates]);

  // Sorted table rows (blanks always sort last)
  const sortedStates = useMemo(() => {
    const arr = [...filteredStates];
    arr.sort((a, b) => {
      if (sortKey === "state") {
        return sortDir === "asc"
          ? a.state.localeCompare(b.state)
          : b.state.localeCompare(a.state);
      }
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va === null && vb === null) return a.state.localeCompare(b.state);
      if (va === null) return 1;
      if (vb === null) return -1;
      return sortDir === "asc" ? va - vb : vb - va;
    });
    return arr;
  }, [filteredStates, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir(key === "state" ? "asc" : "desc");
    }
  }

  function sortIndicator(key: SortKey) {
    if (sortKey !== key) return "";
    return sortDir === "desc" ? " ↓" : " ↑";
  }

  return (
    <div className="space-y-6">
      {/* Live Zone Filter Bar */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
              Geopolitical Zone Filter · Live Recalculation
            </p>
            <p className="text-xs text-[var(--cg-text-muted)] mt-0.5">
              Showing{" "}
              <span className="font-mono-data font-semibold text-[var(--cg-text)]">
                {kpis.stateCount}
              </span>{" "}
              {kpis.stateCount === 37 ? "states & FCT (All Nigeria)" : `states in ${selectedZone}`} ·
              2023 Population Baseline:{" "}
              <span className="font-mono-data font-semibold text-[var(--cg-text)]">
                {fmtInt(kpis.pop)}
              </span>
            </p>
            <p className="text-[11px] text-[var(--cg-text-muted)] mt-1">
              Complete data only: every figure on this page is published for all 37 states.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by geopolitical zone">
            {ZONES.map((z) => {
              const active = selectedZone === z;
              return (
                <button
                  key={z}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className={`min-h-[44px] px-3 py-1.5 text-xs font-medium rounded-[2px] border transition-colors ${
                    active
                      ? "bg-[var(--cg-accent)] text-white dark:text-[#161616] border-[var(--cg-accent)] font-semibold"
                      : "bg-[var(--cg-surface)] text-[var(--cg-text)] border-[var(--cg-border-strong)] hover:border-[var(--cg-accent)]"
                  }`}
                >
                  {z === "ALL" ? "All Nigeria (37)" : z}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4 Live Headline KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
              Facilities (FMOH NHFR base)
            </span>
            <span className="font-mono-data text-[11px] px-1.5 py-0.5 border border-[var(--cg-border)] text-[var(--cg-text-muted)]">
              2026
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-mono-data font-semibold text-[var(--cg-text)]">
            {fmtInt(kpis.fac)}
          </p>
          <p className="mt-1 text-xs text-[var(--cg-text-muted)]">
            {selectedZone === "ALL"
              ? `${summary.headlines.who_located_pct}% geolocated (${fmtInt(summary.headlines.who_unlocated_facilities)} FMOH NHFR flagged w/o coords)`
              : `${fmtInt(kpis.prim)} Primary facilities in ${selectedZone}`}
          </p>
        </div>

        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
              Insurance Enrolment
            </span>
            <span className="font-mono-data text-[11px] px-1.5 py-0.5 border border-[var(--cg-border)] text-[var(--cg-text-muted)]">
              Q3 2026
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-mono-data font-semibold text-[var(--cg-accent)]">
            {fmtPct(kpis.insPct)}
          </p>
          <p className="mt-1 text-xs text-[var(--cg-text-muted)]">
            <span className="font-mono-data text-[var(--cg-text)]">{fmtInt(kpis.ins26)}</span> enrolled ·{" "}
            <span className="font-mono-data">{fmtPopCompact(kpis.uninsured)}</span> uninsured vs 2023 pop.
          </p>
        </div>

        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
              Facility Density
            </span>
            <span className="font-mono-data text-[11px] px-1.5 py-0.5 border border-[var(--cg-border)] text-[var(--cg-text-muted)]">
              2026 / 2023 Pop
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-mono-data font-semibold text-[var(--cg-text)]">
            {fmtDec(kpis.facPer100k)}{" "}
            <span className="text-sm font-normal text-[var(--cg-text-muted)]">/ 100k</span>
          </p>
          <p className="mt-1 text-xs text-[var(--cg-text-muted)]">
            <span className="font-mono-data text-[var(--cg-text)]">
              {fmtInt(kpis.peoplePerPrimary)}
            </span>{" "}
            people per located Primary facility
          </p>
        </div>

        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
              Essential Drugs Availability
            </span>
            <span className="font-mono-data text-[11px] px-1.5 py-0.5 border border-[var(--cg-border)] text-[var(--cg-text-muted)]">
              NHFS 2025
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-mono-data font-semibold text-[var(--cg-text)]">
            {fmtPct(kpis.avgDrugs)}
          </p>
          <p className="mt-1 text-xs text-[var(--cg-text-muted)]">
            {selectedZone === "ALL"
              ? "Official FMOH/NBS NHFS 2025 national average across surveyed facilities"
              : `Unweighted state average across ${selectedZone} (NHFS 2025)`}
          </p>
        </div>
      </section>

      {/* Two Journalism Charts side by side on desktop */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Insurance Coverage vs Out-of-Pocket Spending */}
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--cg-text)]">
                Insurance Coverage vs. Out-of-Pocket Spending
              </h2>
              <p className="text-xs text-[var(--cg-text-muted)]">
                Q3 2026 insurance coverage % (y) vs. annual household out-of-pocket spending per person, 2025–26 Mini DHS (x). Click any dot to inspect state.
              </p>
            </div>
            <span className="font-mono-data text-[11px] text-[var(--cg-text-muted)]">
              JAR Q3 2026 × Mini DHS 2025–26
            </span>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
                <CartesianGrid strokeDasharray="2 2" stroke={gridColor} />
                <XAxis
                  type="number"
                  dataKey="oopPerPerson"
                  name="OOP per person"
                  tick={{ fill: axisColor, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' }}
                  tickFormatter={(v: number) => `₦${Math.round(v / 1000)}k`}
                  stroke={gridColor}
                  label={{
                    value: "Out-of-Pocket Spending per Person (2025–26)",
                    position: "insideBottom",
                    offset: -12,
                    fill: axisColor,
                    fontSize: 11,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="insurancePct"
                  name="Insurance Coverage %"
                  tick={{ fill: axisColor, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' }}
                  tickFormatter={(v: number) => `${v}%`}
                  stroke={gridColor}
                />
                <ZAxis type="number" dataKey="pop" range={[45, 220]} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3", stroke: axisColor }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const d = payload[0].payload as {
                      state: string;
                      zone: string;
                      oopPerPerson: number;
                      insurancePct: number;
                      pop: number;
                    };
                    return (
                      <div style={tooltipStyle} className="p-2.5 space-y-1">
                        <p className="font-semibold text-xs">
                          {d.state}{" "}
                          <span className="font-normal opacity-75">({d.zone})</span>
                        </p>
                        <p className="font-mono-data text-[11px]">
                          Insurance (Q3 2026): <strong>{fmtPct(d.insurancePct)}</strong>
                        </p>
                        <p className="font-mono-data text-[11px]">
                          Out-of-Pocket / Person (2025–26): <strong>{fmtNairaPerPerson(d.oopPerPerson)}</strong>
                        </p>
                        <p className="font-mono-data text-[11px]">
                          Pop. (2023 Proj.): {fmtPopCompact(d.pop)}
                        </p>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={oopInsuranceData}
                  fill={accentSecondary}
                  fillOpacity={0.82}
                  stroke={isDark ? "#F4F4F4" : "#161616"}
                  strokeWidth={0.75}
                  cursor="pointer"
                  onClick={(node) => {
                    const sc = (node as { payload?: { state_code?: string } })?.payload?.state_code;
                    if (sc) onSelectState(sc);
                  }}
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-[var(--cg-text-muted)]">
            Dot area scales with 2023 projected state population. All 37 states have published figures for both measures.
          </p>
        </div>

        {/* Chart 2: Insurance Coverage % (Q3 2026) vs Facilities per 100k (2026) */}
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--cg-text)]">
                Access vs. Insurance Gap (Q3 2026)
              </h2>
              <p className="text-xs text-[var(--cg-text-muted)]">
                Located facilities per 100,000 people (x) vs. Q3 2026 insurance coverage % (y). Click any dot to inspect state.
              </p>
            </div>
            <span className="font-mono-data text-[11px] text-[var(--cg-text-muted)]">
              FMOH NHFR 2026 × JAR Q3 2026
            </span>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
                <CartesianGrid strokeDasharray="2 2" stroke={gridColor} />
                <XAxis
                  type="number"
                  dataKey="facilitiesPer100k"
                  name="Facilities / 100k"
                  tick={{ fill: axisColor, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' }}
                  stroke={gridColor}
                  label={{
                    value: "Located Facilities per 100k (2026)",
                    position: "insideBottom",
                    offset: -12,
                    fill: axisColor,
                    fontSize: 11,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="insurancePct"
                  name="Insurance Coverage %"
                  tick={{ fill: axisColor, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' }}
                  tickFormatter={(v: number) => `${v}%`}
                  stroke={gridColor}
                />
                <ZAxis type="number" dataKey="pop" range={[45, 220]} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3", stroke: axisColor }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const d = payload[0].payload as {
                      state: string;
                      zone: string;
                      facilitiesPer100k: number;
                      insurancePct: number;
                      pop: number;
                      drugsPct: number | null;
                    };
                    return (
                      <div style={tooltipStyle} className="p-2.5 space-y-1">
                        <p className="font-semibold text-xs">
                          {d.state}{" "}
                          <span className="font-normal opacity-75">({d.zone})</span>
                        </p>
                        <p className="font-mono-data text-[11px]">
                          Insurance (Q3 2026): <strong>{fmtPct(d.insurancePct)}</strong>
                        </p>
                        <p className="font-mono-data text-[11px]">
                          Facilities / 100k (2026): <strong>{fmtDec(d.facilitiesPer100k)}</strong>
                        </p>
                        <p className="font-mono-data text-[11px]">
                          Essential Drugs (NHFS 2025): <strong>{fmtPct(d.drugsPct)}</strong>
                        </p>
                        <p className="font-mono-data text-[11px]">
                          Pop. (2023 Proj.): {fmtPopCompact(d.pop)}
                        </p>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={scatterData}
                  fill={accentPrimary}
                  fillOpacity={0.82}
                  stroke={isDark ? "#F4F4F4" : "#161616"}
                  strokeWidth={0.75}
                  cursor="pointer"
                  onClick={(node) => {
                    const sc = (node as { payload?: { state_code?: string } })?.payload?.state_code;
                    if (sc) onSelectState(sc);
                  }}
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-[var(--cg-text-muted)]">
            Dot area scales with 2023 projected state population. All 37 states have published figures for both measures.
          </p>
        </div>
      </section>

      {/* Sortable State Ranking Table */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px]">
        <div className="p-4 border-b border-[var(--cg-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--cg-text)]">
              State Ranking Table ({sortedStates.length}{" "}
              {sortedStates.length === 37 ? "States & FCT" : "States"})
            </h2>
            <p className="text-xs text-[var(--cg-text-muted)]">
              Click any column header to sort. Click a state name to open its full State Profile. Every column is published for all 37 states.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="border-b border-[var(--cg-border)] bg-[var(--cg-surface-alt)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("state")}
                    className="min-h-[44px] text-left hover:text-[var(--cg-text)]"
                  >
                    State{sortIndicator("state")}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("population_2023")}
                    className="min-h-[44px] hover:text-[var(--cg-text)]"
                  >
                    Pop. (2023){sortIndicator("population_2023")}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("facilities_total")}
                    className="min-h-[44px] hover:text-[var(--cg-text)]"
                  >
                    Facilities (2026){sortIndicator("facilities_total")}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("facilities_per_100k")}
                    className="min-h-[44px] hover:text-[var(--cg-text)]"
                  >
                    Fac. / 100k (2026){sortIndicator("facilities_per_100k")}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("insurance_coverage_pct_q3_2026")}
                    className="min-h-[44px] hover:text-[var(--cg-text)]"
                  >
                    Insurance % (Q3 2026){sortIndicator("insurance_coverage_pct_q3_2026")}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("nhfs_2025_essential_drugs_pct")}
                    className="min-h-[44px] hover:text-[var(--cg-text)]"
                  >
                    Drugs Ready % (2025){sortIndicator("nhfs_2025_essential_drugs_pct")}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("oop_total_per_capita_2025_26_naira")}
                    className="min-h-[44px] hover:text-[var(--cg-text)]"
                  >
                    OOP / Person (2025–26){sortIndicator("oop_total_per_capita_2025_26_naira")}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("vacc_fully_basic_2025_pct")}
                    className="min-h-[44px] hover:text-[var(--cg-text)]"
                  >
                    Fully Vaccinated % (2025–26){sortIndicator("vacc_fully_basic_2025_pct")}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cg-border)] text-xs">
              {sortedStates.map((s) => (
                <tr
                  key={s.state_code}
                  className="hover:bg-[var(--cg-surface-alt)] transition-colors"
                >
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => onSelectState(s.state_code)}
                      className="inline-flex items-center min-h-[44px] text-left font-semibold text-[var(--cg-accent)] hover:underline"
                    >
                      {s.state}
                    </button>
                    <span className="block text-[11px] text-[var(--cg-text-muted)]">{s.zone}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-data">
                    {fmtPopCompact(s.population_2023)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-data">
                    {fmtInt(s.facilities_total)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-data">
                    {fmtDec(s.facilities_per_100k)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-data font-medium">
                    {fmtPct(s.insurance_coverage_pct_q3_2026)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-data">
                    {fmtPct(s.nhfs_2025_essential_drugs_pct)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-data">
                    {fmtNairaPerPerson(s.oop_total_per_capita_2025_26_naira)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-data">
                    {fmtPct(s.vacc_fully_basic_2025_pct)}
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
