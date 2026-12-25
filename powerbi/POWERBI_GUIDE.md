# CareGap NG — Power BI Build Guide

This guide explains how to assemble the CareGap NG Power BI report from the validated CSV tables in `data/`. This repository provides the build specification, theme JSON, and DAX measures; it does not include a pre-built `.pbix` file or report screenshots.

## 1. Load the Star Schema Tables
1. Open Power BI Desktop and choose **Get Data -> Text/CSV**.
2. Import the CSV files from `data/`:
   - `dim_state.csv`
   - `dim_lga.csv`
   - `dim_facility.csv`
   - `dim_population.csv`
   - `fact_state_health.csv`
   - `fact_state_disease_immunization.csv`
   - `fact_state_workforce_readiness.csv`
   - `fact_state_oop_spending.csv`
   - `fact_state_diseases_drugs.csv`
   - `fact_facility_snapshot.csv`
3. Optionally import `raw/manifest.csv` for the Notes and Sources page.
4. In Power Query, confirm that blank cells in `fact_state_health.csv` (such as Rivers, Osun, and FCT for 2026 health budgets and H1 2026 spending) remain `null`, never `0`.

## 2. Configure Relationships (Model View)
Create single-direction one-to-many or one-to-one relationships:
- `dim_state[state_code]` (1) -> `dim_population[state_code]` (1)
- `dim_state[state_code]` (1) -> `fact_state_health[state_code]` (1)
- `dim_state[state_code]` (1) -> `fact_state_diseases_drugs[state_code]` (1)
- `dim_state[state_code]` (1) -> `fact_state_workforce_readiness[state_code]` (1)
- `dim_state[state_code]` (1) -> `fact_state_disease_immunization[state_code]` (1)
- `dim_state[state_code]` (1) -> `fact_state_oop_spending[state_code]` (1)
- `dim_state[state_code]` (1) -> `dim_lga[state_code]` (*)
- `dim_state[state_code]` (1) -> `fact_facility_snapshot[state_code]` (*)
- `dim_lga[lga_id]` (1) -> `fact_facility_snapshot[lga_id]` (*)
- `dim_facility[facility_id]` (1) -> `fact_facility_snapshot[facility_id]` (1)

Set Data Category on `dim_facility[latitude]` to **Latitude** and `dim_facility[longitude]` to **Longitude**.

## 3. Apply the Editorial Theme
1. Go to **View -> Themes -> Browse for themes**.
2. Select `powerbi/caregap_theme.json`.

## 4. Create the Measures
1. Create a dedicated measures table (`Home -> Enter Data`, named `_Measures`).
2. Add the measures from `powerbi/measures.dax`.
3. Format currency measures in Naira (`#,##0`), rates as percentages (`0.0%`), and per-100k ratios to 1 or 2 decimal places.

## 5. Build the Five Pages
Follow `powerbi/page_plan.md` to lay out:
1. **National Overview**
2. **State Profile**
3. **Access Map**
4. **Diseases, Nutrition and Medicines**
5. **Notes and Sources**

Verify that Rivers, Osun, and FCT display blank (`—`) rather than `0` on 2026 budget and H1 2026 spending visuals, and that every metric title states its exact source year.
