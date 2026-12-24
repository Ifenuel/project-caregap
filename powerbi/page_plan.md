# CareGap NG — Power BI Page Plan

Four-page analytical report built on the CareGap NG star schema (`dim_state`, `dim_lga`, `dim_facility`, `dim_population`, `fact_state_health`, `fact_facility_snapshot`).

## Page 1: National Overview
- **Header:** CareGap NG title, subtitle noting latest available years (2026 WHO RDHUB facilities, 2023 NBS population baseline, 2026/H1 2026 BudgIT budgets & spending, Q3 2026 JAR/NHIA insurance).
- **KPI Strip (6 Cards):**
  1. Published Facilities (20,732 total; 19,618 located)
  2. Located Facilities per 100k (2023 pop baseline)
  3. Insurance Coverage Q3 2026 (24.10M enrolled / 10.89% of 2023 pop)
  4. Approved Health Budget 2026 (N3.07tn across 34 reporting states)
  5. H1 2026 Actual Health Spending (N621.34bn across 34 reporting states; 20.24% of annual budget)
  6. Ownership Metadata Gap (98.29% Unknown in WHO RDHUB)
- **Visuals:**
  - Sortable State Ranking Matrix: State, Zone, Population (2023 proj.), Located Facilities, Facilities / 100k, People / Primary Facility, Insurance Coverage % (Q3 2026 vs 2023 pop), Approved Budget / Person (2026), H1 2026 Spending / Person.
  - Horizontal Bar Chart: Top & Bottom 10 States by People per Primary Facility.
  - Scatter Plot: Facilities per 100k (x-axis) vs Q3 2026 Insurance Coverage % (y-axis) to pinpoint where financial protection lags physical access.
- **Slicers:** Geopolitical Zone, State.

## Page 2: State Profile
- **Slicer:** Single-select State dropdown (all 36 states + FCT).
- **KPI Strip:** Located Facilities, Facilities per 100k, Primary Facilities, Insurance Enrolled (Q3 2026) & Uninsured Gap (vs 2023 pop), Approved 2026 Health Budget (blank for FCT, Osun, Rivers), H1 2026 Health Spending (blank for FCT, Osun, Rivers).
- **Visuals:**
  - Stacked Bar: Facilities by Level (Primary, Secondary, Tertiary, Missing).
  - Table: Facilities by Recorded Ownership Group (Public, Private, Faith-based, NGO / CBO, Unknown).
  - Clustered Bar: 2025 vs 2026 Approved Health Budget & H1 Spending (explicitly year-labeled).
  - Comparison Card: Q3 2025 vs Q3 2026 Health Insurance Enrolment.
  - Data Quality Callout: Missing Type, Unknown Ownership, Missing Operating Status, and Budget/Spending Source Page.

## Page 3: Access Map
- **Map Visual:** Azure Map or Map visual plotted by `dim_facility[latitude]` and `dim_facility[longitude]` (19,618 valid Nigeria coordinates), coloured by `facility_level` or `ownership_group`. No synthetic LGA polygons.
- **Slicers:** State, LGA, Ownership Group, Facility Level, Coordinate Flag.
- **Companion Table:** LGA Facility Breakdown (`dim_lga[state]`, `dim_lga[lga]`, Total Located Facilities, Primary, Secondary, Tertiary, Explicitly Tagged Public Primary, Unknown Ownership). Note clearly that NBS 2023 publishes state-level projections only, not LGA-level population.

## Page 4: Notes and Sources
- **Content Cards / Text Boxes:**
  - Exact measure definitions (all 9 project measures, with explicit numerator/denominator years).
  - Source manifest table (loaded from `raw/manifest.csv`) showing source URL, download date, file name, SHA-256 hash, and status.
  - Explicit Data Gaps & Limitations:
    - 1,114 unlocated facilities omitted by the WHO RDHUB GeoJSON endpoint.
    - 98.29% Unknown ownership and 100% missing operating status in WHO RDHUB.
    - Rivers, Osun (no 2026 BIR as of Aug 2026) and FCT (outside BudgIT 36-state scope) left blank.
    - NHFS 2023 facility readiness excluded due to restricted NBS microdata access.
    - **Rule:** Facility presence is not quality, staffing, equipment, or readiness.
