import { useMemo, useState } from "react";
import type { StateMetricKey, StateRecord } from "../types";
import { fmtDec, fmtInt, fmtNairaPerPerson, fmtPct } from "../utils/format";

interface Props {
  states: StateRecord[];
  onSelectState: (stateCode: string) => void;
}

interface BarMetric {
  key: StateMetricKey;
  label: string;
  shortLabel: string;
  format: (v: number | null | undefined) => string;
}

const BAR_METRICS: BarMetric[] = [
  {
    key: "people_per_primary",
    label: "People per listed primary facility",
    shortLabel: "People / primary facility",
    format: (v) => fmtInt(v),
  },
  {
    key: "facilities_per_100k",
    label: "Facilities per 100,000 people",
    shortLabel: "Facilities / 100k",
    format: (v) => fmtDec(v, 2),
  },
  {
    key: "insurance_coverage_pct_q3_2026",
    label: "Insurance coverage, Q3 2026",
    shortLabel: "Insurance coverage",
    format: (v) => fmtPct(v, 2),
  },
  {
    key: "budget_2026_per_person_naira",
    label: "Approved 2026 health budget per person",
    shortLabel: "Budget / person 2026",
    format: (v) => fmtNairaPerPerson(v),
  },
  {
    key: "spending_h1_2026_per_person_naira",
    label: "H1 2026 health spending per person",
    shortLabel: "H1 spend / person 2026",
    format: (v) => fmtNairaPerPerson(v),
  },
];

const ZONE_COLORS: Record<string, string> = {
  "North Central": "#0F766E",
  "North East": "#B45309",
  "North West": "#6D28D9",
  "South East": "#BE123C",
  "South South": "#2563EB",
  "South West": "#4D7C0F",
};

