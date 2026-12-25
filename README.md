# CareGap NG

CareGap NG is a public health access, financing and readiness analysis for Nigeria. I built it to answer six practical planning questions across all 36 states and the Federal Capital Territory using publicly published data only:

1. Where are people living far from available health facilities?
2. Which states have the most people per listed primary health facility, and where is public ownership missing?
3. Where does health insurance coverage fall furthest behind facility access?
4. How much do states budget and spend on health per person?
5. Which states lack basic facility readiness for drugs, equipment and antenatal care?
6. Where are facilities missing coordinates, type, ownership, or operating status?

## Why I built it

Public health discussions in Nigeria often mix national averages, outdated budgets, and unverified facility counts. I wanted one reproducible project that keeps every number tied to its source document, page number, and year, leaves missing state figures blank instead of turning them into zeroes, and separates physical facility presence from actual service readiness.

## Data sources

Every file downloaded during the build is logged with its exact URL, download date, status, and SHA-256 hash in `raw/manifest.csv`.

- **Health facilities (2026):** FMOH National Health Facility Registry (NHFR) records published through GRID3 NGA Health Facilities v4.0 on HDX (released 22 October 2026), used as the base registry. It supplies 48,619 unique FMOH NHFR facilities, plus New Adeoyo State Hospital (GRID3 explicit record). WHO Africa RDHUB Harmonised Facility List for Nigeria (built 9 December 2026) is used as a supplement: 11,223 records matched to the FMOH base, and 8,395 unmatched located records appended. The merged, deduplicated table has 57,015 facilities across all 37 states: 46,683 with valid coordinates and 10,332 explicitly flagged without coordinates.
- **Population baseline (2023 projection):** National Bureau of Statistics (NBS) Demographic Bulletin 2023, Annex 3 state projections (`https://microdata.nigerianstat.gov.ng/index.php/catalog/182/download/1395`), totalling 221,250,127 across 36 states and FCT. Every per-person metric labels this 2023 projection as its denominator. It remains the latest official NBS state-level projection published as of 25 December 2026.
- **State health budgets and H1 2026 spending (2026 / H1 2026):** BudgIT Nigeria's Subnational Health Expenditure Report, published November 2026 (`https://budgit.org/wp-content/uploads/2026/11/SubnationalReport.pdf`, Table 5, PDF pp. 24-26). BudgIT provides approved 2026 health budgets for 34 states (₦3.07 trillion) and actual January to June 2026 spending for 34 states (₦621.34 billion). Osun State's official 2026 Original Approved Health Budget (₦59.23 billion, NCOA 052100000000) comes from its Q1 2026 Budget Implementation Report (Table 4, p. 17), bringing the 35-state approved total to ₦3.13 trillion. Rivers and FCT have no published total approved 2026 health budget; Rivers, Osun and FCT have no published H1 2026 spending figure. All missing values are left blank.
- **State health insurance coverage (Q3 2026 and Q3 2025):** Joint Annual Review (JAR) 2026 Statistical Book (`https://nigeriahealthwatch.com/wp-content/uploads/2026/11/JAR-2026.pdf`, Figure 175 and Table 19.4, PDF p. 289 / Report p. 253), publishing exact Q3 2026 enrolment for all 36 states and FCT totalling 24,098,965. NHIA confirmed the same national total in December 2026. Q3 2026 is the latest published quarter; NHIA's Q3 2025 state enrolment table (`Slide6.jpg`, total 21,101,156) is kept in a separate column for year-on-year comparison.
- **Facility readiness (NHFS 2025):** FMOH / NBS National Health Facility Survey 2025 Report, state tables 3.1 (PDF p. 181), 3.3 (p. 183), 3.11 (pp. 195-196), 3.15 (p. 200) and 5.16 (p. 259), covering all 36 states and FCT. National values: essential drugs 37.4%, basic medical equipment 36.9%, antenatal care services 52.6%, oxytocin available 40.4%, and skilled birth attendant including CHEW 65.6%. The survey was launched on 8 April 2026 and replaces the earlier NHFS 2023 readiness figures.
- **Childhood immunization (2025–26 Mini DHS and 2024 NDHS):** HDX / DHS Program Nigeria subnational data (updated 20 December 2026) covering all 36 states and FCT. The 2025–26 Nigeria Mini DHS supplies the latest 8-antigen, BCG, DPT3, measles and zero-dose coverage; 2024 NDHS is kept as the prior wave.
- **Malaria (2025 NMIS and 2024 NDHS):** 2025 Nigeria Malaria Indicator Survey Key Indicators Report (`https://nigeriahealthwatch.com/wp-content/uploads/2026/05/NMIS_Key_Indicators_2025_CMS-formated.pdf`, PDF pp. 3-4), fieldwork August–November 2025, publishing state tables for households with at least one ITN (national 53.7%), children under 5 who slept under an ITN (44.9%), malaria prevalence by RDT (35.1%) and by microscopy (15.2%). Final NMIS report was released 22 October 2026. IPTp 3+ and under-5 fever treatment remain 2024 NDHS state indicators because the Key Indicators Report publishes state tables for ITN indicators and prevalence only.
- **Health workforce (Q1–Q3 2026):** JAR 2026 Statistical Book Chapter 13.4 State Summary Scorecards (PDF pp. 196-231). 31 states report doctors (11,004 total); 30 states report nurses (39,480 total). Unreported values stay blank.
- **Out-of-pocket spending (2025–26 Mini DHS and 2023–24 National Health Accounts):** NPC / FMOH / ICF 2025–26 Nigeria Mini DHS Key Indicators Report PR166 (PDF p. 40, Table 17) gives state outpatient, inpatient, total, female and male per-capita OOP spending. The 2023–2024 National Health Accounts gives the national benchmark: OOP is 62.2% of current health expenditure, about ₦6.4 trillion, or ₦28,600 per person, in 2024.
- **Cholera (Epi Week 1–9, 2025):** NCDC Cholera Situation Report Epi Week 9, 2025 (PDF p. 6, Table 7): 25 reporting states, 1,149 suspected cases and 28 deaths. This is the latest public state-level cholera table I found. NCDC's 2026 Weekly Epidemiological Report Week 35 publishes only national year-to-date totals (3,810 suspected cases and 58 deaths for 2026).
- **State boundaries:** GeoBoundaries NGA ADM1 simplified GeoJSON, sourced from GRID3 (CC BY 4.0), stored at `web/public/data/nigeria_states.geojson`. It has 37 state polygons matched to canonical state codes and used for the choropleth map.

