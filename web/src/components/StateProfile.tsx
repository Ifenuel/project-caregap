import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LgaRecord, StateMetricGroup, StateRecord, ThemeMode } from "../types";
import {
  fmtDec,
  fmtInt,
  fmtNairaCompact,
  fmtNairaPerPerson,
  fmtPct,
  fmtPopCompact,
} from "../utils/format";

interface Props {
  states: StateRecord[];
  lgas: LgaRecord[];
  selectedStateCode: string;
  theme: ThemeMode;
  initialGroup?: StateMetricGroup;
  onChangeState: (code: string) => void;
  onChangeGroup?: (group: StateMetricGroup) => void;
  onOpenMapForState: (code: string) => void;
}

const GROUPS: { id: StateMetricGroup; label: string; hint: string }[] = [
  { id: "insurance", label: "Insurance", hint: "Q3 2026 enrolment" },
  { id: "facilities", label: "Facilities", hint: "Access, readiness, workforce" },
  { id: "budget", label: "Budget", hint: "2026 financing & OOP" },
  { id: "population", label: "Population", hint: "2023 NBS baseline & ranks" },
  { id: "diseases", label: "Diseases", hint: "Immunization, malaria, cholera" },
];

const NATIONAL_POP = 221_250_127;

type Fmt = (v: number | null | undefined) => string;

interface Row {
  label: string;
  period: string;
  value: string;
  source: string;
  emphasis?: boolean;
}

function mean(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => x !== null && x !== undefined && Number.isFinite(x));
  if (!v.length) return null;
  return v.reduce((a, b) => a + b, 0) / v.length;
}

function rankOf(
  states: StateRecord[],
  code: string,
  pick: (s: StateRecord) => number | null | undefined,
  pool?: (s: StateRecord) => boolean
): { rank: number; of: number } | null {
  const rows = states
    .filter((s) => (pool ? pool(s) : true))
    .map((s) => ({ code: s.state_code, v: pick(s) }))
    .filter((r): r is { code: string; v: number } => r.v !== null && r.v !== undefined && Number.isFinite(r.v));
  const idx = rows.findIndex((r) => r.code === code);
  if (idx < 0) return null;
  const better = rows.filter((r) => r.v > rows[idx].v).length;
  return { rank: better + 1, of: rows.length };
}

function fmtRank(r: { rank: number; of: number } | null): string {
  return r ? r.rank + " of " + r.of : "—";
}

function signed(v: number | null, fmt: (n: number) => string): string {
  if (v === null || !Number.isFinite(v)) return "—";
  return (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v));
}

function MetricTable({ rows, caption }: { rows: Row[]; caption: string }) {
  return (
    <div className="border border-[var(--cg-border)] rounded-[2px] overflow-hidden">
      <table className="w-full text-left border-collapse text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
            <th scope="col" className="py-2 px-3 sm:px-4">Indicator</th>
            <th scope="col" className="py-2 px-3 hidden sm:table-cell whitespace-nowrap">Period</th>
            <th scope="col" className="py-2 px-3 sm:px-4 text-right whitespace-nowrap">Value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--cg-border)]">
          {rows.map((r) => (
            <tr key={r.label} className="align-top">
              <td className="py-2.5 px-3 sm:px-4">
                <div className="font-medium text-[var(--cg-text)]">{r.label}</div>
                <div className="mt-0.5 text-[11px] text-[var(--cg-text-muted)]">
                  <span className="sm:hidden font-mono-data">{r.period} · </span>
                  {r.source}
                </div>
              </td>
              <td className="py-2.5 px-3 hidden sm:table-cell font-mono-data whitespace-nowrap text-[var(--cg-text-muted)]">
                {r.period}
              </td>
              <td
                className={
                  "py-2.5 px-3 sm:px-4 text-right font-mono-data whitespace-nowrap " +
                  (r.emphasis ? "font-semibold text-[var(--cg-accent)]" : "text-[var(--cg-text)]")
                }
              >
                {r.value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PanelShell({
  id,
  title,
  subtitle,
  footer,
  children,
}: {
  id: StateMetricGroup;
  title: string;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      role="tabpanel"
      id={"state-panel-" + id}
      aria-labelledby={"state-tab-" + id}
      tabIndex={0}
      className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] focus:outline-none"
    >
      <div className="px-4 sm:px-5 py-4 border-b border-[var(--cg-border)]">
        <h3 className="text-base font-semibold text-[var(--cg-text)]">{title}</h3>
        <p className="mt-0.5 text-xs text-[var(--cg-text-muted)]">{subtitle}</p>
      </div>
      <div className="p-4 sm:p-5 space-y-6">{children}</div>
      <div className="px-4 sm:px-5 py-3 border-t border-[var(--cg-border)] bg-[var(--cg-surface-alt)] text-[11px] text-[var(--cg-text-muted)] leading-relaxed">
        {footer}
      </div>
    </section>
  );
}

function SubHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="mb-2.5">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-text)]">{title}</h4>
      {note && <p className="mt-0.5 text-[11px] text-[var(--cg-text-muted)]">{note}</p>}
    </div>
  );
}

