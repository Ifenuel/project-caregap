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

- **Health facilities (2026):** WHO Africa RDHUB Harmonised Facility List for Nigeria (`https://data.afro.who.int/home/analytics/facility-explorer/directory/NGA`, built 9 December 2026). The country summary publishes 20,732 total facilities and 19,618 with coordinates (94.63%). The public GeoJSON API returns the 19,618 located records; the 1,114 unlocated records are reported in headline totals and never fabricated.
- **Population baseline (2023 projection):** National Bureau of Statistics (NBS) Demographic Bulletin 2023, Annex 3 state projections (`https://microdata.nigerianstat.gov.ng/index.php/catalog/182/download/1395`), totalling 221,250,127 across 36 states and FCT. Every per-person metric labels this 2023 projection as its denominator.
- **State health budgets and H1 2026 spending (2026 / H1 2026):** BudgIT Nigeria's Subnational Health Expenditure Report, published November 2026 (`https://budgit.org/wp-content/uploads/2026/11/SubnationalReport.pdf`, Table 5, PDF pp. 24-26). BudgIT provides approved 2026 health budgets for 34 states (₦3.07 trillion) and actual January to June 2026 spending for 34 states (₦621.34 billion). Osun State's official 2026 Original Approved Health Budget (₦59.23 billion, NCOA 052100000000) comes from its Q1 2026 Budget Implementation Report (Table 4, p. 17), bringing the 35-state approved total to ₦3.13 trillion. Rivers and FCT have no published total approved 2026 health budget; Rivers, Osun and FCT have no published H1 2026 spending figure. All missing values are left blank.
- **State health insurance coverage (Q3 2026 and Q3 2025):** Joint Annual Review (JAR) 2026 Statistical Book (`https://nigeriahealthwatch.com/wp-content/uploads/2026/11/JAR-2026.pdf`, Figure 175 and Table 19.4, PDF p. 289 / Report p. 253), publishing exact Q3 2026 enrolment for all 36 states and FCT totalling 24,098,965. NHIA's Q3 2025 state enrolment table (`Slide6.jpg`, total 21,101,156) is kept in a separate column for year-on-year comparison.
- **Facility readiness (NHFS 2023):** Official NBS / FMOH National Health Facility Survey 2023 published state summary tables (`https://microdata.nigerianstat.gov.ng/index.php/catalog/149/download/1094`, `NHFS_2023_Tables.xlsx`) cover all 36 states and FCT. They provide the average proportion of essential drugs available (national average 35.02%), basic medical equipment, and ANC services. Facility-level microdata is restricted and is never used.
- **State boundaries:** GeoBoundaries NGA ADM1 simplified GeoJSON, sourced from GRID3 (CC BY 4.0), stored at `web/public/data/nigeria_states.geojson`. It has 37 state polygons matched to canonical state codes and used for the choropleth map.
- **Cross-checks and excluded sources:** GRID3 NGA Health Facilities v4.0 (released 22 October 2026) is recorded as a cross-check only and never merged with WHO RDHUB to avoid double counting. FMOH's Health Facility Registry (`https://hfr.health.gov.ng/`) timed out on 24 December 2026 and is recorded as unreachable.

## Methods and data model

The Python pipeline in `scripts/build_data.py` produces a six-table star schema in `data/`:

- `dim_state.csv` - 37 canonical rows (36 states + FCT) with ISO state codes and geopolitical zones.
- `dim_lga.csv` - 774 LGAs present in the WHO RDHUB Nigeria facility source, with unique state-scoped IDs such as `NG-EK-IJERO` and `NG-OS-IJERO` so shared names and reused source codes stay separate.
- `dim_facility.csv` - 19,618 located facility records with canonical state/LGA keys, type, level, ownership, coordinates, and coordinate validation flags.
- `dim_population.csv` - 37 rows of NBS 2023 projected state population.
- `fact_state_health.csv` - 37 state rows with year-separated 2026 approved health budgets, H1 2026 actual health spending, 2025 prior-year budget and spending columns, Q3 2026 and Q3 2025 insurance enrolment, NHFS 2023 readiness indicators, and exact PDF source pages.
- `fact_facility_snapshot.csv` - 19,618 facility flag rows for fast aggregation.

`scripts/build_web_data.py` builds the compact star-schema CSV files, the 37-state boundary file, and validation summary used by the web app in `web/public/data/`. The web facility CSV keeps only the columns the Facility Search needs, so the browser does not download unused fields.

`scripts/validate_data.py` runs 16 automated reconciliation and integrity checks: 37-state joins, unique state-scoped LGA IDs, zero duplicate facility IDs, Nigeria coordinate bounds, NBS total 221,250,127, approved 2026 budget total ₦3.129 trillion across 35 states, BudgIT H1 2026 spending total ₦621.340 billion across 34 states, JAR 24,098,965, NHIA 21,101,156, NHFS readiness populated for 37/37 states, blank-not-zero checks for missing budgets and spending, and year/page provenance. It writes `data/validation_summary.json` and `data/validation_report.md`.

## Key findings

