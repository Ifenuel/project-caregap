import type { SummaryData } from "../types";
import { safeExternalUrl } from "../utils/sanitize";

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
    name: "Facility readiness indicators (NHFS 2025)",
    def: "FMOH / NBS National Health Facility Survey (NHFS) 2025 Report state tables 3.1, 3.3, 3.11, 3.15 and 5.16 covering all 36 states + FCT: Essential Drugs Available (national: 37.4%), Basic Medical Equipment (36.9%), Antenatal Care Services (52.6%), Oxytocin available (40.4%) and Skilled Birth Attendant including CHEW (65.6%).",
  },
  {
    name: "Disease, immunization & malaria indicators (latest public state data)",
    def: "Childhood immunization from the 2025–26 Nigeria Mini DHS (fieldwork 2025; prior wave 2024 NDHS). Malaria ITN ownership/use and prevalence from the 2025 Nigeria Malaria Indicator Survey Key Indicators Report (fieldwork Aug–Nov 2025; PDF pp. 3–4). IPTp and under-5 fever treatment remain 2024 NDHS state indicators. Cholera is the NCDC Cholera Situation Report Epi Week 1–9 2025 state table (latest public state-level release); NCDC Weekly Epidemiological Report Week 35, 2026 gives only national 2026 totals (3,810 suspected cases, 58 deaths YTD).",
  },
  {
    name: "HIV estimates (2025)",
    def: "NASCP HIV Health Sector Program Report 2025, Table 8.4 (PDF p.96), 2025 Spectrum estimates for people living with HIV and new HIV infections across all 36 states and FCT. State rows add to 1,985,284 people living with HIV and 63,569 new infections in 2025. The report's national row prints 63,589 new infections.",
  },
  {
    name: "Measles (January to October 2026)",
    def: "NCDC Measles Situation Report October 2026, Table 2 (PDF p.1): suspected and confirmed cases by state from January to October 2026. Totals: 11,506 suspected and 8,000 confirmed.",
  },
  {
    name: "Lassa fever (Epi Week 50, 2026)",
    def: "NCDC Lassa Fever Situation Report Epi Week 50 2026, Table 3 (PDF p.4): cumulative confirmed cases and deaths by state from Week 1 to Week 50 2026. Totals: 1,294 confirmed cases and 288 deaths in 26 states. States with no confirmed case are shown as 0.",
  },
  {
    name: "Child nutrition (2025-26 Mini DHS)",
    def: "HDX / DHS Program Nigeria subnational nutrition file (updated 20 December 2026), SurveyYear 2025: state percentages for children under five who are stunted, wasted and overweight across all 36 states and FCT. National stunting is 40.7%.",
  },
  {
    name: "Child mortality (2024 NDHS)",
    def: "HDX / DHS Program Nigeria subnational child mortality file (updated 20 December 2026), SurveyYear 2024: state under-five and neonatal mortality rates per 1,000 live births from the 2024 NDHS. This is the latest state-level child mortality release on HDX.",
  },
  {
    name: "Medicines and delivery equipment in facilities (NHFS 2025)",
    def: "FMOH / NBS National Health Facility Survey 2025 Report, Table 3.11 (PDF pp. 195-196) and Table 3.13 (p. 198): state totals for facilities with magnesium sulphate, working bag and mask, basic delivery equipment, and LLIN or voucher. National values: magnesium sulphate 29.9%, bag and mask 24.3%, basic delivery equipment 28.0%, LLIN or voucher 26.5%.",
  },
  {
    name: "State boundary polygons (ADM1)",
    def: "Official geoBoundaries gbOpen Nigeria ADM1 boundaries (source: GRID3, CC BY 4.0, 37 polygons) matched to all 36 states and FCT and simplified for quick map display.",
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
          A plotted point or count in the FMOH NHFR base registry (via GRID3 v4.0, Oct 2026) plus unmatched WHO Africa RDHUB records (Dec 2026) confirms only that a facility record exists in the national directory. It does not prove the facility is open today, staffed, equipped, or stocked. That is why CareGap NG pairs 2026 facility counts with official 2025 FMOH/NBS NHFS state readiness indicators (showing a 37.4% national essential drugs availability average) and leaves every unreported figure blank (—).
        </p>
      </section>

      {/* Online Official-Source Verification Log for Blank Cells */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 space-y-2.5">
        <h3 className="text-sm font-semibold text-[var(--cg-text)]">
          Data Gaps &amp; Official Online Verification Log (Dec 25, 2026)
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
            <strong className="text-[var(--cg-text)]">NHFS 2025 Facility Readiness (Populated 37/37):</strong> The FMOH / NBS National Health Facility Survey 2025 Report
            publishes state tables 3.1, 3.3, 3.11, 3.15 and 5.16 for all 36 states + FCT. These are the current
            readiness figures in the app.
          </li>
          <li>
            <strong className="text-[var(--cg-text)]">Cholera State Table (Latest Public State-Level Data: Epi Week 1–9, 2025):</strong>{" "}
            NCDC&apos;s 2025 Weekly Epidemiological Report continues national year-to-date counts (18,002 suspected cases,
            381 deaths to Week 39, 2025), and its 2026 Week 35 report gives 3,810 suspected cases and 58 deaths YTD for
            2026. No newer public state-level table was found after the Epi Week 9, 2025 Situation Report, so the state
            figures remain explicitly labelled as 2025.
          </li>
          <li>
            <strong className="text-[var(--cg-text)]">New disease and medicine tables (Added Dec 25, 2026):</strong>{" "}
            HIV 2025 state estimates come from the NASCP HIV Health Sector Program Report 2025, Table 8.4 (PDF p.96);
            measles Jan-Oct 2026 from the NCDC Measles Situation Report October 2026, Table 2 (p.1); Lassa fever Week 1-50
            2026 from the NCDC Lassa Fever Situation Report Epi Week 50 2026, Table 3 (p.4); child nutrition from the
            2025-26 Mini DHS state file; child mortality from the 2024 NDHS state file; and magnesium sulphate, bag and
            mask, basic delivery equipment and LLIN availability from NHFS 2025 Tables 3.11 and 3.13. TB and diphtheria
            were not added as state tables because I did not find a complete 37-state published table in the sources I
            checked: the NTBLCP/ASLM TB slides give only top states, and the IFRC diphtheria summary gives only leading
            states.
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

      {/* Official Sources */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px]">
        <div className="p-4 border-b border-[var(--cg-border)]">
          <h3 className="text-sm font-semibold text-[var(--cg-text)]">
            Official Sources ({summary.manifest.length} Sources)
          </h3>
          <p className="text-xs text-[var(--cg-text-muted)]">
            The public reports and datasets used in CareGap NG.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[640px]">
            <thead>
              <tr className="bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] font-semibold uppercase text-[var(--cg-text-muted)]">
                <th className="py-2 px-3">Source</th>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cg-border)]">
              {summary.manifest.map((m, idx) => (
                <tr key={`${m.source_name}-${idx}`}>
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
                  <td className="py-2.5 px-3 text-[var(--cg-text-muted)] max-w-md">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