- **HIV estimates (2025):** NASCP HIV Health Sector Program Report 2025, Table 8.4 (PDF p.96), 2025 Spectrum estimates for all 36 states and FCT. State rows add to 1,985,284 people living with HIV and 63,569 new infections. The report's national row prints 63,589 new infections.
- **Measles (January to October 2026):** NCDC Measles Situation Report October 2026, Table 2 (PDF p.1), all 37 states: 11,506 suspected and 8,000 confirmed cases.
- **Lassa fever (Epi Week 1-50, 2026):** NCDC Lassa Fever Situation Report Epi Week 50 2026, Table 3 (PDF p.4), all 37 states: 1,294 confirmed cases and 288 deaths in 26 states. States with no confirmed case are shown as 0.
- **Child nutrition (2025-26 Mini DHS):** HDX / DHS Program Nigeria subnational nutrition file (updated 20 December 2026), SurveyYear 2025: state stunting, wasting and overweight for children under five across all 37 states. National stunting is 40.7%.
- **Child mortality (2024 NDHS):** HDX / DHS Program Nigeria subnational child mortality file (updated 20 December 2026), SurveyYear 2024: state under-five and neonatal mortality per 1,000 live births. This is the latest state-level child mortality release on HDX.
- **Medicines and delivery equipment in facilities (NHFS 2025):** FMOH / NBS NHFS 2025 Report, Table 3.11 (PDF pp. 195-196) and Table 3.13 (p. 198): state totals for magnesium sulphate, working bag and mask, basic delivery equipment, and LLIN or voucher. National values: magnesium sulphate 29.9%, bag and mask 24.3%, basic delivery equipment 28.0%, LLIN or voucher 26.5%.

## Methods and data model

The Python pipeline produces a star schema in `data/`:

