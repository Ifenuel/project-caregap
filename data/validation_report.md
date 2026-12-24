# CareGap NG Data Validation Report

Status: **PASS** (16/16 checks passed)

## Reconciliation & Integrity Checks

| Check | Status | Details |
| --- | --- | --- |
| dim_state_37_rows | PASS | 37 rows, 37 unique codes |
| states_match_population | PASS | dim_population has 37 matching codes |
| states_match_state_health | PASS | fact_state_health has 37 matching codes |
| states_match_facilities | PASS | dim_facility covers 37/37 canonical states |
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
2. **Facility Ownership (98.29% Unknown) & Operating Status (100% Missing):** Only 336 of 19,618 located facilities carry a non-Unknown ownership tag (159 Public, 124 NGO/CBO, 38 Private, 15 Faith-based). Operating status is absent.
3. **2026 Health Budgets & H1 2026 Spending (partial coverage):** Approved 2026 budgets cover 35 states: 34 from BudgIT plus Osun from its official Q1 2026 BIR. Rivers and FCT have no published total approved 2026 health budget and stay blank. H1 2026 spending covers 34 states; Rivers, Osun, and FCT have no published H1 figure and stay blank (never zero).
4. **NHFS 2023 Facility Readiness:** Facility-level microdata is restricted on the NBS Microdata Catalog. The official published NHFS 2023 state summary tables cover all 37 states for essential drugs, basic equipment, and ANC services, and are included in Release 1.
5. **FMOH Health Facility Registry (HFR) Cross-check:** Public endpoint timed out on 2026-12-24. Recorded as unreachable.
6. **LGA-Level Population:** NBS Demographic Bulletin 2023 publishes state-level projections only, not LGA-level population. LGA facility counts are shown without fabricated per-capita ratios.