function BarList({
  items,
  color,
  format,
}: {
  items: { label: string; value: number | null | undefined }[];
  color: string;
  format: Fmt;
}) {
  return (
    <ul className="space-y-2.5">
      {items.map((it) => {
        const v = it.value;
        const w = v === null || v === undefined ? 0 : Math.min(100, Math.max(0, v));
        return (
          <li key={it.label}>
            <div className="flex items-baseline justify-between gap-3 text-xs mb-1">
              <span className="text-[var(--cg-text)]">{it.label}</span>
              <span className="font-mono-data font-semibold text-[var(--cg-text)] shrink-0">{format(v)}</span>
            </div>
            <div className="w-full h-1.5 bg-[var(--cg-border)]" aria-hidden="true">
              <div className="h-full" style={{ width: w + "%", backgroundColor: color }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function StateProfile({
  states,
  lgas,
  selectedStateCode,
  theme,
  initialGroup,
  onChangeState,
  onChangeGroup,
  onOpenMapForState,
}: Props) {
  const [group, setGroup] = useState<StateMetricGroup>(initialGroup ?? "insurance");
  const isDark = theme === "dark";
  const gridColor = isDark ? "#393939" : "#E0E0E0";
  const axisColor = isDark ? "#C6C6C6" : "#525252";
  const accent = isDark ? "#08BDBA" : "#007D79";
  const muted = isDark ? "#525252" : "#C6C6C6";
  const secondary = isDark ? "#78A9FF" : "#0F62FE";
  const textColor = isDark ? "#F4F4F4" : "#000000";
  const tooltipStyle = {
    backgroundColor: isDark ? "#262626" : "#FFFFFF",
    border: "1px solid " + (isDark ? "#525252" : "#C6C6C6"),
    borderRadius: "2px",
    color: textColor,
    fontSize: "12px",
    fontFamily: '"IBM Plex Sans", sans-serif',
  };
  const axisTick = { fill: axisColor, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' };

  const st = useMemo(
    () => states.find((s) => s.state_code === selectedStateCode) ?? states[0],
    [states, selectedStateCode]
  );

  const stateLgas = useMemo(() => {
    if (!st) return [];
    return lgas
      .filter((l) => l.state_code === st.state_code)
      .sort((a, b) => b.total - a.total || a.lga.localeCompare(b.lga));
  }, [lgas, st]);

  const bench = useMemo(() => {
    if (!st) return null;
    const totalPop = states.reduce((a, s) => a + s.population_2023, 0) || NATIONAL_POP;
    const ins26 = states.reduce((a, s) => a + (s.insurance_enrolled_q3_2026 ?? 0), 0);
    const zoneStates = states.filter((s) => s.zone === st.zone);
    const zonePop = zoneStates.reduce((a, s) => a + s.population_2023, 0);
    const zoneIns = zoneStates.reduce((a, s) => a + (s.insurance_enrolled_q3_2026 ?? 0), 0);
    const b26 = states.filter((s) => s.approved_budget_2026_naira !== null);
    const b26Total = b26.reduce((a, s) => a + (s.approved_budget_2026_naira ?? 0), 0);
    const b26Pop = b26.reduce((a, s) => a + s.population_2023, 0);
    const totalFac = states.reduce((a, s) => a + s.facilities_total, 0);
    return {
      totalPop,
      nationalInsPct: (ins26 / totalPop) * 100,
      zoneInsPct: zonePop > 0 ? (zoneIns / zonePop) * 100 : null,
      zoneStates: zoneStates.length,
      nationalBudgetPP: b26Pop > 0 ? b26Total / b26Pop : null,
      budgetStates: b26.length,
      nationalFacPer100k: (totalFac / totalPop) * 100_000,
    };
  }, [states, st]);

  if (!st || !bench) return null;

  function selectGroup(g: StateMetricGroup) {
    setGroup(g);
    onChangeGroup?.(g);
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % GROUPS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + GROUPS.length) % GROUPS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = GROUPS.length - 1;
    else return;
    e.preventDefault();
    selectGroup(GROUPS[next].id);
    document.getElementById("state-tab-" + GROUPS[next].id)?.focus();
  }

  const yoyAbs =
    st.insurance_enrolled_q3_2026 !== null && st.insurance_enrolled_q3_2025 !== null
      ? st.insurance_enrolled_q3_2026 - st.insurance_enrolled_q3_2025
      : null;
  const yoyPct =
    yoyAbs !== null && st.insurance_enrolled_q3_2025 ? (yoyAbs / st.insurance_enrolled_q3_2025) * 100 : null;
  const cov25 =
    st.insurance_enrolled_q3_2025 !== null && st.population_2023 > 0
      ? (st.insurance_enrolled_q3_2025 / st.population_2023) * 100
      : null;
  const covPP =
    st.insurance_coverage_pct_q3_2026 !== null && cov25 !== null ? st.insurance_coverage_pct_q3_2026 - cov25 : null;

  const budgetYoY =
    st.approved_budget_2026_naira !== null && st.approved_budget_2025_naira
      ? ((st.approved_budget_2026_naira - st.approved_budget_2025_naira) / st.approved_budget_2025_naira) * 100
      : null;

  const popShare = (st.population_2023 / bench.totalPop) * 100;
  const zoneStates = states.filter((s) => s.zone === st.zone);
  const zonePop = zoneStates.reduce((a, s) => a + s.population_2023, 0);

  const headline: { label: string; value: string; note: string }[] = [
    { label: "Population", value: fmtInt(st.population_2023), note: "2023 NBS projection" },
    {
      label: "Insurance coverage",
      value: fmtPct(st.insurance_coverage_pct_q3_2026),
      note: "Q3 2026 · " + fmtInt(st.insurance_enrolled_q3_2026) + " enrolled",
    },
    {
      label: "Located facilities",
      value: fmtInt(st.facilities_total),
      note: "WHO 2026 · " + fmtDec(st.facilities_per_100k) + " / 100k",
    },
    {
      label: "2026 budget / person",
      value: fmtNairaPerPerson(st.budget_2026_per_person_naira),
      note:
        st.approved_budget_2026_naira !== null
          ? "Approved " + fmtNairaCompact(st.approved_budget_2026_naira)
          : "2026 budget unpublished",
    },
  ];

  const insurancePanel = () => {
    const pie = [
      { name: "Enrolled (Q3 2026)", value: st.insurance_enrolled_q3_2026 ?? 0 },
      { name: "Not enrolled vs 2023 pop.", value: st.uninsured_people_q3_2026_vs_2023_pop ?? 0 },
    ];
    const compare = [
      { name: st.state, value: st.insurance_coverage_pct_q3_2026 ?? 0, fill: accent },
      { name: st.zone + " zone", value: bench.zoneInsPct ?? 0, fill: secondary },
      { name: "Nigeria", value: bench.nationalInsPct, fill: muted },
    ];
    const rows: Row[] = [
      {
        label: "People enrolled in health insurance",
        period: "Q3 2026",
        value: fmtInt(st.insurance_enrolled_q3_2026),
        source: "JAR 2026 Statistical Book · " + (st.insurance_2026_source_page ?? "PDF p. 289 (Fig. 175)"),
        emphasis: true,
      },
      {
        label: "Coverage vs 2023 NBS population",
        period: "Q3 2026",
        value: fmtPct(st.insurance_coverage_pct_q3_2026),
        source: "Enrolled ÷ 2023 NBS projected state population",
        emphasis: true,
      },
      {
        label: "Not enrolled (uninsured gap)",
        period: "Q3 2026",
        value: fmtInt(st.uninsured_people_q3_2026_vs_2023_pop),
        source: "2023 NBS population − Q3 2026 enrolment",
      },
      {
        label: "People enrolled (prior year)",
        period: "Q3 2025",
        value: fmtInt(st.insurance_enrolled_q3_2025),
        source: "NHIA Q3 2025 Enrolment Coverage Table (Slide 6)",
      },
      {
        label: "Coverage vs 2023 NBS population (prior year)",
        period: "Q3 2025",
        value: fmtPct(cov25),
        source: "Q3 2025 enrolment ÷ 2023 NBS projected population",
      },
      {
        label: "Year-on-year change in enrolment",
        period: "Q3 2025 → Q3 2026",
        value: signed(yoyAbs, (n) => fmtInt(n)) + " (" + signed(yoyPct, (n) => n.toFixed(2) + "%") + ")",
        source: "Change in enrolled people between NHIA Q3 2025 and JAR 2026 Fig. 175",
      },
      {
        label: "Change in coverage",
        period: "Q3 2025 → Q3 2026",
        value: signed(covPP, (n) => n.toFixed(2) + " pp"),
        source: "Percentage-point change on the same 2023 NBS baseline",
      },
      {
        label: "National rank by coverage",
        period: "Q3 2026",
        value: fmtRank(rankOf(states, st.state_code, (s) => s.insurance_coverage_pct_q3_2026)),
        source: "Rank 1 = highest coverage among 36 states + FCT",
      },
    ];
    return (
      <PanelShell
        id="insurance"
        title={"Health Insurance Enrolment — " + st.state}
        subtitle="State health insurance enrolment reported for Q3 2026, measured against the 2023 NBS projected population."
        footer="Sources: FMOH Joint Annual Review 2026 Statistical Book, PDF p. 289 (Fig. 175), Q3 2026 · NHIA Q3 2025 Enrolment Coverage Table (Slide 6) · NBS Demographic Bulletin 2023 population projections. Coverage = enrolled ÷ 2023 population; it is not a survey-based insurance rate."
      >
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            <SubHead title="Enrolment ledger" />
            <MetricTable rows={rows} caption={"Insurance enrolment indicators for " + st.state} />
          </div>
          <div className="lg:col-span-2 space-y-6">
            <div>
              <SubHead title="Enrolled vs not enrolled" note="Share of the 2023 NBS population, Q3 2026" />
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pie}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      stroke={isDark ? "#262626" : "#FFFFFF"}
                      strokeWidth={2}
                      isAnimationActive={false}
                    >
                      <Cell fill={accent} />
                      <Cell fill={muted} />
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: unknown) => fmtInt(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: accent }} />
                  Enrolled <span className="font-mono-data font-semibold">{fmtInt(st.insurance_enrolled_q3_2026)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: muted }} />
                  Not enrolled{" "}
                  <span className="font-mono-data font-semibold">{fmtInt(st.uninsured_people_q3_2026_vs_2023_pop)}</span>
                </span>
              </div>
            </div>
            <div>
              <SubHead title="Benchmark comparison" note="Coverage %, population-weighted, Q3 2026" />
              <div className="h-[170px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compare} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="2 2" stroke={gridColor} horizontal={false} />
                    <XAxis type="number" domain={[0, "auto"]} tick={axisTick} stroke={gridColor} tickFormatter={(v) => v + "%"} />
                    <YAxis type="category" dataKey="name" width={92} tick={{ fill: textColor, fontSize: 11 }} stroke={gridColor} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: unknown) => [fmtPct(Number(v)), "Coverage"]} />
                    <Bar dataKey="value" radius={[0, 1, 1, 0]} isAnimationActive={false}>
                      {compare.map((c) => (
                        <Cell key={c.name} fill={c.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[11px] text-[var(--cg-text-muted)] font-mono-data">
                {st.state} {fmtPct(st.insurance_coverage_pct_q3_2026)} · {st.zone} ({bench.zoneStates} states){" "}
                {fmtPct(bench.zoneInsPct)} · Nigeria {fmtPct(bench.nationalInsPct)}
              </p>
            </div>
          </div>
        </div>
      </PanelShell>
    );
  };

  const facilitiesPanel = () => {
    const levels = [
      { level: "Primary", count: st.facilities_primary },
      { level: "Secondary", count: st.facilities_secondary },
      { level: "Tertiary", count: st.facilities_tertiary },
      ...(st.facilities_missing_level > 0 ? [{ level: "Unclassified", count: st.facilities_missing_level }] : []),
    ];
    const share = (n: number) => (st.facilities_total > 0 ? (n / st.facilities_total) * 100 : null);
    const levelRows: Row[] = [
      { label: "Total located facilities", period: "Dec 2026", value: fmtInt(st.facilities_total), source: "WHO Africa Regional Health Data Hub (RDHUB) geolocated facility list", emphasis: true },
      { label: "Facilities per 100,000 people", period: "2026 / 2023", value: fmtDec(st.facilities_per_100k), source: "Located facilities ÷ 2023 NBS population · national " + fmtDec(bench.nationalFacPer100k) },
      { label: "People per facility", period: "2026 / 2023", value: fmtInt(st.people_per_facility), source: "2023 NBS population ÷ located facilities" },
      { label: "Primary facilities", period: "Dec 2026", value: fmtInt(st.facilities_primary) + " (" + fmtPct(share(st.facilities_primary)) + ")", source: "FMOH NHFR base via GRID3 v4.0 + WHO RDHUB supplement" },
      { label: "Secondary facilities", period: "Dec 2026", value: fmtInt(st.facilities_secondary) + " (" + fmtPct(share(st.facilities_secondary)) + ")", source: "FMOH NHFR base via GRID3 v4.0 + WHO RDHUB supplement" },
      { label: "Tertiary facilities", period: "Dec 2026", value: fmtInt(st.facilities_tertiary) + " (" + fmtPct(share(st.facilities_tertiary)) + ")", source: "FMOH NHFR base via GRID3 v4.0 + WHO RDHUB supplement" },
      ...(st.facilities_missing_level > 0
        ? [{ label: "Unclassified level", period: "Dec 2026", value: fmtInt(st.facilities_missing_level), source: "Facility level blank in source" }]
        : []),
      {
        label: "Ownership tags",
        period: "Dec 2026",
        value: fmtInt(st.ownership_public) + " public",
        source:
          "Private " + fmtInt(st.ownership_private) + " · Faith-based " + fmtInt(st.ownership_faith_based) +
          " · NGO " + fmtInt(st.ownership_ngo) + " · Unknown " + fmtInt(st.ownership_unknown),
      },
    ];
    const workforce: { label: string; v: number | null }[] = [
      { label: "Doctors", v: st.doctors_in_post_2026 },
      { label: "Nurses", v: st.nurses_in_post_2026 },
      { label: "Midwives", v: st.midwives_in_post_2026 },
      { label: "Pharmacists", v: st.pharmacists_in_post_2026 },
      { label: "Laboratory scientists", v: st.lab_scientists_in_post_2026 },
      { label: "Community health workers", v: st.chws_in_post_2026 },
    ];
    const lgaTotal = stateLgas.reduce((a, l) => a + l.total, 0);
    return (
      <PanelShell
        id="facilities"
        title={"Health Facilities, Readiness & Workforce — " + st.state}
        subtitle="Geolocated facilities by level, NHFS 2025 facility readiness, JAR 2026 workforce in post, and the LGA breakdown."
        footer="Sources: FMOH NHFR base via GRID3 NGA Health Facilities v4.0 (Oct 2026) with unmatched WHO Africa RDHUB (Dec 2026) supplement · FMOH / NBS National Health Facility Survey (NHFS) 2025 Report, Tables 3.1, 3.3, 3.11, 3.15 and 5.16 · FMOH JAR 2026 Statistical Book, Chapter 13.4 State Summary Scorecards (PDF pp. 196–231), Q1–Q3 2026. Facility presence is not a measure of quality or readiness. Unreported workforce cells stay blank (—)."
      >
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            <SubHead title="Facility supply" />
            <MetricTable rows={levelRows} caption={"Facility supply for " + st.state} />
          </div>
          <div className="lg:col-span-2">
            <SubHead title="Facilities by level" note="FMOH NHFR base + WHO RDHUB supplement, 2026" />
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={levels} margin={{ top: 12, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="level" tick={{ fill: textColor, fontSize: 11 }} stroke={gridColor} />
                  <YAxis tick={axisTick} stroke={gridColor} width={44} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: unknown) => [fmtInt(Number(v)), "Facilities"]} />
                  <Bar dataKey="count" fill={accent} radius={[1, 1, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[11px] text-[var(--cg-text-muted)]">
              Valid coordinates: <span className="font-mono-data">{fmtInt(st.valid_coordinates)}</span> ({fmtPct(st.valid_coordinate_pct)}) · Missing type:{" "}
              <span className="font-mono-data">{fmtInt(st.missing_type)}</span> · Missing operating status:{" "}
              <span className="font-mono-data">{fmtInt(st.missing_operating_status)}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <SubHead title="Facility readiness (NHFS 2025)" note="Share of surveyed facilities meeting each readiness criterion" />
            <BarList
              color={accent}
              format={(v) => fmtPct(v)}
              items={[
                { label: "Essential drugs — all facilities", value: st.nhfs_2025_essential_drugs_pct },
                { label: "Essential drugs — primary", value: st.nhfs_2025_essential_drugs_primary_pct },
                { label: "Essential drugs — secondary", value: st.nhfs_2025_essential_drugs_secondary_pct },
                { label: "Basic medical equipment", value: st.nhfs_2025_basic_equipment_pct },
                { label: "Antenatal care services", value: st.nhfs_2025_anc_services_pct },
                { label: "Oxytocin available — all facilities", value: st.nhfs_2025_oxytocin_total_pct },
                { label: "Skilled birth attendant incl. CHEW — all", value: st.nhfs_2025_sba_including_chew_total_pct },
                { label: "Skilled birth attendant incl. CHEW — primary", value: st.nhfs_2025_sba_including_chew_primary_pct },
                { label: "Skilled birth attendant incl. CHEW — secondary", value: st.nhfs_2025_sba_including_chew_secondary_pct },
              ]}
            />
          </div>
          <div>
            <SubHead
              title="Health workforce in post (JAR 2026)"
              note={
                "Reporting status: " + (st.workforce_2026_reporting_status ?? "—") +
                (st.workforce_2026_source_page ? " · " + st.workforce_2026_source_page : "")
              }
            />
            <div className="border border-[var(--cg-border)] rounded-[2px] overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <caption className="sr-only">{"Health workforce in post for " + st.state + ", Q1–Q3 2026"}</caption>
                <thead>
                  <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
                    <th scope="col" className="py-2 px-3">Cadre</th>
                    <th scope="col" className="py-2 px-3 text-right">In post</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cg-border)]">
                  {workforce.map((w) => (
                    <tr key={w.label}>
                      <td className="py-2 px-3 text-[var(--cg-text)]">{w.label}</td>
                      <td className="py-2 px-3 text-right font-mono-data text-[var(--cg-text)]">{fmtInt(w.v)}</td>
                    </tr>
                  ))}
                  <tr className="bg-[var(--cg-surface-alt)]">
                    <td className="py-2 px-3 text-[var(--cg-text)]">Doctors per 10,000 people</td>
                    <td className="py-2 px-3 text-right font-mono-data font-semibold text-[var(--cg-text)]">{fmtDec(st.doctors_per_10k_pop_2026)}</td>
                  </tr>
                  <tr className="bg-[var(--cg-surface-alt)]">
                    <td className="py-2 px-3 text-[var(--cg-text)]">Nurses &amp; midwives per 10,000 people</td>
                    <td className="py-2 px-3 text-right font-mono-data font-semibold text-[var(--cg-text)]">{fmtDec(st.nurses_midwives_per_10k_pop_2026)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <SubHead
            title={"LGA facility breakdown (" + stateLgas.length + " LGAs)"}
            note={"FMOH NHFR base + WHO RDHUB supplement · " + fmtInt(lgaTotal) + " facilities across LGAs"}
          />
          <div className="border border-[var(--cg-border)] rounded-[2px] overflow-hidden">
            <div className="max-h-[360px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <caption className="sr-only">{"Located facilities by LGA in " + st.state}</caption>
                <thead className="sticky top-0 bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
                  <tr>
                    <th scope="col" className="py-2 px-3">LGA</th>
                    <th scope="col" className="py-2 px-2 text-right">Total</th>
                    <th scope="col" className="py-2 px-2 text-right">Primary</th>
                    <th scope="col" className="py-2 px-2 text-right hidden sm:table-cell">Secondary</th>
                    <th scope="col" className="py-2 px-2 text-right hidden sm:table-cell">Tertiary</th>
                    <th scope="col" className="py-2 px-2 text-right sm:hidden">Sec/Tert</th>
                    <th scope="col" className="py-2 px-3 text-right hidden md:table-cell">Public</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cg-border)]">
                  {stateLgas.map((l) => (
                    <tr key={l.lga_id}>
                      <td className="py-1.5 px-3 font-medium text-[var(--cg-text)]">{l.lga}</td>
                      <td className="py-1.5 px-2 text-right font-mono-data">{fmtInt(l.total)}</td>
                      <td className="py-1.5 px-2 text-right font-mono-data">{fmtInt(l.primary)}</td>
                      <td className="py-1.5 px-2 text-right font-mono-data hidden sm:table-cell">{fmtInt(l.secondary)}</td>
                      <td className="py-1.5 px-2 text-right font-mono-data hidden sm:table-cell">{fmtInt(l.tertiary)}</td>
                      <td className="py-1.5 px-2 text-right font-mono-data sm:hidden">{fmtInt(l.secondary + l.tertiary)}</td>
                      <td className="py-1.5 px-3 text-right font-mono-data hidden md:table-cell">{fmtInt(l.public_tagged)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </PanelShell>
    );
  };

  const budgetPanel = () => {
    const rows: Row[] = [
      {
        label: "Approved state health budget",
        period: st.budget_2026_year ?? "2026",
        value: fmtNairaCompact(st.approved_budget_2026_naira),
        source: st.budget_2026_source
          ? st.budget_2026_source + (st.budget_2026_source_page ? " · " + st.budget_2026_source_page : "")
          : "Not published in BudgIT Nov 2026 or an official 2026 state health budget table",
        emphasis: true,
      },
      {
        label: "2026 budget per person",
        period: "2026 / 2023",
        value: fmtNairaPerPerson(st.budget_2026_per_person_naira),
        source:
          "Approved 2026 budget ÷ 2023 NBS population · national (" + bench.budgetStates +
          " reporting states, population-weighted) " + fmtNairaPerPerson(bench.nationalBudgetPP),
        emphasis: true,
      },
      {
        label: "H1 actual health spending",
        period: st.spending_h1_2026_year ?? "H1 2026",
        value: fmtNairaCompact(st.spending_h1_2026_naira),
        source: st.spending_h1_2026_source_page
          ? "BudgIT Subnational Report (Nov 2026) · " + st.spending_h1_2026_source_page
          : "No H1 2026 spending figure published as of December 2026",
      },
      {
        label: "H1 spending per person",
        period: "H1 2026",
        value: fmtNairaPerPerson(st.spending_h1_2026_per_person_naira),
        source: "H1 2026 actual spending ÷ 2023 NBS population",
      },
      {
        label: "H1 budget execution",
        period: "H1 2026",
        value: fmtPct(st.h1_2026_execution_pct),
        source: "H1 2026 actual spending ÷ approved 2026 budget",
      },
      {
        label: "Health share of H1 spending",
        period: "H1 2026",
        value: fmtPct(st.health_fiscal_priority_h1_2026_pct),
        source: "Health fiscal priority, BudgIT Subnational Report (Nov 2026)",
      },
      {
        label: "Approved state health budget (prior year)",
        period: "2025",
        value: fmtNairaCompact(st.approved_budget_2025_naira),
        source: "BudgIT Subnational Report (Nov 2026) · PDF p. 25 (Table 5)",
      },
      {
        label: "Change in approved budget",
        period: "2025 → 2026",
        value: signed(budgetYoY, (n) => n.toFixed(2) + "%"),
        source: "Nominal change; not adjusted for inflation",
      },
      {
        label: "H1 actual health spending (prior year)",
        period: "H1 2025",
        value: fmtNairaCompact(st.spending_h1_2025_naira),
        source: "BudgIT Subnational Report (Nov 2026) · PDF p. 26 (Table 5)",
      },
    ];
    const oopRows: Row[] = [
      { label: "Total OOP health spending per capita", period: "2025–26", value: fmtNairaPerPerson(st.oop_total_per_capita_2025_26_naira), source: "Mini DHS Table 17 · source national average ₦70,319", emphasis: true },
      { label: "Outpatient OOP per capita", period: "2025–26", value: fmtNairaPerPerson(st.oop_outpatient_per_capita_2025_26_naira), source: "Mini DHS Table 17" },
      { label: "Inpatient OOP per capita", period: "2025–26", value: fmtNairaPerPerson(st.oop_inpatient_per_capita_2025_26_naira), source: "Mini DHS Table 17" },
      { label: "Total OOP per capita — female", period: "2025–26", value: fmtNairaPerPerson(st.oop_female_total_per_capita_2025_26_naira), source: "Mini DHS Table 17" },
      { label: "Total OOP per capita — male", period: "2025–26", value: fmtNairaPerPerson(st.oop_male_total_per_capita_2025_26_naira), source: "Mini DHS Table 17" },
    ];
    const chart = [
      { name: "Approved 2025", value: st.approved_budget_2025_naira },
      { name: "Approved 2026", value: st.approved_budget_2026_naira },
      { name: "H1 2025 spent", value: st.spending_h1_2025_naira },
      { name: "H1 2026 spent", value: st.spending_h1_2026_naira },
    ].map((c) => ({ ...c, bn: c.value === null ? null : c.value / 1e9 }));
    return (
      <PanelShell
        id="budget"
        title={"Health Budget, Spending & Out-of-Pocket Costs — " + st.state}
        subtitle="Approved 2026 state health budget, H1 2026 execution, prior-year comparison, and household out-of-pocket spending."
        footer="Sources: BudgIT Subnational Health Expenditure Report (Nov 2026), PDF pp. 25–26 (Table 5) · Osun State Government Q1 2026 Budget Implementation Report, PDF p. 17 (Table 4) · NPC / FMOH / ICF 2025–26 Nigeria Mini DHS Key Indicators Report (PR166), PDF p. 40 (Table 17). FCT and Rivers 2026 budgets, and FCT, Rivers and Osun H1 2026 spending, are unpublished and shown as —."
      >
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            <SubHead title="State health financing ledger" />
            <MetricTable rows={rows} caption={"Health financing for " + st.state} />
          </div>
          <div className="lg:col-span-2">
            <SubHead title="Budget vs H1 spending" note="₦ billion, nominal. Unpublished values are omitted." />
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 12, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: textColor, fontSize: 10 }} stroke={gridColor} interval={0} />
                  <YAxis tick={axisTick} stroke={gridColor} width={44} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(_v: unknown, _n: unknown, item: { payload?: { value: number | null } }) => [
                      fmtNairaCompact(item?.payload?.value ?? null),
                      "Amount",
                    ]}
                  />
                  <Bar dataKey="bn" radius={[1, 1, 0, 0]} isAnimationActive={false}>
                    {chart.map((c, i) => (
                      <Cell key={c.name} fill={i < 2 ? accent : secondary} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: accent }} />Approved budget</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: secondary }} />H1 actual spending</span>
            </div>
          </div>
        </div>
        <div>
          <SubHead title="Household out-of-pocket (OOP) health spending" note="Annual per-capita spending, 2025–26 Mini DHS" />
          <MetricTable rows={oopRows} caption={"Out-of-pocket health spending for " + st.state} />
        </div>
      </PanelShell>
    );
  };

  const populationPanel = () => {
    const inZone = (s: StateRecord) => s.zone === st.zone;
    const rows: Row[] = [
      { label: "Projected population", period: "2023", value: fmtInt(st.population_2023), source: "NBS Demographic Bulletin 2023 state projections", emphasis: true },
      { label: "Share of national population", period: "2023", value: fmtPct(popShare), source: "State population ÷ national " + fmtInt(bench.totalPop) },
      { label: "Share of " + st.zone + " zone population", period: "2023", value: fmtPct(zonePop > 0 ? (st.population_2023 / zonePop) * 100 : null), source: st.zone + " zone total " + fmtInt(zonePop) + " (" + zoneStates.length + " states)" },
      { label: "Local government areas", period: "2026", value: fmtInt(stateLgas.length), source: "LGA reference list (774 LGAs nationally)" },
      { label: "Facilities per 100,000 people", period: "2026 / 2023", value: fmtDec(st.facilities_per_100k), source: "FMOH NHFR base (GRID3 v4.0 Oct 2026) + WHO RDHUB Dec 2026 supplement ÷ 2023 population · national " + fmtDec(bench.nationalFacPer100k) },
      { label: "Doctors per 10,000 people", period: "Q1–Q3 2026", value: fmtDec(st.doctors_per_10k_pop_2026), source: "JAR 2026 Statistical Book, Chapter 13.4 scorecards" },
      { label: "Nurses & midwives per 10,000 people", period: "Q1–Q3 2026", value: fmtDec(st.nurses_midwives_per_10k_pop_2026), source: "JAR 2026 Statistical Book, Chapter 13.4 scorecards" },
      { label: "Not enrolled in health insurance", period: "Q3 2026", value: fmtInt(st.uninsured_people_q3_2026_vs_2023_pop), source: "2023 NBS population − Q3 2026 enrolment (JAR 2026 Fig. 175)" },
    ];
    const ranks = [
      { label: "Population (2023)", pick: (s: StateRecord) => s.population_2023 as number | null },
      { label: "Insurance coverage (Q3 2026)", pick: (s: StateRecord) => s.insurance_coverage_pct_q3_2026 },
      { label: "Facilities per 100k (2026)", pick: (s: StateRecord) => s.facilities_per_100k },
      { label: "2026 budget per person", pick: (s: StateRecord) => s.budget_2026_per_person_naira },
      { label: "Doctors per 10k (Q1–Q3 2026)", pick: (s: StateRecord) => s.doctors_per_10k_pop_2026 },
      { label: "Fully vaccinated, 8 basic antigens (2025–26)", pick: (s: StateRecord) => s.vacc_fully_basic_2025_pct },
    ].map((r) => ({
      label: r.label,
      nat: fmtRank(rankOf(states, st.state_code, r.pick)),
      zone: fmtRank(rankOf(states, st.state_code, r.pick, inZone)),
    }));
    return (
      <PanelShell
        id="population"
        title={"Population & Relative Position — " + st.state}
        subtitle="2023 NBS projected population, per-capita access ratios, and the state's rank nationally and within its geopolitical zone."
        footer="Sources: NBS Demographic Bulletin 2023 population projections · FMOH NHFR base via GRID3 v4.0 (Oct 2026) + WHO RDHUB (Dec 2026) supplement · JAR 2026 Fig. 175 and Chapter 13.4 scorecards · 2025–26 Mini DHS. Ranks are descending (1 = highest value) and count only states with a published value."
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <SubHead title="Population profile" />
            <MetricTable rows={rows} caption={"Population profile for " + st.state} />
          </div>
          <div>
            <SubHead title="Rankings" note={"National (of reporting states) and within " + st.zone} />
            <div className="border border-[var(--cg-border)] rounded-[2px] overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <caption className="sr-only">{"Rankings for " + st.state}</caption>
                <thead>
                  <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
                    <th scope="col" className="py-2 px-3">Indicator</th>
                    <th scope="col" className="py-2 px-3 text-right whitespace-nowrap">National</th>
                    <th scope="col" className="py-2 px-3 text-right whitespace-nowrap">Zone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cg-border)]">
                  {ranks.map((r) => (
                    <tr key={r.label}>
                      <td className="py-2.5 px-3 text-[var(--cg-text)]">{r.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono-data font-semibold whitespace-nowrap">{r.nat}</td>
                      <td className="py-2.5 px-3 text-right font-mono-data whitespace-nowrap">{r.zone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-[var(--cg-text-muted)]">
              Population <span className="font-mono-data">{fmtPopCompact(st.population_2023)}</span> ·{" "}
              <span className="font-mono-data">{fmtPct(popShare)}</span> of Nigeria.
            </p>
          </div>
        </div>
      </PanelShell>
    );
  };

  const diseasesPanel = () => {
    const imm = [
      { name: "8 basic", s: st.vacc_fully_basic_2025_pct, n: mean(states.map((x) => x.vacc_fully_basic_2025_pct)) },
      { name: "BCG", s: st.vacc_bcg_2025_pct, n: mean(states.map((x) => x.vacc_bcg_2025_pct)) },
      { name: "DPT3", s: st.vacc_dpt3_2025_pct, n: mean(states.map((x) => x.vacc_dpt3_2025_pct)) },
      { name: "Measles", s: st.vacc_measles_2025_pct, n: mean(states.map((x) => x.vacc_measles_2025_pct)) },
      { name: "Zero-dose", s: st.vacc_zero_dose_2025_pct, n: mean(states.map((x) => x.vacc_zero_dose_2025_pct)) },
    ];
    const immRows: Row[] = [
      { label: "Fully vaccinated with 8 basic antigens (12–23 months)", period: "2025–26", value: fmtPct(st.vacc_fully_basic_2025_pct, 1), source: "Mini DHS (NG2025DHS) · HDX / DHS Program subnational immunization", emphasis: true },
      { label: "BCG", period: "2025–26", value: fmtPct(st.vacc_bcg_2025_pct, 1), source: "Mini DHS (NG2025DHS)" },
      { label: "DPT3", period: "2025–26", value: fmtPct(st.vacc_dpt3_2025_pct, 1), source: "Mini DHS (NG2025DHS)" },
      { label: "Measles", period: "2025–26", value: fmtPct(st.vacc_measles_2025_pct, 1), source: "Mini DHS (NG2025DHS)" },
      { label: "Zero-dose (no vaccinations)", period: "2025–26", value: fmtPct(st.vacc_zero_dose_2025_pct, 1), source: "Mini DHS (NG2025DHS)" },
      { label: "Fully vaccinated with 8 basic antigens (prior wave)", period: "2024", value: fmtPct(st.vacc_fully_basic_2024_pct, 1), source: "2024 NDHS (NG2024DHS)" },
      { label: "Zero-dose (prior wave)", period: "2024", value: fmtPct(st.vacc_zero_dose_2024_pct, 1), source: "2024 NDHS (NG2024DHS)" },
    ];
    const malRows: Row[] = [
      { label: "Households with at least one ITN", period: "2025", value: fmtPct(st.malaria_hh_with_itn_2025_pct, 1), source: "2025 NMIS Key Indicators Report (fieldwork Aug–Nov 2025), PDF p. 3" },
      { label: "Children under 5 who slept under an ITN", period: "2025", value: fmtPct(st.malaria_u5_slept_itn_2025_pct, 1), source: "2025 NMIS Key Indicators Report, PDF p. 3" },
      { label: "Pregnant women receiving IPTp 3+ doses", period: "2024", value: fmtPct(st.malaria_iptp_3plus_2024_pct, 1), source: "2024 NDHS" },
      { label: "Under-5 fever: advice or treatment sought", period: "2024", value: fmtPct(st.malaria_u5_fever_treatment_sought_2024_pct, 1), source: "2024 NDHS · suppressed by DHS for small samples (Kwara, Ondo)" },
      { label: "Under-5 fever: took ACT", period: "2024", value: fmtPct(st.malaria_u5_fever_took_act_2024_pct, 1), source: "2024 NDHS · suppressed by DHS for small samples (8 states)" },
      { label: "Malaria prevalence, children 6–59 months (microscopy)", period: "2025", value: fmtPct(st.malaria_prevalence_microscopy_2025_pct, 1), source: "2025 NMIS Key Indicators Report, PDF p. 4" },
      { label: "Malaria prevalence, children 6–59 months (RDT)", period: "2025", value: fmtPct(st.malaria_prevalence_rdt_2025_pct, 1), source: "2025 NMIS Key Indicators Report, PDF p. 4" },
    ];
    const cholRows: Row[] = [
      { label: "Suspected cholera cases", period: "Epi Week 1–9, 2025", value: fmtInt(st.cholera_suspected_cases_2025_w09), source: "NCDC Cholera Situation Report, Epi Week 9 2025 · PDF p. 6 (Table 7)", emphasis: true },
      { label: "Cholera deaths", period: "Epi Week 1–9, 2025", value: fmtInt(st.cholera_deaths_2025_w09), source: "NCDC Epi Week 9 2025, Table 7" },
      { label: "Case fatality ratio", period: "Epi Week 1–9, 2025", value: fmtPct(st.cholera_cfr_2025_w09_pct, 1), source: "NCDC Epi Week 9 2025, Table 7 · national 2.4%" },
      { label: "Outbreak status", period: "Epi Week 1–9, 2025", value: st.cholera_outbreak_status_2025_w09 ?? "—", source: "NCDC Epi Week 9 2025, Table 7" },
    ];
    return (
      <PanelShell
        id="diseases"
        title={"Disease & Immunization Indicators — " + st.state}
        subtitle="Childhood immunization, malaria prevention, treatment and prevalence, and cholera surveillance for this state."
        footer="Sources: 2025–26 Nigeria Mini DHS and 2024 NDHS subnational immunization (HDX / DHS Program) · 2025 Nigeria Malaria Indicator Survey Key Indicators Report, PDF pp. 3–4 (ITN ownership/use and prevalence) · 2024 NDHS select malaria indicators (IPTp and fever treatment) · NCDC Cholera Situation Report Epi Week 9, 2025 (latest public state-level table, as of 2 March 2025), PDF p. 6 (Table 7). NCDC Weekly Epidemiological Report Week 35, 2026 publishes only national totals for 2026 (3,810 suspected cases, 58 deaths YTD). DHS-suppressed values and states not listed in the NCDC cholera table are shown as —, not zero."
      >
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            <SubHead title="Childhood immunization" note="Children aged 12–23 months" />
            <MetricTable rows={immRows} caption={"Immunization indicators for " + st.state} />
          </div>
          <div className="lg:col-span-2">
            <SubHead title="Immunization vs state average" note="2025–26 Mini DHS · average = unweighted mean of 37 states" />
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={imm} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 2" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: textColor, fontSize: 10 }} stroke={gridColor} interval={0} />
                  <YAxis domain={[0, 100]} tick={axisTick} stroke={gridColor} width={36} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v: unknown, n: unknown) => [fmtPct(Number(v), 1), n === "s" ? st.state : "State average"]}
                  />
                  <Legend formatter={(v) => (v === "s" ? st.state : "37-state average")} wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="s" fill={accent} radius={[1, 1, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="n" fill={muted} radius={[1, 1, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <SubHead title="Malaria prevention, treatment & prevalence" />
            <MetricTable rows={malRows} caption={"Malaria indicators for " + st.state} />
          </div>
          <div>
            <SubHead title="Cholera surveillance" note="Latest public state table, Epi Week 1–9 2025" />
            <MetricTable rows={cholRows} caption={"Cholera indicators for " + st.state} />
          </div>
        </div>
      </PanelShell>
    );
  };

  return (
    <div className="space-y-4">
      {/* State header bar */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px]" aria-label="State header">
        <div className="px-4 sm:px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono-data text-[11px] uppercase tracking-wider text-[var(--cg-text-muted)]">State detail</p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-2xl font-bold text-[var(--cg-text)]">{st.state}</h2>
              <span className="font-mono-data text-xs px-1.5 py-0.5 border border-[var(--cg-border-strong)] text-[var(--cg-text)]">{st.state_code}</span>
              <span className="text-xs text-[var(--cg-text-muted)]">{st.zone} zone</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="state-profile-select" className="text-xs text-[var(--cg-text-muted)]">
              State
            </label>
            <select
              id="state-profile-select"
              value={st.state_code}
              onChange={(e) => onChangeState(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-sm rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)] max-w-full"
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
              className="min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)] text-xs font-semibold hover:border-[var(--cg-accent)]"
            >
              View on Nigeria Map
            </button>
          </div>
        </div>
        <dl className="grid grid-cols-2 lg:grid-cols-4 border-t border-[var(--cg-border)]">
          {headline.map((h, i) => (
            <div
              key={h.label}
              className={
                "px-4 sm:px-5 py-3 border-[var(--cg-border)] " +
                (i % 2 === 1 ? "border-l " : "") +
                (i >= 2 ? "border-t lg:border-t-0 " : "") +
                (i === 2 ? "lg:border-l" : "")
              }
            >
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">{h.label}</dt>
              <dd className="mt-1 text-xl font-mono-data font-semibold text-[var(--cg-text)]">{h.value}</dd>
              <dd className="mt-0.5 text-[11px] font-mono-data text-[var(--cg-text-muted)]">{h.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Metric-group selector: dropdown on small screens, tab bar from sm up */}
      <div className="sm:hidden">
        <label htmlFor="state-group-select" className="block text-xs text-[var(--cg-text-muted)] mb-1">
          Metric group
        </label>
        <select
          id="state-group-select"
          value={group}
          onChange={(e) => selectGroup(e.target.value as StateMetricGroup)}
          className="w-full min-h-[44px] px-3 py-2 text-sm rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)]"
        >
          {GROUPS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label} — {g.hint}
            </option>
          ))}
        </select>
      </div>
      <div
        role="tablist"
        aria-label="State metric groups"
        className="hidden sm:flex border border-[var(--cg-border)] bg-[var(--cg-surface)] rounded-[2px]"
      >
        {GROUPS.map((g, idx) => {
          const active = g.id === group;
          return (
            <button
              key={g.id}
              id={"state-tab-" + g.id}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls={"state-panel-" + g.id}
              tabIndex={active ? 0 : -1}
              onClick={() => selectGroup(g.id)}
              onKeyDown={(e) => onTabKey(e, idx)}
              className={
                "flex-1 min-h-[48px] px-4 py-2 text-left border-b-2 transition-colors " +
                (idx > 0 ? "border-l border-l-[var(--cg-border)] " : "") +
                (active
                  ? "border-b-[var(--cg-accent)] bg-[var(--cg-surface-alt)]"
                  : "border-b-transparent hover:bg-[var(--cg-surface-alt)]")
              }
            >
              <span className="block text-sm font-semibold text-[var(--cg-text)]">{g.label}</span>
              <span className="block text-[11px] text-[var(--cg-text-muted)]">{g.hint}</span>
            </button>
          );
        })}
      </div>

      {group === "insurance" && insurancePanel()}
      {group === "facilities" && facilitiesPanel()}
      {group === "budget" && budgetPanel()}
      {group === "population" && populationPanel()}
      {group === "diseases" && diseasesPanel()}
    </div>
  );
}
