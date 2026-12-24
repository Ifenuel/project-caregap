import type { SummaryData } from "../types";
import { safeExternalUrl } from "../utils/sanitize";
import { fmtInt } from "../utils/format";

interface Props {
  summary: SummaryData;
}

const MEASURES = [
  {
    name: "Located facilities per 100,000 people (2026 / 2023 Pop.)",
    def: "(Facilities in the FMOH NHFR base registry via GRID3 v4.0 Oct 2026, plus supplemental unmatched WHO Africa RDHUB Dec 2026 records, ÷ NBS 2023 projected state population) × 100,000.",
  },
  {
    name: "Public primary facilities vs. All primary facilities",
    def: "The FMOH NHFR base registry (via GRID3 v4.0) supplies ownership for its 48,619 facilities, and 8,395 unmatched WHO Africa RDHUB records are kept as supplemental rows, giving Public/Private ownership coverage of 84.3% (32,134 Public, 15,910 Private). CareGap NG still reports All Primary and explicitly tagged Public Primary separately without assuming Unknown equals Public.",
  },
  {
    name: "Coordinate coverage & bounds check",
    def: "46,683 of 57,015 facilities carry valid Nigeria-bounded coordinates (81.88%), including 159 FMOH NHFR records whose missing coordinates were filled from a matched WHO Africa RDHUB record. The 10,332 facilities without valid coordinates are explicitly flagged (has_coordinates=false, coordinate_flag=missing, blank lat/lon) and never fabricated or set to 0,0.",
  },
  {
    name: "Approved 2026 state health budgets (35 states)",
    def: "34 states from BudgIT Subnational Health Expenditure Report (Nov 2026, PDF p. 25, Table 5, total ₦3.07tn) plus Osun State's verified 2026 Original Approved Health Budget (₦59.23bn, NCOA 052100000000) from Osun State Government Q1 2026 BIR (Table 4, PDF p. 17), bringing the verified 35-state total to ₦3.13tn.",
  },
  {
    name: "H1 2026 actual health spending (34 states)",
    def: "Published H1 2026 actual health expenditure from BudgIT Subnational Report (Nov 2026, PDF p. 26, Table 5, total ₦621.34bn across 34 states). Rivers, Osun, and FCT remain blank (—) — Q1 2026 Osun spending is never mixed into the H1 2026 column.",
  },
  {
    name: "Health insurance coverage (Q3 2026 & Q3 2025)",
    def: "Q3 2026 state enrolment from JAR 2026 Statistical Book Figure 175 (PDF p. 289, national total: 24,098,965 across 36 states + FCT), divided by NBS 2023 projected population. Q3 2025 enrolment from NHIA Slide 6 (21,101,156) is kept in a separate column.",
  },
  {
    name: "Facility readiness indicators (NHFS 2023)",
    def: "Official NBS / FMOH National Health Facility Survey (NHFS) 2023 published state tables (download/1094) covering all 36 states + FCT: Average Proportion of Essential Drugs Available (national: 35.02%), Basic Medical Equipment, and Antenatal Care Services.",
  },
  {
    name: "State boundary polygons (ADM1)",
    def: "Official geoBoundaries gbOpen Nigeria ADM1 boundaries (source: GRID3, CC BY 4.0, 37 polygons) matched 37/37 to canonical ISO state codes and simplified cleanly to 89 KB for instant client-side rendering.",
  },
];