- **Primary facility pressure:** Across 19,618 located facilities, Nigeria averages 8.87 facilities per 100,000 people (11,278 people per facility). Urban states show the heaviest pressure on listed primary facilities: Lagos has 62,040 people per listed primary facility (221 primary facilities for 13.71M projected residents), followed by Rivers (24,811), Abia (21,484), FCT (19,697), and Anambra (18,535). Nasarawa (5,617), Taraba (6,078), and Adamawa (6,458) have the highest listed primary density per capita.
- **Insurance coverage gap:** By Q3 2026, 24,098,965 people were enrolled in approved health insurance schemes, which is 10.89% of the 2023 projected population and leaves 197.15 million people uninsured. Delta (54.67%), Ekiti (31.81%), FCT (30.30%), and Lagos (24.79%) lead, while Bauchi (4.03%), Akwa Ibom (4.15%), Zamfara (4.57%), Benue (4.79%), and Borno (5.12%) remain at the bottom.
- **Budget versus actual mid-year spending:** Across 35 reporting states, approved 2026 health budgets average ₦14,869 per person, while actual H1 2026 spending averages ₦3,017 per person across 34 states (20.24% of annual budgets). Lagos (₦8,717 per person) and Bayelsa (₦7,621 per person) led mid-year spending, while Akwa Ibom (₦77 per person) and Cross River (₦323 per person) spent the least.
- **Facility readiness:** The NHFS 2023 national average for essential drugs availability across public facilities is 35.02%. State readiness bars in each State Profile show essential drugs, basic medical equipment, and ANC services separately from facility counts.
- **Facility registry metadata gaps:** 19,282 of 19,618 located facilities (98.29%) have `Unknown` ownership in WHO RDHUB (only 159 Public, 124 NGO/CBO, 38 Private, and 15 Faith-based; only 42 explicitly tagged Public Primary), 100% lack operating status, 137 lack facility type, and 1,114 unlocated facilities are omitted from the public GeoJSON API. Because public ownership is mostly unlabelled, the ranking uses all listed primary facilities and shows tagged Public Primary counts separately.

## Limits

- **Facility presence is not quality or readiness.** A facility record does not show whether a clinic is open, staffed, supplied, or functional. Readiness and facility counts use different sources and years, so they are shown side by side and never merged into one score.
- **Ownership is mostly unlabelled.** Public primary facility ratios cannot be calculated reliably from WHO RDHUB because 98.29% of ownership values are `Unknown`. I do not assume unknown facilities are public.
- **Population denominator lag:** Per-person budget, spending, facility, and insurance figures use NBS 2023 state projections because no newer official NBS state-level projection datasheet has been published.
- **Partial budget and spending coverage:** Approved 2026 budgets cover 35 states. H1 2026 spending covers 34 states. Blank values are never treated as zero.
- **No LGA population or synthetic boundaries:** NBS Demographic Bulletin 2023 publishes state-level totals only. The map and tables show LGA facility counts without fabricated LGA per-capita ratios or synthetic boundary polygons.

## Web app

The web app uses a light and dark IBM Carbon-style theme. It has five pages:

- **National Overview:** Geopolitical zone filter with live KPI recalculation, a budget-versus-spending bar chart, an access-versus-insurance scatter plot, and a sortable 37-state ranking table. Charts and state rows link to the State Profile.
- **State Profile:** State selector, headline indicators, budget and spending history, insurance gap, readiness bars, and source notes for the selected state.
- **Nigeria Map:** Interactive 37-state choropleth on keyless OpenStreetMap tiles. Switch between eight metrics (insurance coverage, enrolment, facility density, population, approved budget, budget per person, H1 spending per person, and essential drugs). Click any state to see its figures and LGA facility table.
- **Facility Search:** Search and filter all 19,618 located facilities from the CSV, with state, LGA, level, ownership, and coordinate status filters, URL-persisted filters, desktop table, and mobile cards.
- **Notes & Sources:** Core analytical rule, data gap log, metric definitions, and automated validation report.

## Repository layout

- `data/` - Validated star-schema CSVs, `validation_summary.json`, and `validation_report.md`.
- `raw/manifest.csv` - Source URLs, download dates, file names, access statuses, and SHA-256 hashes.
- `scripts/` - `download_raw.py`, `build_data.py`, `validate_data.py`, and `build_web_data.py`.
- `powerbi/` - `page_plan.md`, `measures.dax`, `caregap_theme.json`, and `POWERBI_GUIDE.md`.
- `web/` - React, TypeScript, Vite, Tailwind CSS, Recharts, and Leaflet web app.
- `web/public/data/` - Data files served to the browser, including the web facility CSV and the 37-state GeoJSON.

## Running locally

### Rebuild and validate the data
```bash
python3 -m pip install -r requirements.txt
python3 scripts/download_raw.py
python3 scripts/build_data.py
python3 scripts/validate_data.py
python3 scripts/build_web_data.py
```

`scripts/download_raw.py` downloads the source files listed in `raw/manifest.csv` and checks every SHA-256 hash. `build_data.py` also needs `pdftotext` from Poppler to read the BudgIT PDF.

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