export function DashboardCharts({ states, onSelectState }: Props) {
  const [metricKey, setMetricKey] = useState<StateMetricKey>("people_per_primary");
  const [order, setOrder] = useState<"high" | "low">("high");
  const metric = BAR_METRICS.find((m) => m.key === metricKey) ?? BAR_METRICS[0];

  const ranked = useMemo(() => {
    const rows = states.filter((s) => s[metric.key] !== null && s[metric.key] !== undefined);
    return [...rows].sort((a, b) => {
      const diff = (b[metric.key] as number) - (a[metric.key] as number);
      return order === "high" ? diff : -diff;
    });
  }, [states, metric.key, order]);

  const barRows = ranked.slice(0, 8);
  const maxBar = Math.max(...barRows.map((s) => s[metric.key] as number), 1);

  const scatterStates = useMemo(
    () =>
      states.filter(
        (s) =>
          s.budget_2026_per_person_naira !== null &&
          s.budget_2026_per_person_naira !== undefined &&
          s.insurance_coverage_pct_q3_2026 !== null &&
          s.insurance_coverage_pct_q3_2026 !== undefined
      ),
    [states]
  );

  const maxBudget = Math.max(...scatterStates.map((s) => s.budget_2026_per_person_naira as number), 1);
  const maxCoverage = Math.max(...scatterStates.map((s) => s.insurance_coverage_pct_q3_2026 as number), 1);
  const xMax = Math.max(10000, Math.ceil(maxBudget / 10000) * 10000);
  const yMax = Math.max(20, Math.ceil(maxCoverage / 10) * 10);
  const maxPop = Math.max(...scatterStates.map((s) => s.population_2023), 1);

  const W = 660;
  const H = 360;
  const padL = 58;
  const padR = 20;
  const padT = 18;
  const padB = 52;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xTicks = Array.from({ length: 5 }, (_, i) => (xMax / 4) * i);
  const yTicks = Array.from({ length: 5 }, (_, i) => (yMax / 4) * i);

  return (
    <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {/* Ranking bars */}
      <div className="bg-white border border-stone-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-serif-editorial font-bold text-black">State Ranking</h2>
            <p className="mt-0.5 text-xs text-stone-600">
              Click a bar to open that state profile. {ranked.length < states.length ? `${states.length - ranked.length} states have no published value and are excluded.` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="bar-metric" className="sr-only">
              Ranking measure
            </label>
            <select
              id="bar-metric"
              value={metricKey}
              onChange={(e) => setMetricKey(e.target.value as StateMetricKey)}
              className="min-h-[44px] rounded-md border border-stone-300 bg-white px-3 py-2 text-xs text-black focus:border-[#0F766E] focus:outline-none"
            >
              {BAR_METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.shortLabel}
                </option>
              ))}
            </select>
            <div className="inline-flex rounded-md border border-stone-300 overflow-hidden">
              <button
                type="button"
                onClick={() => setOrder("high")}
                className={`min-h-[44px] px-3 text-xs font-medium ${
                  order === "high" ? "bg-[#0F766E] text-white" : "bg-white text-black"
                }`}
              >
                Highest
              </button>
              <button
                type="button"
                onClick={() => setOrder("low")}
                className={`min-h-[44px] px-3 text-xs font-medium border-l border-stone-300 ${
                  order === "low" ? "bg-[#0F766E] text-white" : "bg-white text-black"
                }`}
              >
                Lowest
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          {barRows.map((s) => {
            const value = s[metric.key] as number;
            const pct = Math.max(2, (value / maxBar) * 100);
            return (
              <button
                key={s.state_code}
                type="button"
                onClick={() => onSelectState(s.state_code)}
                className="group grid min-h-[44px] w-full grid-cols-[92px_minmax(0,1fr)_92px] sm:grid-cols-[120px_minmax(0,1fr)_112px] items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-stone-50"
              >
                <span className="truncate text-xs sm:text-sm font-medium text-[#0F766E] group-hover:underline">
                  {s.state}
                </span>
                <span className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-[#0F766E] group-hover:bg-[#115E59]"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="text-right text-xs sm:text-sm font-medium tabular-nums">{metric.format(value)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Budget vs insurance scatter */}
      <div className="bg-white border border-stone-200 rounded-lg p-5">
        <div>
          <h2 className="text-lg font-serif-editorial font-bold text-black">
            Budget per Person vs Insurance Coverage
          </h2>
          <p className="mt-0.5 text-xs text-stone-600">
            2026 approved health budget per person against Q3 2026 insurance coverage. Click a point to open the state.
            {scatterStates.length < states.length
              ? ` ${states.length - scatterStates.length} states with no 2026 budget are left out.`
              : ""}
          </p>
        </div>

        <div className="mt-3 overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="min-w-[560px] w-full h-auto"
            role="img"
            aria-label="Scatter plot of approved 2026 health budget per person and Q3 2026 health insurance coverage by state"
          >
            <rect x="0" y="0" width={W} height={H} fill="#FFFFFF" />
            {yTicks.map((t) => {
              const y = padT + plotH - (t / yMax) * plotH;
              return (
                <g key={`y-${t}`}>
                  <line x1={padL} x2={padL + plotW} y1={y} y2={y} stroke="#E7E5E4" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#57534E">
                    {t.toFixed(0)}%
                  </text>
                </g>
              );
            })}
            {xTicks.map((t) => {
              const x = padL + (t / xMax) * plotW;
              return (
                <g key={`x-${t}`}>
                  <line x1={x} x2={x} y1={padT} y2={padT + plotH} stroke="#F5F5F4" strokeWidth="1" />
                  <text x={x} y={padT + plotH + 18} textAnchor="middle" fontSize="11" fill="#57534E">
                    ₦{Math.round(t / 1000)}k
                  </text>
                </g>
              );
            })}
            <line x1={padL} x2={padL} y1={padT} y2={padT + plotH} stroke="#A8A29E" strokeWidth="1" />
            <line x1={padL} x2={padL + plotW} y1={padT + plotH} y2={padT + plotH} stroke="#A8A29E" strokeWidth="1" />
            <text x={padL + plotW / 2} y={H - 10} textAnchor="middle" fontSize="12" fontWeight="600" fill="#1C1917">
              Approved 2026 health budget per person
            </text>
            <text
              x={14}
              y={padT + plotH / 2}
              textAnchor="middle"
              transform={`rotate(-90 14 ${padT + plotH / 2})`}
              fontSize="12"
              fontWeight="600"
              fill="#1C1917"
            >
              Insurance coverage Q3 2026
            </text>

            {scatterStates.map((s) => {
              const budget = s.budget_2026_per_person_naira as number;
              const cov = s.insurance_coverage_pct_q3_2026 as number;
              const cx = padL + (budget / xMax) * plotW;
              const cy = padT + plotH - (cov / yMax) * plotH;
              const r = 4 + Math.sqrt(s.population_2023 / maxPop) * 8;
              const color = ZONE_COLORS[s.zone] ?? "#0F766E";
              return (
                <g
                  key={s.state_code}
                  role="button"
                  tabIndex={0}
                  aria-label={`${s.state}: budget ${fmtNairaPerPerson(budget)} per person, insurance coverage ${fmtPct(cov, 2)}`}
                  onClick={() => onSelectState(s.state_code)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectState(s.state_code);
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <title>
                    {s.state}: {fmtNairaPerPerson(budget)} per person, {fmtPct(cov, 2)} insured
                  </title>
                  <circle cx={cx} cy={cy} r={r} fill={color} fillOpacity="0.72" stroke="#FFFFFF" strokeWidth="1.2" />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
          {Object.entries(ZONE_COLORS).map(([zone, color]) => (
            <span key={zone} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
              {zone}
            </span>
          ))}
          <span className="text-stone-500">Bubble size shows state population.</span>
        </div>
      </div>
    </section>
  );
}
