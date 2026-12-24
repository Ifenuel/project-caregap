# CareGap NG Data Validation Report

Status: **PASS** (33/33 checks passed)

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
| no_duplicate_facility_ids | PASS | 57015 rows, 57015 unique IDs |
| facility_snapshot_1to1 | PASS | 57015 snapshot rows match dim_facility |
| fmoh_nhfr_is_base_source | PASS | FMOH NHFR base rows=48,619; GRID3 explicit rows=1; WHO Africa RDHUB supplemental (unmatched) rows=8,395; total=57,015 |
| who_rdhub_supplement_reconciles | PASS | WHO RDHUB located=19,618: matched into FMOH base=11,223 + supplemental=8,395 = 19,618 |
| facility_four_shards_match_dim_facility | PASS | 4 data shards hold 57,015 rows (geolocated=46,683, ungeolocated flagged=10,332); web shards hold 57,015 rows; shard bytes=[3773108, 3698347, 3577397, 3128713, 3773108, 3698347, 3577397, 3128713]; New Adeoyo State Hospital=True, Adeoyo Teaching Hospital=True |
| adeoyo_hospitals_present | PASS | New Adeoyo State Hospital (GRID3_SN_96DFE3524B, Ibadan South West), Adeoyo Teaching Hospital (NHFR_SN_71DFBA305A, Ibadan North) and Ring Road State Hospital (NHFR_SN_F99038A1F2) each present once |
| agg_state_matches_dim_facility | PASS | agg_state_facilities total=57,015, geolocated=46,683, ungeolocated=10,332; dim_facility total=57,015, valid=46,683, missing=10,332 |
| all_located_coords_in_nigeria | PASS | valid=46,683, missing_flagged=10,332, invalid_bounds=0, invalid_zero=0 |
| fmoh_nhfr_37_states_coverage | PASS | FMOH NHFR covers 37/37 canonical states (48,619 matched+new NHFR-linked rows, 48,619 net new rows) |
| fmoh_nhfr_coordinate_flags_consistent | PASS | 0 flag/blank-coord mismatches across 57,015 rows (10,332 facilities explicitly flagged has_coordinates=false, coordinate_flag=missing, blank lat/lon) |
| fmoh_nhfr_ownership_enrichment | PASS | Public+Private tagged=48,044 (Private=15,910, Public=32,134) |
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
| data_dictionary_populated | PASS | data_dictionary.csv documents 39 extended columns with year, URL, and page/table |

## Facility Data Quality Findings (FMOH NHFR base via GRID3 v4.0 + supplemental WHO Africa RDHUB)

- Total merged deduplicated facilities: **57,015** across all 37 states
- FMOH NHFR base records (GRID3 v4.0, 2026-10-22): **48,619**, of which **11,223** matched a WHO Africa RDHUB record
- GRID3 v4.0 records explicitly included outside the NHFR tags: **1** (New Adeoyo State Hospital, SN_96DFE3524B)
- Supplemental WHO Africa RDHUB records not matched to the FMOH base (2026-12-09): **8,395**
- Valid coordinates within Nigeria bounds: **46,683** / 57,015 (81.88%, 0 invalid/out-of-bounds)
- FMOH NHFR facilities flagged without coordinates (blank lat/lon, never 0,0): **10,332** (18.12%)
- Missing ownership (Unknown): **8,880** (15.57%, down from 98.29% pre-merge)
- Missing operating status: **32,264** (56.59%)
- Missing facility type: **1,527** (2.68%)
- Missing facility level: **9,505** (16.671%)
- LGAs represented in facility list: **774**

## Published Data Gaps

1. **WHO RDHUB Unlocated Facilities (1,114 records):** Published in the RDHUB Nigeria country summary (20,732 total vs 19,618 with coordinates), but omitted from the public GeoJSON endpoint. Never fabricated.
2. **Facility Ownership (98.29% Unknown) & Operating Status (100% Missing):** Only 336 of 19,618 located facilities carry a non-Unknown ownership tag. Operating status is absent.
3. **BudgIT 2026 Health Budgets & H1 2026 Spending:** Rivers and FCT lack 2026 approved health budgets in BudgIT; Osun approved budget was verified from Osun Q1 2026 BIR (NGN 59.23bn), while H1 2026 spending remains blank for FCT, Osun, and Rivers.
4. **NCDC Cholera (Epi Weeks 1-9, 2025):** 25 states reported 1,149 suspected cases and 28 deaths (2.4% CFR). The 12 states not listed in NCDC Table 7 are left blank (never zero).
5. **JAR 2026 State Workforce in Post (Q1-Q3 2026):** 31 states reported doctors (11,004 total) and 30 states reported nurses (39,480 total). Ebonyi, Imo, Nasarawa, Rivers, and Taraba explicitly marked 'not reported', Osun omitted nurses, and Jigawa had no JAR 2026 scorecard; all unreported values are left blank.
6. **LGA-Level Population:** NBS Demographic Bulletin 2023 publishes state-level projections only, not LGA-level population.
