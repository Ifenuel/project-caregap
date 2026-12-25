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
  { label: "Households with at least one ITN, 2025", group: "Malaria", getExisting: (s) => s.malaria_hh_with_itn_2025_pct },
  { label: "Children under 5 who slept under an ITN, 2025", group: "Malaria", getExisting: (s) => s.malaria_u5_slept_itn_2025_pct },
  { label: "Malaria prevalence by RDT, 2025", group: "Malaria", getExisting: (s) => s.malaria_prevalence_rdt_2025_pct },
  { label: "Malaria prevalence by microscopy, 2025", group: "Malaria", getExisting: (s) => s.malaria_prevalence_microscopy_2025_pct },
  { label: "IPTp 3+ doses in pregnancy, 2024", group: "Malaria", getExisting: (s) => s.malaria_iptp_3plus_2024_pct },
  { label: "Under-5 fever treatment sought, 2024", group: "Malaria", getExisting: (s) => s.malaria_u5_fever_treatment_sought_2024_pct },
  { label: "Under-5 fever treated with ACT, 2024", group: "Malaria", getExisting: (s) => s.malaria_u5_fever_took_act_2024_pct },
  { label: "Cholera suspected cases, Epi Week 1-9 2025", group: "Diseases", getExisting: (s) => s.cholera_suspected_cases_2025_w09 },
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
  malariaRdt: 35.1,
  malariaMicroscopy: 15.2,
  malariaItnUse: 44.9,
  malariaItnOwnership: 53.7,
};

const CROSS_MEASURES = [
  { key: "hivRate", short: "HIV", label: "People living with HIV per 100,000", year: "2025" },
  { key: "newHivRate", short: "New HIV", label: "New HIV infections per 100,000", year: "2025" },
  { key: "measlesRate", short: "Measles", label: "Confirmed measles cases per 100,000", year: "Jan-Oct 2026" },
  { key: "lassaRate", short: "Lassa", label: "Confirmed Lassa cases per 100,000", year: "Week 50 2026" },
  { key: "stunting", short: "Stunting", label: "Children under 5 who are stunted", year: "2025-26" },
  { key: "u5", short: "Under-5 deaths", label: "Under-five deaths per 1,000 live births", year: "2024" },
  { key: "malariaRdt", short: "Malaria", label: "Malaria prevalence by RDT", year: "2025" },
] as const;

type CrossKey = (typeof CROSS_MEASURES)[number]["key"];