- `dim_state.csv` - 37 canonical rows (36 states + FCT) with ISO state codes and geopolitical zones.
- `dim_lga.csv` - 774 LGAs present in the merged facility source, with unique state-scoped IDs such as `NG-EK-IJERO` and `NG-OS-IJERO` so shared names and reused source codes stay separate.
- `dim_facility.csv` - 57,015 merged facility records with canonical state/LGA keys, type, level, ownership, coordinates, NHFR code, source registry and coordinate validation flags. Web copies are split into four shards for fast loading.
- `dim_population.csv` - 37 rows of NBS 2023 projected state population.
- `fact_state_health.csv` - 37 state rows with year-separated 2026 approved health budgets, H1 2026 actual health spending, 2025 prior-year budget and spending columns, Q3 2026 and Q3 2025 insurance enrolment, readiness indicators, and exact PDF source pages.
- `fact_state_disease_immunization.csv` - 37 state rows with 2025–26 Mini DHS and 2024 NDHS immunization, 2025 NMIS and 2024 NDHS malaria indicators, and 2025 NCDC cholera indicators.
- `fact_state_workforce_readiness.csv` - 37 state rows with JAR 2026 workforce in post, computed per-capita ratios, and NHFS 2025 readiness indicators.
- `fact_state_oop_spending.csv` - 37 state rows with 2025–26 Mini DHS per-capita OOP spending and the 2024 National Health Accounts national benchmark.
- `fact_facility_snapshot.csv` - 57,015 facility flag rows for fast aggregation.
- `fact_state_diseases_drugs.csv` - 37 state rows with HIV 2025 estimates, measles Jan-Oct 2026, Lassa fever Week 50 2026, Mini DHS 2025-26 nutrition, NDHS 2024 child mortality, and NHFS 2025 medicine and delivery equipment availability, each with its exact source note.

`scripts/validate_data.py` runs 34 automated reconciliation and integrity checks: state joins, unique state-scoped LGA IDs, zero duplicate facility IDs, Nigeria coordinate bounds, facility shard reconciliation, NBS total 221,250,127, approved 2026 budget total ₦3.129 trillion across 35 states, BudgIT H1 2026 spending total ₦621.340 billion across 34 states, JAR 24,098,965, NHIA 21,101,156, NHFS 2025 readiness populated for 37/37 states, NMIS 2025 malaria and Mini DHS immunization bounds, blank-not-zero checks, and year/page provenance. It writes `data/validation_summary.json` and `data/validation_report.md`.

## Key findings

- **Primary facility pressure:** Across 57,015 merged facilities (46,683 mapped), Lagos has 62,040 people per listed primary facility, followed by Rivers, Abia, FCT and Anambra. Ownership is known for 48,044 facilities (32,134 Public, 15,910 Private); 8,880 facilities (15.57%) have Unknown ownership, 32,264 (56.59%) lack operating status, and 10,332 (18.12%) have no coordinates.
- **Insurance coverage gap:** By Q3 2026, 24,098,965 people were enrolled in approved health insurance schemes, which is 10.89% of the 2023 projected population and leaves 197.15 million people uninsured. Delta (54.67%), Ekiti (31.81%), FCT (30.30%), and Lagos (24.79%) lead, while Bauchi (4.03%), Akwa Ibom (4.15%), Zamfara (4.57%), Benue (4.79%), and Borno (5.12%) remain at the bottom.
- **Budget versus actual mid-year spending:** Across 35 reporting states, approved 2026 health budgets average ₦14,869 per person, while actual H1 2026 spending averages ₦3,017 per person across 34 states (20.24% of annual budgets). Lagos (₦8,717 per person) and Bayelsa (₦7,621 per person) led mid-year spending, while Akwa Ibom (₦77 per person) and Cross River (₦323 per person) spent the least.
- **Facility readiness (NHFS 2025):** National averages across surveyed facilities are 37.4% for essential drugs, 36.9% for basic medical equipment, 52.6% for ANC services, 40.4% for oxytocin availability, and 65.6% for skilled birth attendants including CHEW. State readiness bars in each State Profile show these indicators separately from facility counts.
- **Malaria (2025 NMIS):** 53.7% of households own at least one ITN and 44.9% of children under 5 slept under one. Malaria prevalence among children 6–59 months is 35.1% by RDT and 15.2% by microscopy; prevalence ranges from 2.6% in Lagos to 31.2% in Ebonyi by microscopy.
- **Malaria by state (2025 NMIS):** Prevalence by RDT is highest in Ebonyi (67.7%), Zamfara (63.9%) and Taraba (52.3%). Net use by children under 5 is lowest in Ekiti (9.4%), Imo (9.9%) and Enugu (12.3%).
- **Cross-disease comparison:** I ranked all 37 states on seven disease measures using rates per 100,000 people (HIV, new HIV, measles, Lassa, stunting, under-five mortality and malaria). Bauchi and Zamfara each appear in the worst 10 on 5 of the 7 measures. Adamawa, Kebbi, Sokoto and Taraba each appear on 4.
- **Cholera:** The latest public state table is Epi Week 1–9, 2025: 1,149 suspected cases and 28 deaths across 25 reporting states. NCDC reports 3,810 suspected cases and 58 deaths nationally for 2026 up to Epi Week 35.

