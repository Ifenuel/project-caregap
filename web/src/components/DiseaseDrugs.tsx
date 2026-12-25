import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DiseaseDrugRow, StateRecord, ThemeMode } from "../types";
import { fmtInt, fmtPct, fmtPopCompact } from "../utils/format";

interface Props {
  states: StateRecord[];
  rows: DiseaseDrugRow[];
  theme: ThemeMode;
  onSelectState: (stateCode: string) => void;
}

interface ChartRow {
  state: string;
  value: number;
  extra?: number;
  extra2?: number;
  affected?: string;
}

interface IndicatorCheck {
  label: string;
  group: string;
  getExisting?: (s: StateRecord) => number | null;
  getRow?: (r: DiseaseDrugRow) => number | null;
}

const INDICATOR_CHECKS: IndicatorCheck[] = [
  { label: "Approved 2026 health budget", group: "Money", getExisting: (s) => s.approved_budget_2026_naira },
  { label: "H1 2026 health spending", group: "Money", getExisting: (s) => s.spending_h1_2026_naira },
  { label: "Health insurance enrolments, Q3 2026", group: "Money", getExisting: (s) => s.insurance_enrolled_q3_2026 },
  { label: "Health facilities on the register", group: "Facilities", getExisting: (s) => s.facilities_total },
  { label: "Doctors in post, 2026", group: "Workforce", getExisting: (s) => s.doctors_in_post_2026 },
  { label: "Essential drugs available, 2025", group: "Medicines", getExisting: (s) => s.nhfs_2025_essential_drugs_pct },
  { label: "Oxytocin available, 2025", group: "Medicines", getExisting: (s) => s.nhfs_2025_oxytocin_total_pct },
  { label: "ANC services available, 2025", group: "Readiness", getExisting: (s) => s.nhfs_2025_anc_services_pct },
  { label: "Skilled birth attendance with CHEWs, 2025", group: "Readiness", getExisting: (s) => s.nhfs_2025_sba_including_chew_total_pct },
  { label: "Basic equipment available, 2025", group: "Readiness", getExisting: (s) => s.nhfs_2025_basic_equipment_pct },
  { label: "Out-of-pocket health spending per person, 2025-26", group: "Money", getExisting: (s) => s.oop_total_per_capita_2025_26_naira },
  { label: "Children fully vaccinated, 2025", group: "Immunisation", getExisting: (s) => s.vacc_fully_basic_2025_pct },
  { label: "People living with HIV, 2025", group: "Diseases", getRow: (r) => r.hiv_plhiv_2025 },
  { label: "New HIV infections, 2025", group: "Diseases", getRow: (r) => r.hiv_new_infections_2025 },
  { label: "Measles suspected cases, Jan-Oct 2026", group: "Diseases", getRow: (r) => r.measles_suspected_2026_oct },
  { label: "Measles confirmed cases, Jan-Oct 2026", group: "Diseases", getRow: (r) => r.measles_confirmed_2026_oct },
  { label: "Lassa fever confirmed cases, Week 50 2026", group: "Diseases", getRow: (r) => r.lassa_confirmed_2026_w50 },
  { label: "Children stunted, 2025-26", group: "Nutrition", getRow: (r) => r.stunting_2025_pct },
  { label: "Children wasted, 2025-26", group: "Nutrition", getRow: (r) => r.wasting_2025_pct },
  { label: "Children overweight, 2025-26", group: "Nutrition", getRow: (r) => r.overweight_2025_pct },
  { label: "Under-five mortality, 2024", group: "Child survival", getRow: (r) => r.under5_mortality_2024_per_1000 },
  { label: "Neonatal mortality, 2024", group: "Child survival", getRow: (r) => r.neonatal_mortality_2024_per_1000 },
  { label: "Facilities with magnesium sulphate, 2025", group: "Medicines", getRow: (r) => r.nhfs_2025_mgso4_total_pct },
  { label: "Facilities with a working bag and mask, 2025", group: "Medicines", getRow: (r) => r.nhfs_2025_bag_mask_total_pct },
  { label: "Facilities with basic delivery equipment, 2025", group: "Medicines", getRow: (r) => r.nhfs_2025_delivery_equipment_total_pct },
  { label: "Facilities with LLINs or vouchers, 2025", group: "Medicines", getRow: (r) => r.nhfs_2025_llin_total_pct },
];

