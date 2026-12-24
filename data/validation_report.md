# CareGap NG Data Validation Report

Status: **PASS** (26/26 checks passed)

## Reconciliation & Integrity Checks

| Check | Status | Details |
| --- | --- | --- |
| dim_state_37_rows | PASS | 37 rows, 37 unique codes |
| states_match_population | PASS | dim_population has 37 matching codes |
| states_match_state_health | PASS | fact_state_health has 37 matching codes |
| states_match_facilities | PASS | dim_facility covers 37/37 canonical states |
| states_match_disease_immunization | PASS | fact_state_disease_immunization has 37 rows, 37 matching codes |
| states_match_workforce_readiness | PASS | fact_state_workforce_readiness has 37 rows, 37 matching codes |
| states_match_oop_spending | PASS | fact_state_oop_spending has 37 rows, 37 matching codes |
| no_duplicate_facility_ids | PASS | 19618 rows, 19618 unique IDs |
| facility_snapshot_1to1 | PASS | 19618 snapshot rows match dim_facility |
| who_located_reconciles | PASS | dim_facility=19618 matches WHO RDHUB with_coordinates=19618 (published total=20732, unlocated omitted by API=1114) |
| all_located_coords_in_nigeria | PASS | valid=19618, invalid_zero=0, invalid_outside_nigeria=0, missing_in_geojson=0 |
| nbs_2023_population_total | PASS | sum=221,250,127 vs published 221,250,127 |
| approved_2026_budget_total | PASS | sum=N3,129,410,470,814.67 across 35 states (34 BudgIT + Osun official Q1 2026 BIR; blank: FCT, Rivers) |
| budgit_h1_2026_spending_total | PASS | sum=N621,340,087,604.28 across 34 states (blank: FCT, Osun, Rivers) |
| unreported_budget_spending_blank_not_zero | PASS | Blank 2026 budgets: ['FCT', 'Rivers']; blank H1 2026 spending: ['FCT', 'Osun', 'Rivers'] |
| nhfs_2023_readiness_37_states | PASS | NHFS 2023 readiness populated for 37/37 states (Essential Drugs, Basic Equipment, ANC Services) |
| jar_q3_2026_insurance_total | PASS | sum=24,098,965 across 37 states vs published 24,098,965 |
| nhia_q3_2025_insurance_total | PASS | sum=21,101,156 across 37 states vs published 21,101,156 |
| all_state_health_numbers_have_year_and_page | PASS | missing provenance count=0 |
| dhs_vaccines_malaria_37_states_bounds | PASS | 12 core DHS immunization (2025/2024) & malaria (2024/2021) columns cover 37/37 states; 2 U5-fever subset columns cover 35/37 and 29/37 states (DHS small-sample suppressed states blank), all within [0, 100]% |
| nhfs_2023_extended_readiness_37_states | PASS | All 7 NHFS 2023 drug/equipment/SBA columns cover 37/37 states within [0, 100]% |
| ncdc_cholera_2025_w09_reconciles | PASS | sum=1,149 suspected cases, 28 deaths across 25 reporting states vs published 1,149 cases / 28 deaths (12 non-reporting states blank) |
| jar_2026_workforce_reconciles | PASS | 31/37 states report doctors (sum=11,004), 30/37 report nurses (sum=39,480); unreported blank: Ebonyi, Imo, Jigawa, Nasarawa, Rivers, Taraba |
| mini_dhs_2025_26_oop_37_states | PASS | 37/37 states populated; min=Gombe NGN 13,790, max=Imo NGN 199,326 (matches published PR166 Table 17) |
| fact_state_health_summary_columns_in_sync | PASS | fact_state_health has 42 columns (30 original + 12 extended), mismatches=0 |
| data_dictionary_populated | PASS | data_dictionary.csv documents 36 extended columns with year, URL, and page/table |

## Facility Data Quality Findings (WHO Africa RDHUB, 2026-12-09)

- Published Nigeria headline total: **20,732** facilities
- Records returned by public GeoJSON API (with coordinates): **19,618** (94.63%)
- Unlocated facilities omitted from GeoJSON API: **1,114** (5.37%)
- Valid coordinates within Nigeria bounds: **19,618** / 19,618 (0 invalid/out-of-bounds)
- Missing ownership (Unknown): **19,282** (98.29%)
- Missing operating status: **19,618** (100.00% — field not published in WHO RDHUB Nigeria export)
- Missing facility type: **137** (0.70%)
- Missing facility level: **1** (0.005%)
- LGAs represented in facility list: **774**

## Published Data Gaps

1. **WHO RDHUB Unlocated Facilities (1,114 records):** Published in the RDHUB Nigeria country summary (20,732 total vs 19,618 with coordinates), but omitted from the public GeoJSON endpoint. Never fabricated.
2. **Facility Ownership (98.29% Unknown) & Operating Status (100% Missing):** Only 336 of 19,618 located facilities carry a non-Unknown ownership tag. Operating status is absent.
3. **BudgIT 2026 Health Budgets & H1 2026 Spending:** Rivers and FCT lack 2026 approved health budgets in BudgIT; Osun approved budget was verified from Osun Q1 2026 BIR (NGN 59.23bn), while H1 2026 spending remains blank for FCT, Osun, and Rivers.
4. **NCDC Cholera (Epi Weeks 1-9, 2025):** 25 states reported 1,149 suspected cases and 28 deaths (2.4% CFR). The 12 states not listed in NCDC Table 7 are left blank (never zero).
5. **JAR 2026 State Workforce in Post (Q1-Q3 2026):** 31 states reported doctors (11,004 total) and 30 states reported nurses (39,480 total). Ebonyi, Imo, Nasarawa, Rivers, and Taraba explicitly marked 'not reported', Osun omitted nurses, and Jigawa had no JAR 2026 scorecard; all unreported values are left blank.
6. **LGA-Level Population:** NBS Demographic Bulletin 2023 publishes state-level projections only, not LGA-level population.
