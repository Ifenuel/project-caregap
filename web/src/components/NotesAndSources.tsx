import type { SummaryData } from "../types";
import { fmtInt } from "../utils/format";

interface Props {
  summary: SummaryData;
}

const MEASURES = [
  {
    name: "All facilities per 100,000 people",
    def: "(Located facilities in WHO Africa RDHUB, Dec 2026 ÷ NBS 2023 projected state population) × 100,000.",
  },
  {
    name: "Public primary facilities per 100,000 people",
    def: "(Explicitly tagged Public + Primary facilities ÷ NBS 2023 population) × 100,000. Only 42 records are explicitly tagged Public Primary and 98.29% of records carry Unknown ownership. CareGap NG therefore reports people per listed primary facility and shows the tagged Public Primary count separately. Unknown ownership is never treated as Public.",
  },
  {
    name: "State boundary polygons",
    def: "37 ADM1 polygons (36 states and FCT) from GeoBoundaries NGA ADM1, sourced from GRID3 (CC BY 4.0). Used for the state choropleth and state selection on the Access Map.",
  },
  {
    name: "Share of facilities with valid coordinates",
    def: "Valid Nigeria-bounded coordinates (4.15°N–13.95°N, 2.65°E–14.70°E) as a share of records in dim_facility (19,618 / 19,618 = 100%) and against the WHO published headline (19,618 / 20,732 = 94.63%).",
  },
  {
    name: "Public, private, faith-based, and NGO / CBO facility counts",
    def: "Direct counts from WHO RDHUB OWNERSHIP codes: PUBLIC (159), PRIVATE (38), FBO (15), CBO/NGO (124), and UNKNOWN (19,282).",
  },
  {
    name: "Insurance coverage count and coverage rate",
    def: "Q3 2026 state enrolment from JAR 2026 Figure 175 (national total: 24,098,965 across 36 states + FCT), divided by the NBS 2023 projected population baseline. Q3 2025 enrolment from NHIA Slide 6 (21,101,156) is kept in a separate column for year-on-year comparison.",
  },
  {
    name: "Uninsured people (Q3 2026 vs 2023 population baseline)",
    def: "NBS 2023 projected state population minus Q3 2026 state health insurance enrolment. Both years are always labeled explicitly; population growth between 2023 and 2026 means actual uninsured headcounts are likely higher.",
  },
  {
    name: "Approved 2026 health budget per person",
    def: "Approved 2026 state health budget in Naira (BudgIT Nov 2026, PDF p. 25, Table 5) divided by NBS 2023 projected state population. Calculated only for the 34 states with published figures.",
  },
  {
    name: "H1 2026 health spending per person",
    def: "Actual January–June 2026 state health expenditure in Naira (BudgIT Nov 2026, PDF p. 26, Table 5) divided by NBS 2023 projected state population. Calculated only where the state published H1 2026 Budget Implementation Reports.",
  },
  {
    name: "Missing values rule",
    def: "Every missing official value remains blank (empty string in CSV, null in JSON, — in the UI). Missing values are never shown as zero, interpolated, or replaced with national averages.",
  },
];