const MEDICINES_NATIONAL = [
  { item: "Oxytocin", value: 40.4, note: "Given to stop bleeding after birth" },
  { item: "Essential drugs", value: 37.4, note: "All basic drugs on the list" },
  { item: "Magnesium sulphate", value: 29.9, note: "Treats dangerous blood pressure in pregnancy" },
  { item: "Basic delivery equipment", value: 28.0, note: "Basic items needed for a safe birth" },
  { item: "LLIN or voucher", value: 26.5, note: "Mosquito nets or vouchers to collect one" },
  { item: "Working bag and mask", value: 24.3, note: "Helps a newborn baby breathe" },
];

const NATIONAL = {
  plhiv: 1985284,
  newHiv: 63569,
  measlesSuspected: 11506,
  measlesConfirmed: 8000,
  lassaConfirmed: 1294,
  lassaDeaths: 288,
  stunting: 40.7,
  bagMask: 24.3,
  mgso4: 29.9,
};

export function DiseaseDrugs({ states, rows, theme, onSelectState }: Props) {
  const [selectedCode, setSelectedCode] = useState<string>("NG-LA");
  const isDark = theme === "dark";
  const gridColor = isDark ? "#393939" : "#E0E0E0";
  const axisColor = isDark ? "#C6C6C6" : "#525252";
  const teal = isDark ? "#08BDBA" : "#007D79";
  const tealSoft = isDark ? "#2FA9A5" : "#4D9B98";
  const orange = isDark ? "#FF832B" : "#EB6200";
  const red = isDark ? "#FA4D56" : "#DA1E28";
  const purple = isDark ? "#A56EFF" : "#8A3FFC";
  const blue = isDark ? "#78A9FF" : "#0F62FE";
  const tooltipStyle = {
    backgroundColor: isDark ? "#262626" : "#FFFFFF",
    border: `1px solid ${isDark ? "#525252" : "#C6C6C6"}`,
    borderRadius: "2px",
    color: isDark ? "#F4F4F4" : "#000000",
    fontSize: "12px",
    fontFamily: '"IBM Plex Sans", sans-serif',
  };

  const hivData: ChartRow[] = useMemo(
    () =>
      [...rows]
        .filter((r) => r.hiv_plhiv_2025 !== null)
        .sort((a, b) => (b.hiv_plhiv_2025 ?? 0) - (a.hiv_plhiv_2025 ?? 0))
        .slice(0, 10)
        .map((r) => ({
          state: r.state,
          value: r.hiv_plhiv_2025 ?? 0,
          extra: r.hiv_new_infections_2025 ?? 0,
        })),
    [rows]
  );

  const measlesData: ChartRow[] = useMemo(
    () =>
      [...rows]
        .filter((r) => r.measles_confirmed_2026_oct !== null)
        .sort((a, b) => (b.measles_confirmed_2026_oct ?? 0) - (a.measles_confirmed_2026_oct ?? 0))
        .slice(0, 10)
        .map((r) => ({
          state: r.state,
          value: r.measles_confirmed_2026_oct ?? 0,
          extra: r.measles_suspected_2026_oct ?? 0,
        })),
    [rows]
  );

  const lassaData: ChartRow[] = useMemo(
    () =>
      [...rows]
        .filter((r) => (r.lassa_confirmed_2026_w50 ?? 0) > 0)
        .sort((a, b) => (b.lassa_confirmed_2026_w50 ?? 0) - (a.lassa_confirmed_2026_w50 ?? 0))
        .slice(0, 10)
        .map((r) => ({
          state: r.state,
          value: r.lassa_confirmed_2026_w50 ?? 0,
          extra: r.lassa_deaths_2026_w50 ?? 0,
        })),
    [rows]
  );

  const stuntingData: ChartRow[] = useMemo(
    () =>
      [...rows]
        .filter((r) => r.stunting_2025_pct !== null)
        .sort((a, b) => (b.stunting_2025_pct ?? 0) - (a.stunting_2025_pct ?? 0))
        .slice(0, 10)
        .map((r) => ({
          state: r.state,
          value: r.stunting_2025_pct ?? 0,
          extra: r.wasting_2025_pct ?? 0,
        })),
    [rows]
  );

  const u5Data: ChartRow[] = useMemo(
    () =>
      [...rows]
        .filter((r) => r.under5_mortality_2024_per_1000 !== null)
        .sort((a, b) => (b.under5_mortality_2024_per_1000 ?? 0) - (a.under5_mortality_2024_per_1000 ?? 0))
        .slice(0, 10)
        .map((r) => ({
          state: r.state,
          value: r.under5_mortality_2024_per_1000 ?? 0,
          extra: r.neonatal_mortality_2024_per_1000 ?? 0,
        })),
    [rows]
  );

  const gapData = useMemo(() => {
    const byCode = new Map(rows.map((r) => [r.state_code, r]));
    const checks = INDICATOR_CHECKS.map((ind) => {
      const missing: string[] = [];
      for (const s of states) {
        const val = ind.getExisting ? ind.getExisting(s) : ind.getRow ? ind.getRow(byCode.get(s.state_code) ?? ({} as DiseaseDrugRow)) : null;
        if (val === null || val === undefined || Number.isNaN(val)) {
          missing.push(s.state);
        }
      }
      return { ...ind, missing };
    });
    const statesWithGaps = states
      .map((s) => {
        const missing = checks
          .filter((ind) => ind.missing.includes(s.state))
          .map((ind) => ind.label);
        return { state: s.state, state_code: s.state_code, missing };
      })
      .filter((x) => x.missing.length > 0)
      .sort((a, b) => b.missing.length - a.missing.length);
    return {
      total: checks.length,
      completeIndicators: checks.filter((c) => c.missing.length === 0).length,
      gaps: checks.filter((c) => c.missing.length > 0).sort((a, b) => b.missing.length - a.missing.length),
      statesWithGaps,
    };
  }, [states, rows]);

  const selected = useMemo(() => {
    const row = rows.find((r) => r.state_code === selectedCode) ?? rows[0];
    const state = states.find((s) => s.state_code === (row?.state_code ?? selectedCode));
    return { row, state };
  }, [rows, states, selectedCode]);

  const stateOptions = useMemo(
    () => states.map((s) => ({ code: s.state_code, name: s.state })).sort((a, b) => a.name.localeCompare(b.name)),
    [states]
  );

  const valueOrDash = (v: number | null | undefined, suffix = "") =>
    v === null || v === undefined ? "Not published" : `${fmtInt(v)}${suffix}`;

  const chartTooltip = (unit: string, extraLabel: string) => ({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartRow }> }) => {
    if (!active || !payload || !payload.length) return null;
    const p = payload[0].payload;
    return (
      <div style={tooltipStyle} className="px-3 py-2 shadow-sm">
        <div className="font-semibold" style={{ marginBottom: 2 }}>{p.state}</div>
        <div>{fmtInt(p.value)} {unit}</div>
        <div style={{ color: isDark ? "#C6C6C6" : "#525252" }}>
          {extraLabel}: {fmtInt(p.extra ?? 0)}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-5 sm:p-7">
        <p className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--cg-accent)]">
          Diseases, nutrition and medicines
        </p>
        <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cg-text)]">
          What the newest state data shows
        </h2>
        <p className="mt-2 text-sm sm:text-base text-[var(--cg-text-muted)] max-w-3xl leading-relaxed">
          I put the latest official state figures for HIV, measles, Lassa fever, child nutrition,
          child survival and essential medicines on one page. Every number carries its year and
          its source, and missing values stay blank.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-[var(--cg-text-muted)]">
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">HIV: NASCP 2025</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Measles: NCDC Oct 2026</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Lassa: NCDC Week 50 2026</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Nutrition: Mini DHS 2025-26</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Child deaths: NDHS 2024</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Medicines: NHFS 2025</span>
        </div>
      </section>

      <section aria-label="Headline figures" className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5 border-t-[3px] border-t-[var(--cg-accent)]">
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtInt(NATIONAL.plhiv)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">People living with HIV</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">2025 state estimates. Highest in Akwa Ibom, Rivers and Benue.</p>
        </div>
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5 border-t-[3px] border-t-[var(--cg-accent)]">
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtInt(NATIONAL.newHiv)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">New HIV infections</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">2025. State figures add to 63,569. The report&apos;s national row prints 63,589.</p>
        </div>
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5" style={{ borderTopColor: orange }}>
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtInt(NATIONAL.measlesConfirmed)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">Confirmed measles cases</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">January to October 2026, out of {fmtInt(NATIONAL.measlesSuspected)} suspected cases.</p>
        </div>
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5" style={{ borderTopWidth: 3, borderTopColor: red }}>
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtInt(NATIONAL.lassaConfirmed)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">Confirmed Lassa fever cases</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">Epi Week 50, 2026. {fmtInt(NATIONAL.lassaDeaths)} deaths, a case fatality rate of 22.3%.</p>
        </div>
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5" style={{ borderTopWidth: 3, borderTopColor: purple }}>
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtPct(NATIONAL.stunting, 1)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">Children stunted</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">2025-26 Mini DHS. More than 4 in 10 children under five. Yobe and Zamfara are highest at 66.8%.</p>
        </div>
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5" style={{ borderTopWidth: 3, borderTopColor: blue }}>
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtPct(NATIONAL.bagMask, 1)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">Facilities with a working bag and mask</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">NHFS 2025. About 1 in 4 health facilities. {fmtPct(NATIONAL.mgso4, 1)} have magnesium sulphate.</p>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">Where HIV is concentrated</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">People living with HIV, top 10 states, 2025 estimates. Hover or tap a bar to see new infections.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hivData} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => fmtPopCompact(Number(v))} stroke={gridColor} />
                <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }} content={chartTooltip("people living with HIV", "New infections in 2025") as never} />
                <Bar dataKey="value" fill={teal} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtPopCompact(Number(v))} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">Measles is hitting the north hardest</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Confirmed measles cases, top 10 states, January to October 2026. Hover or tap for suspected cases.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={measlesData} layout="vertical" margin={{ top: 0, right: 44, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => fmtPopCompact(Number(v))} stroke={gridColor} />
                <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }} content={chartTooltip("confirmed cases", "Suspected cases Jan-Oct 2026") as never} />
                <Bar dataKey="value" fill={orange} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtInt(Number(v))} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">Lassa fever is still with us</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Confirmed cases, top 10 of 26 affected states, Epi Week 50 2026. Hover or tap for deaths.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lassaData} layout="vertical" margin={{ top: 0, right: 44, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => fmtInt(Number(v))} stroke={gridColor} />
                <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }} content={chartTooltip("confirmed cases", "Deaths among confirmed cases") as never} />
                <Bar dataKey="value" fill={red} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtInt(Number(v))} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">More than half the children in some states are stunted</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Share of children under five who are stunted, highest 10 states, 2025-26 Mini DHS. National figure is 40.7%.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stuntingData} layout="vertical" margin={{ top: 0, right: 52, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" domain={[0, 80]} tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => `${v}%`} stroke={gridColor} />
                <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }} content={chartTooltip("% stunted", "Wasting") as never} />
                <Bar dataKey="value" fill={purple} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtPct(Number(v), 1)} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">A child&apos;s chance of reaching age five still depends on the state</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Under-five deaths per 1,000 live births, highest 10 states, 2024 NDHS. Hover or tap for neonatal mortality.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={u5Data} layout="vertical" margin={{ top: 0, right: 44, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }} content={chartTooltip("deaths before age five per 1,000 live births", "Neonatal deaths per 1,000 live births") as never} />
                <Bar dataKey="value" fill={blue} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtInt(Number(v))} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">What health facilities actually have</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Share of all health facilities with each item in stock or working, Nigeria, NHFS 2025. Not one item reaches half of facilities.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={MEDICINES_NATIONAL} layout="vertical" margin={{ top: 0, right: 50, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => `${v}%`} stroke={gridColor} />
                <YAxis type="category" dataKey="item" width={118} tick={{ fontSize: 10.5, fill: axisColor }} stroke={gridColor} />
                <Tooltip
                  cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }}
                  content={(({ active, payload }: { active?: boolean; payload?: Array<{ payload: { item: string; value: number; note: string } }> }) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload;
                    return (
                      <div style={tooltipStyle} className="px-3 py-2 shadow-sm">
                        <div className="font-semibold">{p.item}</div>
                        <div>{fmtPct(p.value, 1)} of facilities</div>
                        <div style={{ color: isDark ? "#C6C6C6" : "#525252" }}>{p.note}</div>
                      </div>
                    );
                  }) as never}
                />
                <Bar dataKey="value" fill={tealSoft} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtPct(Number(v), 1)} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <h3 className="text-lg sm:text-xl font-semibold text-[var(--cg-text)]">Data completeness: what is missing from the public record</h3>
            <p className="mt-1 text-xs sm:text-sm text-[var(--cg-text-muted)] max-w-3xl">
              I checked {gapData.total} indicators across all 37 states for this page. {gapData.completeIndicators} of them are published for every state.
              The gaps below are official numbers that were not published for every state.
            </p>
          </div>
          <div className="text-xs text-[var(--cg-text-muted)] whitespace-nowrap">
            {states.length - gapData.statesWithGaps.length} of {states.length} states have all {gapData.total} indicators
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div className="space-y-4">
            {gapData.gaps.map((g) => {
              const covered = states.length - g.missing.length;
              const pct = states.length > 0 ? (covered / states.length) * 100 : 0;
              return (
                <div key={g.label}>
                  <div className="flex justify-between gap-3 text-xs sm:text-sm">
                    <span className="font-medium text-[var(--cg-text)]">{g.label}</span>
                    <span className="font-mono-data text-[var(--cg-text-muted)] whitespace-nowrap">{covered} of {states.length} states</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full bg-[var(--cg-surface-alt)] border border-[var(--cg-border)] rounded-[1px] overflow-hidden flex">
                    <div style={{ width: `${pct}%`, backgroundColor: teal }} />
                    <div style={{ width: `${100 - pct}%`, backgroundColor: orange }} />
                  </div>
                  <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text-muted)]">
                    Not published for: {g.missing.join(", ")}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="bg-[var(--cg-surface-alt)] border border-[var(--cg-border)] rounded-[2px] p-4">
            <h4 className="text-sm font-semibold text-[var(--cg-text)]">States with at least one gap</h4>
            {gapData.statesWithGaps.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--cg-text-muted)]">Every state has every indicator.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {gapData.statesWithGaps.map((s) => (
                  <li key={s.state_code} className="text-xs sm:text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCode(s.state_code);
                        document.getElementById("state-lookup")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="font-semibold text-[var(--cg-text)] underline decoration-[var(--cg-accent)] underline-offset-2"
                    >
                      {s.state}
                    </button>
                    <span className="text-[var(--cg-text-muted)]">: missing {s.missing.length} of {gapData.total} indicators</span>
                    <div className="text-[11px] text-[var(--cg-text-muted)] mt-0.5">{s.missing.join("; ")}</div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[11px] text-[var(--cg-text-muted)] leading-relaxed">
              This view counts only the indicators shown on CareGap. Other reports may publish them later.
              A blank cell here means the value was not in the official source I checked.
            </p>
          </div>
        </div>
      </section>

      <section id="state-lookup" className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h3 className="text-lg sm:text-xl font-semibold text-[var(--cg-text)]">Check your state</h3>
            <p className="mt-1 text-xs sm:text-sm text-[var(--cg-text-muted)]">Pick a state to see its latest disease, nutrition and medicine figures together.</p>
          </div>
          <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--cg-text-muted)] w-full sm:w-64">
            State
            <select
              value={selected.row?.state_code ?? selectedCode}
              onChange={(e) => setSelectedCode(e.target.value)}
              className="min-h-[44px] rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface-alt)] px-3 text-sm text-[var(--cg-text)]"
            >
              {stateOptions.map((o) => (
                <option key={o.code} value={o.code}>{o.name}</option>
              ))}
            </select>
          </label>
        </div>

        {selected.row && selected.state && (
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">{selected.state.state}</h4>
              <button
                type="button"
                onClick={() => onSelectState(selected.state!.state_code)}
                className="min-h-[44px] px-3 rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface-alt)] text-xs font-semibold text-[var(--cg-text)] hover:border-[var(--cg-accent)]"
              >
                Open full state profile
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">HIV, 2025</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{valueOrDash(selected.row.hiv_plhiv_2025)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">people living with HIV</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">{valueOrDash(selected.row.hiv_new_infections_2025)} new infections</p>
              </div>

              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">Measles, Jan-Oct 2026</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{valueOrDash(selected.row.measles_confirmed_2026_oct)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">confirmed cases</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">{valueOrDash(selected.row.measles_suspected_2026_oct)} suspected cases</p>
              </div>

              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">Lassa fever, Week 50 2026</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{valueOrDash(selected.row.lassa_confirmed_2026_w50)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">confirmed cases</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">
                  {valueOrDash(selected.row.lassa_deaths_2026_w50)} {selected.row.lassa_deaths_2026_w50 === 1 ? "death" : "deaths"}
                  {selected.row.lassa_affected_2026 === "no" ? " (no confirmed case reported in 2026)" : ""}
                </p>
              </div>

              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">Child nutrition, 2025-26</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{fmtPct(selected.row.stunting_2025_pct, 1)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">children stunted</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">Wasting {fmtPct(selected.row.wasting_2025_pct, 1)}. Overweight {fmtPct(selected.row.overweight_2025_pct, 1)}.</p>
              </div>

              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">Child survival, 2024</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{valueOrDash(selected.row.under5_mortality_2024_per_1000)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">under-five deaths per 1,000 live births</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">Neonatal: {fmtInt(selected.row.neonatal_mortality_2024_per_1000)} per 1,000</p>
              </div>

              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">Medicines in facilities, 2025</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{fmtPct(selected.row.nhfs_2025_mgso4_total_pct, 1)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">have magnesium sulphate</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">Bag and mask: {fmtPct(selected.row.nhfs_2025_bag_mask_total_pct, 1)}</p>
              </div>

              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">Delivery equipment, 2025</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{fmtPct(selected.row.nhfs_2025_delivery_equipment_total_pct, 1)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">have basic delivery equipment</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">LLIN or voucher: {fmtPct(selected.row.nhfs_2025_llin_total_pct, 1)}</p>
              </div>

              <div className="border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">State readiness, NHFS 2025</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{fmtPct(selected.state.nhfs_2025_essential_drugs_pct, 1)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">have essential drugs</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">Oxytocin: {fmtPct(selected.state.nhfs_2025_oxytocin_total_pct, 1)}</p>
              </div>
            </div>

            <div className="mt-4 border-t border-[var(--cg-border)] pt-3 text-[11px] text-[var(--cg-text-muted)] leading-relaxed space-y-1">
              <p><span className="font-semibold text-[var(--cg-text)]">HIV:</span> {selected.row.hiv_2025_source}</p>
              <p><span className="font-semibold text-[var(--cg-text)]">Measles:</span> {selected.row.measles_2026_source}</p>
              <p><span className="font-semibold text-[var(--cg-text)]">Lassa:</span> {selected.row.lassa_2026_source}</p>
              <p><span className="font-semibold text-[var(--cg-text)]">Nutrition:</span> {selected.row.nutrition_2025_source}</p>
              <p><span className="font-semibold text-[var(--cg-text)]">Child deaths:</span> {selected.row.mortality_2024_source}</p>
              <p><span className="font-semibold text-[var(--cg-text)]">Medicines:</span> {selected.row.nhfs_2025_drugs_source}</p>
            </div>
          </div>
        )}

        <p className="mt-5 text-[11px] text-[var(--cg-text-muted)] leading-relaxed">
          Notes: HIV figures are Spectrum estimates from the 2025 HIV report. Measles and Lassa counts come from NCDC
          situation reports at the dates shown. Nutrition figures are from the 2025-26 Mini DHS state file. Child
          mortality figures are 2024 NDHS state estimates. Facility medicine figures are from the NHFS 2025 report.
          Figures are rounded to the nearest whole number or one decimal place as published. Missing official values
          stay blank. I did not estimate any number.
        </p>
      </section>
    </div>
  );
}
