# CareGap NG — Power BI Page Plan

Four-page analytical report built on the CareGap NG star schema (`dim_state`, `dim_lga`, `dim_facility`, `dim_population`, `fact_state_health`, `fact_facility_snapshot`).

**Complete-data rule (whole report):** show only measures published for all 36 states and FCT. Approved 2026 health budgets, H1 2026 health spending, 2025 budgets and H1 2025 spending, JAR 2026 workforce, cholera, under-5 malaria treatment, TB and diphtheria are left off because their official tables do not cover all 37 states.

## Page 1: National Overview
- **Header:** CareGap NG title, subtitle noting latest available years (2026 WHO RDHUB facilities, 2023 NBS population baseline, Q3 2026 JAR/NHIA insurance, 2025–26 Mini DHS out-of-pocket spending).
- **KPI Strip (4 Cards):**
  1. Published Facilities (57,015 total; 46,683 located)
  2. Located Facilities per 100k (2023 pop baseline)
  3. Insurance Coverage Q3 2026 (24.10M enrolled / 10.89% of 2023 pop)
  4. Ownership Metadata Gap (98.29% Unknown in WHO RDHUB)
- **Visuals:**
  - Sortable State Ranking Matrix: State, Zone, Population (2023 proj.), Located Facilities, Facilities / 100k, Insurance Coverage % (Q3 2026 vs 2023 pop), Essential Drugs % (NHFS 2025), Out-of-Pocket / Person (2025–26), Fully Vaccinated % (2025–26).
  - Horizontal Bar Chart: Top & Bottom 10 States by People per Primary Facility.
  - Scatter Plot: Facilities per 100k (x-axis) vs Q3 2026 Insurance Coverage % (y-axis) to pinpoint where financial protection lags physical access.
- **Slicers:** Geopolitical Zone, State.

## Page 2: State Profile
- **Slicer:** Single-select State dropdown (all 36 states + FCT).
- **KPI Strip:** Located Facilities, Facilities per 100k, Primary Facilities, Insurance Enrolled (Q3 2026) & Uninsured Gap (vs 2023 pop), Out-of-Pocket Spending per Person (2025–26).
- **Visuals:**
  - Stacked Bar: Facilities by Level (Primary, Secondary, Tertiary, Missing).
  - Table: Facilities by Recorded Ownership Group (Public, Private, Faith-based, NGO / CBO, Unknown).
  - Bar Chart: Out-of-Pocket Spending per Person by category (Total, Outpatient, Inpatient, Female, Male), 2025–26 Mini DHS.
  - Comparison Card: Q3 2025 vs Q3 2026 Health Insurance Enrolment.
  - Data Quality Callout: Missing Type and Unknown Ownership.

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
    - Complete-data rule: measures with partial 37-state coverage are omitted from the report and kept in the data files only.
    - NHFS 2023 facility readiness excluded due to restricted NBS microdata access.
    - **Rule:** Facility presence is not quality, staffing, equipment, or readiness.


## Page 5: Diseases, Nutrition and Medicines
- **Tables:** `fact_state_diseases_drugs` joined to `dim_state`, plus `fact_state_workforce_readiness` and `fact_state_health` for the existing readiness indicators.
- **KPI Strip (6 Cards):**
  1. People living with HIV, 2025: 1,985,284
  2. New HIV infections, 2025: 63,569 (state rows; report national row prints 63,589)
  3. Confirmed measles cases, Jan-Oct 2026: 8,000 of 11,506 suspected
  4. Confirmed Lassa fever cases, Epi Week 50 2026: 1,294 with 288 deaths (22.3% CFR)
  5. Children stunted, 2025-26 Mini DHS: 40.7%
  6. Facilities with a working bag and mask, NHFS 2025: 24.3%
- **Visuals:**
  - Horizontal bar: top 10 states by people living with HIV, 2025, with new infections in tooltip.
  - Horizontal bar: top 10 states by confirmed measles cases, Jan-Oct 2026.
  - Horizontal bar: top 10 states by confirmed Lassa fever cases, Epi Week 50 2026, with deaths in tooltip.
  - Horizontal bar: top 10 states by child stunting, 2025-26 Mini DHS.
  - Horizontal bar: top 10 states by under-five mortality per 1,000 live births, 2024 NDHS, with neonatal mortality in tooltip.
  - Horizontal bar: national share of facilities with oxytocin (40.4%), essential drugs (37.4%), magnesium sulphate (29.9%), basic delivery equipment (28.0%), LLIN or voucher (26.5%), and working bag and mask (24.3%), NHFS 2025.
- **Complete-only rule:** the whole report shows only measures published for all 37 states. TB, diphtheria, cholera, under-5 malaria treatment, JAR 2026 workforce and health budgets are left off because their latest official tables do not cover all 37 states.
- **Malaria visuals (2025 NMIS):** top 10 states by malaria prevalence by RDT with microscopy and ITN use in tooltip; lowest 10 states by children under 5 who slept under an ITN with household net ownership and RDT prevalence in tooltip. KPI cards for 35.1% RDT prevalence and 44.9% net use.
- **Cross-disease comparison:** count how many of seven measures (HIV per 100,000, new HIV per 100,000, confirmed measles per 100,000, confirmed Lassa per 100,000, stunting, under-five mortality, malaria RDT prevalence) put each state in the worst 10. Add two-state comparison table with the same ten measures including net use, magnesium sulphate and essential drugs.
- **State lookup:** a single-select State slicer with cards for HIV, measles, Lassa fever, stunting, wasting, under-five and neonatal mortality, magnesium sulphate, bag and mask, basic delivery equipment, LLIN or voucher, essential drugs and oxytocin. Each card title states its year.
- **Slicers:** State, geopolitical zone.
- **Rule:** every measure shown has a published value for all 37 states. Lassa figures of 0 mean NCDC reported no confirmed case in that state in 2026.