export function NotesAndSources({ summary }: Props) {
  const { validation, manifest, headlines } = summary;

  return (
    <div className="space-y-6">
      {/* Core rule callout */}
      <section className="bg-white border-l-4 border-[#0F766E] border-t border-r border-b border-stone-200 rounded-lg p-6">
        <h2 className="text-xl font-serif-editorial font-bold text-black">
          Core Analytical Rule: Facility Presence Is Not Quality or Readiness
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-800">
          A point on a map confirms only that a facility appears in the WHO Africa RDHUB Harmonised Facility List. It
          does not confirm that the facility is open, staffed, supplied with essential medicines, powered, or capable of
          delivering emergency obstetric or primary care. Because the National Health Facility Survey (NHFS) 2023
          microdata are restricted on the NBS catalog, facility readiness is intentionally excluded from Release 1 rather
          than guessed from facility counts.
        </p>
      </section>

      {/* Measure definitions */}
      <section className="bg-white border border-stone-200 rounded-lg p-6">
        <h2 className="text-xl font-serif-editorial font-bold text-black">Measure Definitions</h2>
        <dl className="mt-4 divide-y divide-stone-100 text-sm">
          {MEASURES.map((m) => (
            <div key={m.name} className="py-3 grid grid-cols-1 md:grid-cols-3 gap-2">
              <dt className="font-semibold text-black">{m.name}</dt>
              <dd className="md:col-span-2 text-stone-700 leading-relaxed">{m.def}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Data Quality & Published Gaps */}
      <section className="bg-white border border-stone-200 rounded-lg p-6">
        <h2 className="text-xl font-serif-editorial font-bold text-black">Data Quality Findings &amp; Published Gaps</h2>
        <ul className="mt-4 space-y-3 text-sm text-stone-800 list-disc pl-5 leading-relaxed">
          <li>
            <strong>Unlocated WHO RDHUB facilities ({fmtInt(headlines.who_unlocated_facilities)} records):</strong>{" "}
            WHO&apos;s Nigeria country summary reports {fmtInt(headlines.who_total_facilities)} total facilities and{" "}
            {fmtInt(headlines.who_located_facilities)} with coordinates (94.63%). The public GeoJSON endpoint returns
            only the {fmtInt(headlines.who_located_facilities)} located records. Unlocated facilities are reported in
            headline totals and never fabricated as rows.
          </li>
          <li>
            <strong>Facility ownership (98.29% Unknown) &amp; operating status (100% missing):</strong> Only 336 of{" "}
            {fmtInt(headlines.who_located_facilities)} located records carry a known ownership category (159 Public, 124
            NGO/CBO, 38 Private, 15 Faith-based), and operating status is absent across the entire Nigeria export.{" "}
            {fmtInt(headlines.missing_type_count)} records also lack facility type.
          </li>
          <li>
            <strong>State health budgets &amp; H1 2026 spending (Rivers, Osun, FCT blank):</strong> BudgIT&apos;s
            November 2026 report covers 36 states; Rivers and Osun had no H1 2026 Budget Implementation Reports as of
            August 2026, and FCT is outside BudgIT&apos;s 36-state subnational scope. All three remain blank.
          </li>
          <li>
            <strong>NHFS 2023 Facility Readiness:</strong> NBS Microdata Catalog returns &ldquo;Data Access Not
            Available&rdquo; for microdata. Excluded from Release 1.
          </li>
          <li>
            <strong>Cross-check registries (not merged):</strong> GRID3 NGA Health Facilities v4.0 (released Oct 22,
            2026) is logged as a cross-check reference only and never merged with WHO RDHUB to avoid double counting.
            FMOH&apos;s Health Facility Registry (hfr.health.gov.ng) timed out on 2026-12-24 and is logged as
            unreachable.
          </li>
          <li>
            <strong>LGA population &amp; boundaries:</strong> NBS Demographic Bulletin 2023 publishes state-level
            projections only. LGA tables report exact facility counts without fabricated LGA population denominators or
            synthetic boundary polygons.
          </li>
          <li>
            <strong>State boundaries:</strong> The Access Map uses GeoBoundaries NGA ADM1 polygons sourced from GRID3.
            The 37 state shapes make the country outline and each state clear on phone and desktop.
          </li>
        </ul>
      </section>

      {/* Automated Validation Summary */}
      <section className="bg-white border border-stone-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-serif-editorial font-bold text-black">Automated Validation Checks</h2>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#0F766E] text-white">
            {validation.checks_passed}/{validation.checks_total} PASSED
          </span>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
              <tr>
                <th className="py-2.5 px-3">Check</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {validation.checks.map((c) => (
                <tr key={c.name}>
                  <td className="py-2 px-3 font-mono text-xs whitespace-nowrap">{c.name}</td>
                  <td className="py-2 px-3 font-semibold text-[#0F766E] whitespace-nowrap">
                    {c.passed ? "PASS" : "FAIL"}
                  </td>
                  <td className="py-2 px-3 text-stone-700">{c.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Source Manifest */}
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="p-6 border-b border-stone-200">
          <h2 className="text-xl font-serif-editorial font-bold text-black">
            Source Manifest &amp; SHA-256 Hashes
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            Exact source URLs, download dates, file names, access status, and SHA-256 checksums recorded in{" "}
            <span className="font-mono">raw/manifest.csv</span>.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 font-semibold text-stone-700">
              <tr>
                <th className="py-3 pl-5 pr-3 whitespace-nowrap">Source</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 whitespace-nowrap">File / SHA-256</th>
                <th className="py-3 pl-3 pr-5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {manifest.map((m) => (
                <tr key={m.source_name} className="align-top">
                  <td className="py-3 pl-5 pr-3 font-medium text-black min-w-[200px]">
                    <a
                      href={m.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0F766E] hover:underline"
                    >
                      {m.source_name}
                    </a>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-mono">{m.status}</td>
                  <td className="py-3 px-3 whitespace-nowrap tabular-nums">{m.download_date}</td>
                  <td className="py-3 px-3 font-mono text-[11px] text-stone-600 min-w-[220px] break-all">
                    <div>{m.file_name || "—"}</div>
                    {m.sha256 ? <div className="text-stone-400 mt-0.5">{m.sha256}</div> : null}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-stone-700 min-w-[240px]">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