## Limits

- **Facility presence is not quality or readiness.** A facility record does not show whether a clinic is open, staffed, supplied, or functional. Readiness and facility counts use different sources and years, so they are shown side by side and never merged into one score.
- **Some facility metadata is missing.** 15.57% of ownership values are Unknown, 56.59% of operating status values are blank, 2.68% of facility types are blank, and 10,332 facilities have no valid coordinates. I do not assume unknown ownership is public.
- **Population denominator lag:** Per-person budget, spending, facility, and insurance figures use NBS 2023 state projections because no newer official NBS state-level projection datasheet has been published.
- **Partial budget and spending coverage:** Approved 2026 budgets cover 35 states. H1 2026 spending covers 34 states. Blank values are never treated as zero.
- **Malaria treatment and IPTp are from 2024 NDHS.** The 2025 NMIS Key Indicators Report publishes state tables for ITN ownership/use and prevalence only. Cholera state data is from Epi Week 9, 2025 because no newer public state-level table was found; 2026 NCDC reports give national totals only. The Diseases & Drugs page shows only measures published for all 37 states, so TB, diphtheria, cholera, under-5 malaria treatment, doctors in post and health budgets are left off that page. Their tables remain in the data files and Notes page.
- **No LGA population or synthetic boundaries:** NBS Demographic Bulletin 2023 publishes state-level totals only. The map and tables show LGA facility counts without fabricated LGA per-capita ratios or synthetic boundary polygons.

## Web app

The web app uses a light and dark IBM Carbon-style theme. It has six pages:

- **National Overview:** Geopolitical zone filter with live KPI recalculation, a budget-versus-spending bar chart, an access-versus-insurance scatter plot, and a sortable 37-state ranking table. Charts and state rows link to the State Profile.
- **State Profile:** State selector, headline indicators, insurance and budget panels, facility readiness (NHFS 2025), health workforce, out-of-pocket spending, disease and immunization indicators, and source notes for the selected state.
- **Nigeria Map:** Interactive 37-state choropleth on keyless OpenStreetMap tiles. Switch between eight metrics (insurance coverage, enrolment, facility density, population, approved budget, budget per person, H1 spending per person, and essential drugs). Click any state to see its figures and LGA facility table.
- **Facility Search:** Search and filter all 57,015 merged facilities from the CSV shards, with state, LGA, level, ownership, and coordinate status filters, URL-persisted filters, desktop table, and mobile cards.
- **Diseases & Drugs:** HIV, measles, Lassa fever, malaria, child nutrition, child survival and medicine availability charts, a cross-disease ranking, a two-state comparison table, and state lookup. Every measure on this page is published for all 37 states.
- **Notes & Sources:** Core analytical rule, data gap log, metric definitions, and automated validation report.

## Repository layout

- `data/` - Validated star-schema CSVs, `validation_summary.json`, and `validation_report.md`.
- `raw/manifest.csv` - Source URLs, download dates, file names, access statuses, and SHA-256 hashes.
- `scripts/` - Data build, merge, extraction and validation scripts.
- `powerbi/` - `page_plan.md`, `measures.dax`, `caregap_theme.json`, and `POWERBI_GUIDE.md`.
- `web/` - React, TypeScript, Vite, Tailwind CSS, Recharts, and Leaflet web app.
- `web/public/data/` - Data files served to the browser, including the web facility shards and the 37-state GeoJSON.

## Running locally

### Rebuild and validate the data
```bash
python3 -m pip install -r requirements.txt
python3 scripts/download_raw.py
python3 scripts/build_data.py
python3 scripts/validate_data.py
python3 scripts/build_web_data.py
```

### Run the web app
```bash
cd web
npm install
npm run dev
```

### Production build
```bash
cd web
npm run build
npm run preview
```
