import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StateRecord, ThemeMode } from "../types";
import {
  fmtDec,
  fmtInt,
  fmtNairaCompact,
  fmtNairaPerPerson,
  fmtPct,
} from "../utils/format";

interface Props {
  states: StateRecord[];
  selectedStateCode: string;
  theme: ThemeMode;
  onChangeState: (code: string) => void;
  onOpenMapForState: (code: string) => void;
}

export function StateProfile({
  states,
  selectedStateCode,
  theme,
  onChangeState,
  onOpenMapForState,
}: Props) {
  const isDark = theme === "dark";
  const gridColor = isDark ? "#393939" : "#E0E0E0";
  const axisColor = isDark ? "#C6C6C6" : "#525252";
  const accentPrimary = isDark ? "#08BDBA" : "#007D79";
  const accentMuted = isDark ? "#525252" : "#D4D4D4";
  const tooltipStyle = {
    backgroundColor: isDark ? "#262626" : "#FFFFFF",
    border: `1px solid ${isDark ? "#525252" : "#C6C6C6"}`,
    borderRadius: "2px",
    color: isDark ? "#F4F4F4" : "#000000",
    fontSize: "12px",
    fontFamily: '"IBM Plex Sans", sans-serif',
  };

  const st = useMemo(
    () => states.find((s) => s.state_code === selectedStateCode) ?? states[0],
    [states, selectedStateCode]
  );

  if (!st) return null;

  const insurancePieData = [
    { name: "Enrolled (Q3 2026)", value: st.insurance_enrolled_q3_2026 ?? 0 },
    { name: "Uninsured vs 2023 Pop.", value: st.uninsured_people_q3_2026_vs_2023_pop ?? 0 },
  ];

  const levelBarData = [
    { level: "Primary", count: st.facilities_primary },
    { level: "Secondary", count: st.facilities_secondary },
    { level: "Tertiary", count: st.facilities_tertiary },
    { level: "Unclassified", count: st.facilities_missing_level },
  ];

  const readinessBars = [
    { label: "Essential Drugs Available (NHFS 2023)", value: st.nhfs_2023_essential_drugs_pct },
    { label: "Basic Medical Equipment (NHFS 2023)", value: st.nhfs_2023_basic_equipment_pct },
    { label: "Antenatal Care Services (NHFS 2023)", value: st.nhfs_2023_anc_services_pct },
  ];

  return (
    <div className="space-y-6">
      {/* State Selector Header */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="font-mono-data text-[11px] uppercase tracking-wider text-[var(--cg-accent)]">
            {st.state_code} · {st.zone}
          </span>
          <h2 className="text-2xl font-bold text-[var(--cg-text)] mt-0.5">{st.state}</h2>
          <p className="text-xs text-[var(--cg-text-muted)]">
            2023 Projected Population:{" "}
            <span className="font-mono-data font-semibold text-[var(--cg-text)]">
              {fmtInt(st.population_2023)}
            </span>{" "}
            (NBS Demographic Bulletin 2023)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="state-profile-select" className="sr-only">
            Select a state
          </label>
          <select
            id="state-profile-select"
            value={st.state_code}
            onChange={(e) => onChangeState(e.target.value)}
            className="min-h-[44px] px-3 py-2 text-sm rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)]"
          >
            {states.map((s) => (
              <option key={s.state_code} value={s.state_code}>
                {s.state} ({s.zone})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onOpenMapForState(st.state_code)}
            className="min-h-[44px] px-3.5 py-2 rounded-[2px] bg-[var(--cg-accent)] text-white dark:text-[#161616] text-xs font-semibold hover:opacity-90"
          >
            Inspect on Nigeria Map
          </button>
        </div>
      </section>

      {/* Top KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
            Located Facilities (2026)
          </p>
          <p className="mt-1.5 text-2xl font-mono-data font-semibold text-[var(--cg-text)]">
            {fmtInt(st.facilities_total)}
          </p>
          <p className="mt-1 text-xs font-mono-data text-[var(--cg-text-muted)]">
            {fmtDec(st.facilities_per_100k)} / 100k · {fmtInt(st.people_per_facility)} people/fac
          </p>
        </div>

        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
            Insurance Coverage (Q3 2026)
          </p>
          <p className="mt-1.5 text-2xl font-mono-data font-semibold text-[var(--cg-accent)]">
            {fmtPct(st.insurance_coverage_pct_q3_2026)}
          </p>
          <p className="mt-1 text-xs font-mono-data text-[var(--cg-text-muted)]">
            {fmtInt(st.insurance_enrolled_q3_2026)} enrolled · {fmtInt(st.uninsured_people_q3_2026_vs_2023_pop)} uninsured
          </p>
        </div>

        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
            Approved Budget (2026)
          </p>
          <p className="mt-1.5 text-2xl font-mono-data font-semibold text-[var(--cg-text)]">
            {fmtNairaCompact(st.approved_budget_2026_naira)}
          </p>
          <p className="mt-1 text-xs font-mono-data text-[var(--cg-text-muted)]">
            {fmtNairaPerPerson(st.budget_2026_per_person_naira)} / person
          </p>
        </div>

        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
            H1 Actual Spending (2026)
          </p>
          <p className="mt-1.5 text-2xl font-mono-data font-semibold text-[var(--cg-text)]">
            {fmtNairaCompact(st.spending_h1_2026_naira)}
          </p>
          <p className="mt-1 text-xs font-mono-data text-[var(--cg-text-muted)]">
            {fmtNairaPerPerson(st.spending_h1_2026_per_person_naira)}/p · Exec: {fmtPct(st.h1_2026_execution_pct)}
          </p>
        </div>
      </section>

      {/* Visuals Row: Insurance Donut + Facility Level Bar Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex items-baseline justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--cg-text)]">
                Health Insurance Coverage vs. Uninsured Gap (Q3 2026)
              </h3>
              <p className="text-xs text-[var(--cg-text-muted)]">
                JAR 2026 Fig. 175 enrolment against NBS 2023 population baseline
              </p>
            </div>
            <span className="font-mono-data text-xs font-semibold text-[var(--cg-accent)]">
              {fmtPct(st.insurance_coverage_pct_q3_2026)}
            </span>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={insurancePieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={90}
                  stroke={isDark ? "#262626" : "#FFFFFF"}
                  strokeWidth={2}
                >
                  <Cell fill={accentPrimary} />
                  <Cell fill={accentMuted} />
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: unknown) => fmtInt(Number(v))}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-5 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 inline-block" style={{ backgroundColor: accentPrimary }} />
              Enrolled (Q3 2026):{" "}
              <strong className="font-mono-data">{fmtInt(st.insurance_enrolled_q3_2026)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 inline-block" style={{ backgroundColor: accentMuted }} />
              Uninsured:{" "}
              <strong className="font-mono-data">
                {fmtInt(st.uninsured_people_q3_2026_vs_2023_pop)}
              </strong>
            </span>
          </div>
        </div>

        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
          <div className="flex items-baseline justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--cg-text)]">
                Located Facility Composition by Level (WHO RDHUB 2026)
              </h3>
              <p className="text-xs text-[var(--cg-text-muted)]">
                Ownership tags: Public ({fmtInt(st.ownership_public)}), Private ({fmtInt(st.ownership_private)}), FBO ({fmtInt(st.ownership_faith_based)}), NGO ({fmtInt(st.ownership_ngo)}), Unknown ({fmtInt(st.ownership_unknown)})
              </p>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={levelBarData} margin={{ top: 12, right: 12, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="2 2" stroke={gridColor} vertical={false} />
                <XAxis dataKey="level" tick={{ fill: axisColor, fontSize: 11 }} stroke={gridColor} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' }}
                  stroke={gridColor}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: unknown) => [fmtInt(Number(v)), "Facilities (2026)"]}
                />
                <Bar dataKey="count" fill={accentPrimary} radius={[1, 1, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-[var(--cg-text-muted)]">
            Valid coordinates: <span className="font-mono-data">{fmtInt(st.valid_coordinates)}</span> ({fmtPct(st.valid_coordinate_pct)}) · Missing type: <span className="font-mono-data">{fmtInt(st.missing_type)}</span> · Missing operating status: <span className="font-mono-data">{fmtInt(st.missing_operating_status)}</span>
          </p>
        </div>
      </section>

      {/* NHFS 2023 Facility Readiness Section */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--cg-text)]">
              Facility Readiness Indicators — {st.state} (NHFS 2023)
            </h3>
            <p className="text-xs text-[var(--cg-text-muted)]">
              Official NBS / FMOH National Health Facility Survey 2023 state summary tables. Facility presence does not guarantee readiness.
            </p>
          </div>
          <span className="font-mono-data text-[11px] text-[var(--cg-text-muted)]">
            Year: {st.readiness_2023_year ?? "2023"}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {readinessBars.map((item) => (
            <div
              key={item.label}
              className="p-3 bg-[var(--cg-surface-alt)] border border-[var(--cg-border)] rounded-[2px]"
            >
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-[var(--cg-text-muted)]">{item.label}</span>
                <span className="font-mono-data font-semibold text-[var(--cg-text)]">
                  {fmtPct(item.value)}
                </span>
              </div>
              <div className="w-full h-2 bg-[var(--cg-border)]">
                <div
                  className="h-full bg-[var(--cg-accent)]"
                  style={{ width: `${Math.min(100, Math.max(0, item.value ?? 0))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Multi-Year Financing & Coverage Ledger */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px]">
        <div className="p-4 border-b border-[var(--cg-border)]">
          <h3 className="text-sm font-semibold text-[var(--cg-text)]">
            Multi-Year Health Financing &amp; Coverage Ledger — {st.state}
          </h3>
          <p className="text-xs text-[var(--cg-text-muted)]">
            Every metric lists its exact published year and source reference. Unreported values remain blank (—), never zero.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[640px]">
            <thead>
              <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
                <th className="py-2.5 px-4">Indicator</th>
                <th className="py-2.5 px-3">Year / Period</th>
                <th className="py-2.5 px-3 text-right">Published Value</th>
                <th className="py-2.5 px-4">Source Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cg-border)]">
              <tr>
                <td className="py-2.5 px-4 font-medium">Approved State Health Budget</td>
                <td className="py-2.5 px-3 font-mono-data">{st.budget_2026_year ?? "2026"}</td>
                <td className="py-2.5 px-3 text-right font-mono-data font-semibold">
                  {fmtNairaCompact(st.approved_budget_2026_naira)}
                </td>
                <td className="py-2.5 px-4 text-[var(--cg-text-muted)]">
                  {st.budget_2026_source
                    ? `${st.budget_2026_source} · ${st.budget_2026_source_page ?? ""}`
                    : "Not published in BudgIT Nov 2026 or official state 2026 total health table"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">H1 Actual Health Spending</td>
                <td className="py-2.5 px-3 font-mono-data">{st.spending_h1_2026_year ?? "H1 2026"}</td>
                <td className="py-2.5 px-3 text-right font-mono-data font-semibold">
                  {fmtNairaCompact(st.spending_h1_2026_naira)}
                </td>
                <td className="py-2.5 px-4 text-[var(--cg-text-muted)]">
                  {st.spending_h1_2026_source_page
                    ? `BudgIT Subnational Report (Nov 2026) · ${st.spending_h1_2026_source_page}`
                    : "No H1 2026 BIR published as of Dec 2026"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">Approved State Health Budget (Prior Year)</td>
                <td className="py-2.5 px-3 font-mono-data">2025</td>
                <td className="py-2.5 px-3 text-right font-mono-data">
                  {fmtNairaCompact(st.approved_budget_2025_naira)}
                </td>
                <td className="py-2.5 px-4 text-[var(--cg-text-muted)]">
                  BudgIT Subnational Report (Nov 2026) · PDF p. 25 (Table 5)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">H1 Actual Health Spending (Prior Year)</td>
                <td className="py-2.5 px-3 font-mono-data">H1 2025</td>
                <td className="py-2.5 px-3 text-right font-mono-data">
                  {fmtNairaCompact(st.spending_h1_2025_naira)}
                </td>
                <td className="py-2.5 px-4 text-[var(--cg-text-muted)]">
                  BudgIT Subnational Report (Nov 2026) · PDF p. 26 (Table 5)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">Health Insurance Enrolment</td>
                <td className="py-2.5 px-3 font-mono-data">{st.insurance_2026_year ?? "Q3 2026"}</td>
                <td className="py-2.5 px-3 text-right font-mono-data font-semibold">
                  {fmtInt(st.insurance_enrolled_q3_2026)} ({fmtPct(st.insurance_coverage_pct_q3_2026)})
                </td>
                <td className="py-2.5 px-4 text-[var(--cg-text-muted)]">
                  JAR 2026 Statistical Book · {st.insurance_2026_source_page ?? "PDF p. 289 (Fig. 175)"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium">Health Insurance Enrolment (Prior Year)</td>
                <td className="py-2.5 px-3 font-mono-data">Q3 2025</td>
                <td className="py-2.5 px-3 text-right font-mono-data">
                  {fmtInt(st.insurance_enrolled_q3_2025)}
                </td>
                <td className="py-2.5 px-4 text-[var(--cg-text-muted)]">
                  NHIA Q3 2025 Enrolment Coverage Table (Slide 6)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