export function DiseaseDrugs({ states, rows, theme, onSelectState }: Props) {
  const [selectedCode, setSelectedCode] = useState<string>("NG-LA");
  const [compareA, setCompareA] = useState<string>("NG-BA");
  const [compareB, setCompareB] = useState<string>("NG-LA");
  const isDark = theme === "dark";
  const gridColor = isDark ? "#393939" : "#E0E0E0";
  const axisColor = isDark ? "#C6C6C6" : "#525252";
  const teal = isDark ? "#08BDBA" : "#007D79";
  const tealSoft = isDark ? "#2FA9A5" : "#4D9B98";
  const orange = isDark ? "#FF832B" : "#EB6200";
  const red = isDark ? "#FA4D56" : "#DA1E28";
  const purple = isDark ? "#A56EFF" : "#8A3FFC";
  const blue = isDark ? "#78A9FF" : "#0F62FE";
  const gold = isDark ? "#F1C21B" : "#8D6E00";
  const green = isDark ? "#42BE65" : "#198038";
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

  const malariaRdtData: ChartRow[] = useMemo(
    () =>
      [...states]
        .filter((s) => s.malaria_prevalence_rdt_2025_pct !== null)
        .sort((a, b) => (b.malaria_prevalence_rdt_2025_pct ?? 0) - (a.malaria_prevalence_rdt_2025_pct ?? 0))
        .slice(0, 10)
        .map((s) => ({
          state: s.state,
          value: s.malaria_prevalence_rdt_2025_pct ?? 0,
          extra: s.malaria_prevalence_microscopy_2025_pct ?? 0,
          extra2: s.malaria_u5_slept_itn_2025_pct ?? 0,
        })),
    [states]
  );

  const malariaNetData: ChartRow[] = useMemo(
    () =>
      [...states]
        .filter((s) => s.malaria_u5_slept_itn_2025_pct !== null)
        .sort((a, b) => (a.malaria_u5_slept_itn_2025_pct ?? 0) - (b.malaria_u5_slept_itn_2025_pct ?? 0))
        .slice(0, 10)
        .map((s) => ({
          state: s.state,
          value: s.malaria_u5_slept_itn_2025_pct ?? 0,
          extra: s.malaria_hh_with_itn_2025_pct ?? 0,
          extra2: s.malaria_prevalence_rdt_2025_pct ?? 0,
        })),
    [states]
  );

  const crossData = useMemo(() => {
    const rowByCode = new Map(rows.map((r) => [r.state_code, r]));
    const items = states.map((s) => {
      const r = rowByCode.get(s.state_code);
      const pop = s.population_2023;
      const per100k = (v: number | null | undefined) =>
        v === null || v === undefined || pop <= 0 ? null : (v / pop) * 100000;
      const values: Record<CrossKey, number | null> = {
        hivRate: per100k(r?.hiv_plhiv_2025),
        newHivRate: per100k(r?.hiv_new_infections_2025),
        measlesRate: per100k(r?.measles_confirmed_2026_oct),
        lassaRate: per100k(r?.lassa_confirmed_2026_w50),
        stunting: r?.stunting_2025_pct ?? null,
        u5: r?.under5_mortality_2024_per_1000 ?? null,
        malariaRdt: s.malaria_prevalence_rdt_2025_pct,
      };
      const ranks = {} as Record<CrossKey, number | null>;
      return { state_code: s.state_code, state: s.state, zone: s.zone, population: pop, row: r, stateRec: s, values, ranks };
    });
    for (const m of CROSS_MEASURES) {
      const order = items
        .filter((it) => it.values[m.key] !== null)
        .sort((a, b) => (b.values[m.key] ?? 0) - (a.values[m.key] ?? 0));
      order.forEach((it, i) => {
        it.ranks[m.key] = i + 1;
      });
    }
    const worstList = items
      .map((it) => {
        const worst = CROSS_MEASURES.filter((m) => (it.ranks[m.key] ?? 99) <= 10);
        return {
          state: it.state,
          state_code: it.state_code,
          count: worst.length,
          measures: worst.map((m) => m.short),
        };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count || a.state.localeCompare(b.state))
      .slice(0, 12);
    const byCode = new Map(items.map((it) => [it.state_code, it]));
    return { items, worstList, byCode };
  }, [states, rows]);

  const compareRows = useMemo(() => {
    const a = crossData.byCode.get(compareA);
    const b = crossData.byCode.get(compareB);
    if (!a || !b) return [];
    const aa = a;
    const bb = b;
    const rowDefs: Array<{ label: string; year: string; kind: "pct" | "int" | "rate"; get: (it: typeof aa) => number | null | undefined }> = [
      { label: "People living with HIV per 100,000", year: "2025", kind: "int", get: (it) => it.values.hivRate },
      { label: "New HIV infections per 100,000", year: "2025", kind: "int", get: (it) => it.values.newHivRate },
      { label: "Confirmed measles cases per 100,000", year: "Jan-Oct 2026", kind: "int", get: (it) => it.values.measlesRate },
      { label: "Confirmed Lassa cases per 100,000", year: "Week 50 2026", kind: "int", get: (it) => it.values.lassaRate },
      { label: "Children under 5 stunted", year: "2025-26", kind: "pct", get: (it) => it.values.stunting },
      { label: "Under-five deaths per 1,000 live births", year: "2024", kind: "int", get: (it) => it.values.u5 },
      { label: "Malaria prevalence by RDT", year: "2025", kind: "pct", get: (it) => it.values.malariaRdt },
      { label: "Children under 5 who slept under an ITN", year: "2025", kind: "pct", get: (it) => it.stateRec.malaria_u5_slept_itn_2025_pct },
      { label: "Facilities with magnesium sulphate", year: "2025", kind: "pct", get: (it) => it.row?.nhfs_2025_mgso4_total_pct },
      { label: "Facilities with essential drugs", year: "2025", kind: "pct", get: (it) => it.stateRec.nhfs_2025_essential_drugs_pct },
    ];
    return rowDefs.map((d) => ({
      ...d,
      a: d.get(aa),
      b: d.get(bb),
    }));
  }, [compareA, compareB, crossData]);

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

  const pctTooltip = (primaryLabel: string, extraLabel: string, extra2Label: string) => ({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartRow }> }) => {
    if (!active || !payload || !payload.length) return null;
    const p = payload[0].payload;
    return (
      <div style={tooltipStyle} className="px-3 py-2 shadow-sm">
        <div className="font-semibold" style={{ marginBottom: 2 }}>{p.state}</div>
        <div>{primaryLabel}: {fmtPct(p.value, 1)}</div>
        <div style={{ color: isDark ? "#C6C6C6" : "#525252" }}>{extraLabel}: {fmtPct(p.extra ?? 0, 1)}</div>
        <div style={{ color: isDark ? "#C6C6C6" : "#525252" }}>{extra2Label}: {fmtPct(p.extra2 ?? 0, 1)}</div>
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
          I put the latest official state figures for HIV, measles, Lassa fever, malaria, child nutrition,
          child survival and essential medicines on one page. I also compare states across diseases using
          rates per 100,000 people. Every number carries its year and its source, and missing values stay blank.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-[var(--cg-text-muted)]">
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">HIV: NASCP 2025</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Measles: NCDC Oct 2026</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Lassa: NCDC Week 50 2026</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Malaria: NMIS 2025</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Nutrition: Mini DHS 2025-26</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Child deaths: NDHS 2024</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Medicines: NHFS 2025</span>
          <span className="px-2 py-1 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px]">Cholera: NCDC Week 9 2025</span>
        </div>
      </section>

      <section aria-label="Headline figures" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5" style={{ borderTopWidth: 3, borderTopColor: orange }}>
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
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5" style={{ borderTopWidth: 3, borderTopColor: gold }}>
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtPct(NATIONAL.malariaRdt, 1)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">Malaria prevalence by rapid test</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">Children 6-59 months, 2025 NMIS. Highest in Ebonyi (67.7%), Zamfara (63.9%) and Taraba (52.3%).</p>
        </div>
        <div className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5" style={{ borderTopWidth: 3, borderTopColor: green }}>
          <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[var(--cg-text)]">{fmtPct(NATIONAL.malariaItnUse, 1)}</p>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-[var(--cg-text)]">Children under 5 who slept under a net</p>
          <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)] mt-0.5">2025 NMIS. {fmtPct(NATIONAL.malariaItnOwnership, 1)} of households own at least one net. Lowest use in Ekiti (9.4%), Imo (9.9%) and Enugu (12.3%).</p>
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

        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">Malaria is heaviest in Ebonyi, Zamfara and Taraba</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Children 6-59 months, top 10 states by rapid test (RDT), 2025 NMIS. Hover or tap for lab test and net use.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={malariaRdtData} layout="vertical" margin={{ top: 0, right: 52, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" domain={[0, 80]} tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => `${v}%`} stroke={gridColor} />
                <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }} content={pctTooltip("Malaria RDT", "Microscopy", "Children under 5 who slept under an ITN") as never} />
                <Bar dataKey="value" fill={gold} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtPct(Number(v), 1)} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--cg-text)]">Net use is lowest in Ekiti, Imo and Enugu</h3>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Children under 5 who slept under an ITN, lowest 10 states, 2025 NMIS. National figure is 44.9%. Hover or tap for household net ownership and malaria prevalence.</p>
          <div className="mt-4 h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={malariaNetData} layout="vertical" margin={{ top: 0, right: 52, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => `${v}%`} stroke={gridColor} />
                <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }} content={pctTooltip("Slept under an ITN", "Household owns at least one ITN", "Malaria RDT prevalence") as never} />
                <Bar dataKey="value" fill={green} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="value" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => fmtPct(Number(v), 1)} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 sm:p-6">
        <h3 className="text-lg sm:text-xl font-semibold text-[var(--cg-text)]">Compare states across diseases</h3>
        <p className="mt-1 text-xs sm:text-sm text-[var(--cg-text-muted)] max-w-3xl">
          I ranked all 37 states on seven disease measures. Rates use the 2023 projected population so a state does not look worse only because it has more people. The chart counts how many of the seven measures put a state in the worst 10.
        </p>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div>
            <h4 className="text-sm font-semibold text-[var(--cg-text)]">States in the worst 10 on the most measures</h4>
            <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Hover or tap a bar to see the measures.</p>
            <div className="mt-3 h-[400px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={crossData.worstList} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                  <XAxis type="number" domain={[0, 7]} allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                  <YAxis type="category" dataKey="state" width={78} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                  <Tooltip
                    cursor={{ fill: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)" }}
                    content={(({ active, payload }: { active?: boolean; payload?: Array<{ payload: { state: string; count: number; measures: string[] } }> }) => {
                      if (!active || !payload || !payload.length) return null;
                      const p = payload[0].payload;
                      return (
                        <div style={tooltipStyle} className="px-3 py-2 shadow-sm max-w-[240px]">
                          <div className="font-semibold">{p.state}</div>
                          <div>In the worst 10 on {p.count} of 7 measures</div>
                          <div style={{ color: isDark ? "#C6C6C6" : "#525252" }}>{p.measures.join(", ")}</div>
                        </div>
                      );
                    }) as never}
                  />
                  <Bar dataKey="count" fill={red} radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                    <LabelList dataKey="count" position="right" fill={axisColor} fontSize={11} formatter={(v: unknown) => `${fmtInt(Number(v))} of 7`} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-[var(--cg-text)]">The seven measures I compared</h4>
            <ul className="mt-3 space-y-2">
              {CROSS_MEASURES.map((m) => (
                <li key={m.key} className="flex items-center justify-between gap-3 border border-[var(--cg-border)] bg-[var(--cg-surface-alt)] rounded-[2px] px-3 py-2 text-xs sm:text-sm">
                  <span className="text-[var(--cg-text)]">{m.label}</span>
                  <span className="font-mono-data text-[var(--cg-text-muted)] whitespace-nowrap">{m.year}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-[var(--cg-text-muted)] leading-relaxed">
              HIV, new HIV, measles and Lassa are shown as cases per 100,000 people using the 2023 population projection. Stunting, under-five mortality and malaria are already rates. This count shows where a state appears in the worst 10 on several measures. It is not one combined health score. Cholera is left out of this ranking because 12 states did not report in the latest state table.
            </p>
          </div>
        </div>

        <div className="mt-7 border-t border-[var(--cg-border)] pt-5">
          <h4 className="text-sm font-semibold text-[var(--cg-text)]">Put two states side by side</h4>
          <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">Pick any two states to compare the same measures. Bauchi and Lagos are selected by default.</p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--cg-text-muted)]">
              State A
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="min-h-[44px] rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface-alt)] px-3 text-sm text-[var(--cg-text)]"
              >
                {stateOptions.map((o) => (
                  <option key={o.code} value={o.code}>{o.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--cg-text-muted)]">
              State B
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="min-h-[44px] rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface-alt)] px-3 text-sm text-[var(--cg-text)]"
              >
                {stateOptions.map((o) => (
                  <option key={o.code} value={o.code}>{o.name}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-4 overflow-x-auto border border-[var(--cg-border)] rounded-[2px]">
            <table className="w-full min-w-[620px] text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[var(--cg-surface-alt)] text-left text-[var(--cg-text-muted)]">
                  <th className="px-3 py-2.5 font-medium">Measure</th>
                  <th className="px-3 py-2.5 font-medium">Year</th>
                  <th className="px-3 py-2.5 font-medium text-right">{crossData.byCode.get(compareA)?.state ?? "State A"}</th>
                  <th className="px-3 py-2.5 font-medium text-right">{crossData.byCode.get(compareB)?.state ?? "State B"}</th>
                </tr>
              </thead>
              <tbody>
                {compareRows.map((r) => (
                  <tr key={r.label} className="border-t border-[var(--cg-border)]">
                    <td className="px-3 py-2.5 text-[var(--cg-text)]">{r.label}</td>
                    <td className="px-3 py-2.5 font-mono-data text-[var(--cg-text-muted)] whitespace-nowrap">{r.year}</td>
                    <td className="px-3 py-2.5 text-right font-mono-data font-semibold text-[var(--cg-text)]">
                      {r.a === null || r.a === undefined ? "Not published" : r.kind === "pct" ? fmtPct(r.a, 1) : fmtInt(r.a)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-data font-semibold text-[var(--cg-text)]">
                      {r.b === null || r.b === undefined ? "Not published" : r.kind === "pct" ? fmtPct(r.b, 1) : fmtInt(r.b)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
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
                {gapData.statesWithGaps.slice(0, 8).map((s) => (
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
            {gapData.statesWithGaps.length > 8 && (
              <p className="mt-2 text-[11px] text-[var(--cg-text-muted)]">
                {gapData.statesWithGaps.length - 8} more states have at least one gap. Their gaps are listed above by indicator.
              </p>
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

            <div className="mt-4 grid grid-cols-2 lg:grid-cols-3 gap-3">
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
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-text-muted)]">Malaria, 2025 NMIS</p>
                <p className="mt-1.5 font-mono-data text-xl sm:text-2xl font-bold text-[var(--cg-text)]">{fmtPct(selected.state.malaria_prevalence_rdt_2025_pct, 1)}</p>
                <p className="text-[11px] sm:text-xs text-[var(--cg-text-muted)]">children positive by rapid test</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text)]">Microscopy: {fmtPct(selected.state.malaria_prevalence_microscopy_2025_pct, 1)}. Slept under a net: {fmtPct(selected.state.malaria_u5_slept_itn_2025_pct, 1)}.</p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--cg-text-muted)]">IPTp 3+ in pregnancy (2024): {fmtPct(selected.state.malaria_iptp_3plus_2024_pct, 1)}</p>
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

            <p className="mt-3 text-[11px] text-[var(--cg-text-muted)] leading-relaxed">
              Cholera (Epi Week 1-9, 2025, latest public state table):{" "}
              {selected.state.cholera_suspected_cases_2025_w09 === null
                ? "this state was not reported in that table."
                : `${fmtInt(selected.state.cholera_suspected_cases_2025_w09)} suspected cases and ${fmtInt(selected.state.cholera_deaths_2025_w09)} deaths.`}
            </p>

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
          situation reports at the dates shown. Malaria prevalence and net use are from the 2025 Nigeria Malaria
          Indicator Survey (NMIS). IPTp and under-5 fever treatment are from the 2024 NDHS. Nutrition figures are from
          the 2025-26 Mini DHS state file. Child mortality figures are 2024 NDHS state estimates. Facility medicine
          figures are from the NHFS 2025 report. Cholera figures are from the latest public state table, Epi Week 1-9
          2025. Figures are rounded to the nearest whole number or one decimal place as published. Missing official
          values stay blank. I did not estimate any number.
        </p>
      </section>
    </div>
  );
}
