import type { StateRecord } from "../types";
import { fmtDec, fmtInt, fmtNairaCompact, fmtNairaPerPerson, fmtPct } from "../utils/format";

interface Props {
  states: StateRecord[];
  selectedStateCode: string;
  onChangeState: (code: string) => void;
  onOpenMapForState: (code: string) => void;
}

export function StateProfile({ states, selectedStateCode, onChangeState, onOpenMapForState }: Props) {
  const st = states.find((s) => s.state_code === selectedStateCode) ?? states[0];
  if (!st) return null;

  const levelRows = [
    { label: "Primary", count: st.facilities_primary },
    { label: "Secondary", count: st.facilities_secondary },
    { label: "Tertiary", count: st.facilities_tertiary },
    { label: "Missing level", count: st.facilities_missing_level },
  ];

  const ownershipRows = [
    { label: "Public (explicitly tagged)", count: st.ownership_public },
    { label: "Private (explicitly tagged)", count: st.ownership_private },
    { label: "Faith-based (explicitly tagged)", count: st.ownership_faith_based },
    { label: "NGO / CBO (explicitly tagged)", count: st.ownership_ngo },
    { label: "Unknown ownership in WHO RDHUB", count: st.ownership_unknown },
  ];

  const insDelta =
    st.insurance_enrolled_q3_2026 !== null && st.insurance_enrolled_q3_2025 !== null
      ? st.insurance_enrolled_q3_2026 - st.insurance_enrolled_q3_2025
      : null;

  const missingBudgetReason =
    st.state === "FCT"
      ? "FCT is not covered in BudgIT's 36-state Subnational Health Expenditure Report."
      : "No H1 2026 Budget Implementation Report (BIR) published as of August 2026 (left blank, never zero).";

  return (
    <div className="space-y-6">
      {/* Selector bar */}
      <div className="bg-white border border-stone-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <label htmlFor="state-selector" className="block text-xs font-medium uppercase tracking-wider text-stone-600">
            Select State or FCT
          </label>
          <select
            id="state-selector"
            value={st.state_code}
            onChange={(e) => onChangeState(e.target.value)}
            className="mt-1.5 min-h-[44px] w-full sm:w-72 rounded-md border border-stone-300 bg-white px-3 py-2 text-base font-medium text-black focus:border-[#0F766E] focus:outline-none"
          >
            {states.map((s) => (
              <option key={s.state_code} value={s.state_code}>
                {s.state} ({s.zone})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-sm text-stone-600">
            <span className="font-medium text-black">{st.state}</span> · {st.zone} · Pop. (2023 proj.):{" "}
            <span className="font-semibold text-black tabular-nums">{fmtInt(st.population_2023)}</span>
          </div>
          <button
            type="button"
            onClick={() => onOpenMapForState(st.state_code)}
            className="min-h-[44px] px-4 py-2 rounded-md bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59] transition-colors"
          >
            View on Access Map
          </button>
        </div>
      </div>

      {/* State KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-stone-600">Located Facilities (2026)</p>
          <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums">{fmtInt(st.facilities_total)}</p>
          <p className="mt-1 text-xs text-stone-600">
            {fmtDec(st.facilities_per_100k, 2)} per 100k ({fmtInt(st.people_per_facility)} people / facility)
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-stone-600">Primary Facilities (2026)</p>
          <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums">{fmtInt(st.facilities_primary)}</p>
          <p className="mt-1 text-xs text-stone-600">
            {fmtInt(st.people_per_primary)} people / primary · {fmtInt(st.ownership_public_primary)} tagged public
            primary
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-stone-600">Insurance Coverage (Q3 2026)</p>
          <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums text-[#0F766E]">
            {fmtPct(st.insurance_coverage_pct_q3_2026, 2)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {fmtInt(st.insurance_enrolled_q3_2026)} enrolled · {fmtInt(st.uninsured_people_q3_2026_vs_2023_pop)}{" "}
            uninsured (Q3 2026 vs 2023 pop)
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-lg p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-stone-600">Approved Budget (2026)</p>
          <p className="mt-2 text-3xl font-serif-editorial font-bold tabular-nums">
            {fmtNairaCompact(st.approved_budget_2026_naira)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {st.budget_2026_per_person_naira !== null
              ? `${fmtNairaPerPerson(st.budget_2026_per_person_naira)} per person (2023 pop)`
              : "Not published in BudgIT 2026"}
          </p>
        </div>
      </div>

      {/* Financing & Insurance detail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-stone-200 rounded-lg p-6">
          <h2 className="text-lg font-serif-editorial font-bold text-black">
            Health Budget &amp; Actual Spending (2025–2026)
          </h2>
          {st.approved_budget_2026_naira === null ? (
            <div className="mt-4 rounded-md bg-stone-50 border border-stone-200 p-4 text-sm text-stone-700">
              <p className="font-medium text-black">No 2026 budget or H1 2026 spending figure published.</p>
              <p className="mt-1 text-xs text-stone-600">{missingBudgetReason}</p>
            </div>
          ) : null}

          <dl className="mt-4 divide-y divide-stone-100 text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Approved Health Budget (2026)</dt>
              <dd className="font-semibold tabular-nums text-right">
                {fmtNairaCompact(st.approved_budget_2026_naira)} ({fmtNairaPerPerson(st.budget_2026_per_person_naira)}/person)
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Actual Health Spending (H1 2026)</dt>
              <dd className="font-semibold tabular-nums text-right">
                {fmtNairaCompact(st.spending_h1_2026_naira)} ({fmtNairaPerPerson(st.spending_h1_2026_per_person_naira)}/person)
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">H1 2026 Share of Annual Budget Spent</dt>
              <dd className="font-medium tabular-nums text-right">{fmtPct(st.h1_2026_execution_pct, 2)}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Health Fiscal Priority (H1 2026 share of total spend)</dt>
              <dd className="font-medium tabular-nums text-right">
                {fmtPct(st.health_fiscal_priority_h1_2026_pct, 2)}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Approved Health Budget (2025, prior year)</dt>
              <dd className="tabular-nums text-right">{fmtNairaCompact(st.approved_budget_2025_naira)}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Actual Health Spending (H1 2025, prior year)</dt>
              <dd className="tabular-nums text-right">{fmtNairaCompact(st.spending_h1_2025_naira)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-stone-500">
            Source: BudgIT Nigeria Subnational Health Expenditure Report (Nov 2026),{" "}
            {st.budget_2026_source_page ?? "PDF pp. 25–26 (Table 5)"}.
          </p>
        </section>

        <section className="bg-white border border-stone-200 rounded-lg p-6">
          <h2 className="text-lg font-serif-editorial font-bold text-black">
            Health Insurance Enrolment &amp; Uninsured Gap
          </h2>
          <dl className="mt-4 divide-y divide-stone-100 text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Enrolled Population (Q3 2026)</dt>
              <dd className="font-semibold tabular-nums text-right text-[#0F766E]">
                {fmtInt(st.insurance_enrolled_q3_2026)}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Enrolled Population (Q3 2025)</dt>
              <dd className="tabular-nums text-right">{fmtInt(st.insurance_enrolled_q3_2025)}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Year-on-Year Change (Q3 2025 → Q3 2026)</dt>
              <dd className="font-medium tabular-nums text-right">
                {insDelta === null ? "—" : `${insDelta >= 0 ? "+" : ""}${fmtInt(insDelta)}`}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Coverage Rate (Q3 2026 ÷ 2023 Pop. Baseline)</dt>
              <dd className="font-semibold tabular-nums text-right">{fmtPct(st.insurance_coverage_pct_q3_2026, 2)}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-stone-600">Estimated Uninsured (2023 Pop. − Q3 2026 Enrolled)</dt>
              <dd className="font-semibold tabular-nums text-right">
                {fmtInt(st.uninsured_people_q3_2026_vs_2023_pop)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-stone-500">
            Source: JAR 2026 Statistical Book ({st.insurance_2026_source_page ?? "PDF p. 289, Figure 175"}) &amp; NHIA Q3
            2025 Table. Coverage uses 2023 NBS population projection as denominator.
          </p>
        </section>
      </div>

      {/* Facility level, ownership & data quality */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-stone-200 rounded-lg p-6">
          <h2 className="text-lg font-serif-editorial font-bold text-black">Facilities by Level (WHO RDHUB 2026)</h2>
          <div className="mt-4 space-y-3">
            {levelRows.map((row) => {
              const pct = st.facilities_total > 0 ? (row.count / st.facilities_total) * 100 : 0;
              return (
                <div key={row.label}>
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-700">{row.label}</span>
                    <span className="font-medium tabular-nums">
                      {fmtInt(row.count)} ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                    <div className="h-full bg-[#0F766E] rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white border border-stone-200 rounded-lg p-6">
          <h2 className="text-lg font-serif-editorial font-bold text-black">
            Recorded Ownership &amp; Data Quality (WHO RDHUB 2026)
          </h2>
          <dl className="mt-4 divide-y divide-stone-100 text-sm">
            {ownershipRows.map((r) => (
              <div key={r.label} className="py-2 flex justify-between gap-4">
                <dt className="text-stone-700">{r.label}</dt>
                <dd className="font-medium tabular-nums">{fmtInt(r.count)}</dd>
              </div>
            ))}
            <div className="py-2 flex justify-between gap-4">
              <dt className="text-stone-700">Valid Coordinates (within Nigeria bounds)</dt>
              <dd className="font-medium tabular-nums">
                {fmtInt(st.valid_coordinates)} / {fmtInt(st.facilities_total)} ({fmtPct(st.valid_coordinate_pct, 1)})
              </dd>
            </div>
            <div className="py-2 flex justify-between gap-4">
              <dt className="text-stone-700">Missing Facility Type</dt>
              <dd className="font-medium tabular-nums">{fmtInt(st.missing_type)}</dd>
            </div>
            <div className="py-2 flex justify-between gap-4">
              <dt className="text-stone-700">Missing Operating Status</dt>
              <dd className="font-medium tabular-nums">{fmtInt(st.missing_operating_status)} (100%)</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