export function NotesAndSources({ summary }: Props) {
  return (
    <div className="space-y-6">
      {/* Core Analytical Rule */}
      <section className="bg-[var(--cg-surface)] border-l-4 border-l-[var(--cg-accent)] border border-[var(--cg-border)] rounded-[2px] p-4">
        <h2 className="text-base font-semibold text-[var(--cg-text)]">
          Core Rule: Facility Presence Is Not Quality or Readiness
        </h2>
        <p className="mt-1 text-xs text-[var(--cg-text-muted)] leading-relaxed">
          A plotted point or count in the WHO Africa RDHUB Harmonised Facility List confirms only that a facility record
          exists in the national directory. It does not prove the facility is open today, staffed, equipped, or stocked.
          That is why CareGap NG pairs 2026 facility counts with official 2023 NBS/FMOH NHFS state readiness indicators
          (showing a 35.02% national essential drugs availability average) and leaves every unreported figure blank (—).
        </p>
      </section>

      {/* Online Official-Source Verification Log for Blank Cells */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 space-y-2.5">
        <h3 className="text-sm font-semibold text-[var(--cg-text)]">
          Data Gaps &amp; Official Online Verification Log (Dec 24, 2026)
        </h3>
        <ul className="list-disc pl-5 space-y-1.5 text-xs text-[var(--cg-text-muted)] leading-relaxed">
          <li>
            <strong className="text-[var(--cg-text)]">Osun State (2026 Budget Found; H1 Spending Blank):</strong>{" "}
            Searched <span className="font-mono-data">osunstate.gov.ng</span> and retrieved Osun&apos;s official Q1 2026
            Budget Implementation Report (Table 4, p. 17), verifying Osun&apos;s 2026 Original Approved Health Budget at{" "}
            <span className="font-mono-data">₦59,228,722,510.00</span>. No Q2/H1 2026 BIR is published yet, so H1 2026
            spending remains blank (—).
          </li>
          <li>
            <strong className="text-[var(--cg-text)]">Rivers State (2026 Total Health Budget &amp; H1 Spending Blank):</strong>{" "}
            Searched <span className="font-mono-data">moic.rv.gov.ng</span> and{" "}
            <span className="font-mono-data">riversstate.gov.ng</span>. The 2026 Budget Statement publishes a proposed
            capital allocation of <span className="font-mono-data">₦105.43bn</span> for Healthcare Delivery (excluding
            recurrent personnel/overhead), and the 2026 budget was signed in September 2026 with no H1 2026 BIR. Both
            total approved 2026 health budget and H1 2026 spending remain blank (—) rather than mixing capital-only
            proposals with total approved budgets.
          </li>
          <li>
            <strong className="text-[var(--cg-text)]">FCT (Subnational State Budget Blank):</strong> Searched{" "}
            <span className="font-mono-data">fcta.gov.ng</span> and{" "}
            <span className="font-mono-data">budgetoffice.gov.ng</span>. FCT operates under a separate Federal Capital
            Territory Statutory Appropriation Act outside BudgIT&apos;s 36-state subnational series; left blank (—).
          </li>
          <li>
            <strong className="text-[var(--cg-text)]">NHFS 2023 Facility Readiness (Populated 37/37):</strong> While raw
            facility-level NHFS 2023 microdata is restricted on the NBS catalog, the official published NBS state summary
            tables (<span className="font-mono-data">NHFS_2023_Tables.xlsx</span>, download 1094) are open and now
            integrated for all 36 states + FCT.
          </li>
          <li>
            <strong className="text-[var(--cg-text)]">FMOH NHFR Merge &amp; Unlocated Facilities:</strong> Direct{" "}
            <span className="font-mono-data">hfr.health.gov.ng</span> was misrouted/404 on Dec 24, 2026; official FMOH
            NHFR 2026 &amp; 2024 records were retrieved via GRID3 NGA Health Facilities v4.0 (HDX, Oct 22, 2026),
            used as the base registry (48,619 unique FMOH NHFR facilities after internal deduplication). New Adeoyo State
            Hospital (GRID3 v2 source record) is included alongside Adeoyo Teaching Hospital. 11,223 base records matched
            a WHO Africa RDHUB record, and the 8,395 unmatched WHO records were appended as supplemental rows (57,015
            total), with 10,332 facilities lacking coordinates explicitly flagged and left blank.
          </li>
        </ul>
      </section>

      {/* Definitions */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
        <h3 className="text-sm font-semibold text-[var(--cg-text)] mb-3">
          Metric Definitions &amp; Methodology
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {MEASURES.map((m) => (
            <div
              key={m.name}
              className="p-3 bg-[var(--cg-surface-alt)] border border-[var(--cg-border)] rounded-[2px]"
            >
              <p className="text-xs font-semibold text-[var(--cg-text)]">{m.name}</p>
              <p className="mt-1 text-xs text-[var(--cg-text-muted)] leading-relaxed">{m.def}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Automated Validation Checks */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px]">
        <div className="p-4 border-b border-[var(--cg-border)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--cg-text)]">
              Automated Data Validation Report
            </h3>
            <p className="text-xs text-[var(--cg-text-muted)]">
              Generated by <span className="font-mono-data">scripts/validate_data.py</span>
            </p>
          </div>
          <span className="font-mono-data text-xs font-semibold px-2.5 py-1 bg-[var(--cg-accent-soft)] text-[var(--cg-accent)] border border-[var(--cg-accent)]">
            {fmtInt(summary.validation.checks_passed)} / {fmtInt(summary.validation.checks_total)} CHECKS PASSED
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[600px]">
            <thead>
              <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase text-[var(--cg-text-muted)]">
                <th className="py-2 px-4">Check</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-4">Verified Output</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cg-border)]">
              {summary.validation.checks.map((c) => (
                <tr key={c.name}>
                  <td className="py-2 px-4 font-mono-data text-[11px]">{c.name}</td>
                  <td className="py-2 px-3 font-mono-data text-[11px] font-semibold text-[var(--cg-accent)]">
                    {c.passed ? "PASS" : "FAIL"}
                  </td>
                  <td className="py-2 px-4 text-[var(--cg-text-muted)]">{c.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Source Manifest & SHA-256 Hashes */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px]">
        <div className="p-4 border-b border-[var(--cg-border)]">
          <h3 className="text-sm font-semibold text-[var(--cg-text)]">
            Raw Source Manifest &amp; SHA-256 Provenance ({summary.manifest.length} Sources)
          </h3>
          <p className="text-xs text-[var(--cg-text-muted)]">
            Loaded directly from <span className="font-mono-data">raw/manifest.csv</span>.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[780px]">
            <thead>
              <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase text-[var(--cg-text-muted)]">
                <th className="py-2 px-3">Source</th>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">SHA-256 / File</th>
                <th className="py-2 px-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cg-border)]">
              {summary.manifest.map((m, idx) => (
                <tr key={`${m.file_name}-${idx}`}>
                  <td className="py-2.5 px-3">
                    {(() => {
                      const safeUrl = safeExternalUrl(m.source_url);
                      return safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[var(--cg-accent)] hover:underline"
                        >
                          {m.source_name}
                        </a>
                      ) : (
                        <span className="font-medium">{m.source_name}</span>
                      );
                    })()}
                  </td>
                  <td className="py-2.5 px-3 font-mono-data whitespace-nowrap">{m.download_date}</td>
                  <td className="py-2.5 px-3 font-mono-data whitespace-nowrap">{m.status}</td>
                  <td className="py-2.5 px-3 font-mono-data text-[10px] text-[var(--cg-text-muted)]">
                    <span className="block text-[var(--cg-text)]">{m.file_name || "—"}</span>
                    {m.sha256 ? `${m.sha256.slice(0, 16)}…` : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-[var(--cg-text-muted)] max-w-xs">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
