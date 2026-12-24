# CareGap NG

CareGap NG is a public health access and financing analysis for Nigeria. I built it to answer five practical planning questions across all 36 states and the Federal Capital Territory using publicly published data only:

1. Where are people living far from available health facilities?
2. Which states have the most people per listed primary health facility, and where is public ownership missing?
3. Where does health insurance coverage fall furthest behind facility access?
4. How much do states budget and spend on health per person?
5. Where are facilities missing coordinates, type, ownership, or operating status?

## Why I built it

Public health discussions in Nigeria often mix national averages, outdated budgets, and unverified facility counts. I wanted one reproducible project that keeps every number tied to its source document, page number, and year, leaves missing state figures blank instead of turning them into zeroes, and separates physical facility presence from actual service readiness.

## Data sources

Every file downloaded during the build is logged with its exact URL, download date, status, and SHA-256 hash in `raw/manifest.csv`.

- **Health facilities (2026):** WHO Africa RDHUB Harmonised Facility List for Nigeria (`https://data.afro.who.int/home/analytics/facility-explorer/directory/NGA`, built 9 December 2026). The country summary publishes 20,732 total facilities and 19,618 with coordinates (94.63%). The public GeoJSON API returns the 19,618 located records; the 1,114 unlocated records are reported in headline totals and never fabricated.
- **Population baseline (2023 projection):** National Bureau of Statistics (NBS) Demographic Bulletin 2023, Annex 3 state projections (`https://microdata.nigerianstat.gov.ng/index.php/catalog/182/download/1395`), totalling 221,250,127 across 36 states and FCT. Every per-person metric labels this 2023 projection as its denominator.
- **State health budgets and H1 2026 spending (2026 / H1 2026):** BudgIT Nigeria's Subnational Health Expenditure Report, published November 2026 (`https://budgit.org/wp-content/uploads/2026/11/SubnationalReport.pdf`, Table 5, PDF pp. 24–26). Covers approved 2026 state health budgets (₦3.07 trillion across 34 states) and actual January–June 2026 spending (₦621.34 billion across 34 states). Rivers and Osun had no H1 2026 Budget Implementation Reports as of August 2026, and FCT is outside BudgIT's 36-state subnational scope; all three are left blank.
- **State health insurance coverage (Q3 2026 & Q3 2025):** Joint Annual Review (JAR) 2026 Statistical Book (`https://nigeriahealthwatch.com/wp-content/uploads/2026/11/JAR-2026.pdf`, Figure 175 & Table 19.4, PDF p. 289 / Report p. 253), publishing exact Q3 2026 enrolment for all 36 states and FCT totalling 24,098,965. NHIA's Q3 2025 state enrolment table (`Slide6.jpg`, total 21,101,156) is kept in a separate column for year-on-year comparison.
- **State boundaries:** GeoBoundaries NGA ADM1 simplified GeoJSON, sourced from GRID3 (CC BY 4.0), stored at `web/public/data/nga_states.geojson`. It has 37 state polygons used for the choropleth map and state selection.
- **Cross-checks and excluded sources:** GRID3 NGA Health Facilities v4.0 (released October 22, 2026) is recorded as a cross-check only and never merged with WHO RDHUB to avoid double counting. FMOH's Health Facility Registry (`https://hfr.health.gov.ng/`) timed out on 24 December 2026. The National Health Facility Survey (NHFS) 2023 microdata on the NBS catalog return "Data Access Not Available", so facility readiness is excluded from Release 1.

## Methods and data model

The Python pipeline in `scripts/build_data.py` produces a six-table star schema in `data/`:

- `dim_state.csv` — 37 canonical rows (36 states + FCT) with ISO state codes and geopolitical zones.
- `dim_lga.csv` — 774 LGAs present in the WHO RDHUB Nigeria facility source, with unique state-scoped IDs such as `NG-EK-IJERO` and `NG-OS-IJERO` so shared names and reused source codes stay separate.
- `dim_facility.csv` — 19,618 located facility records with canonical state/LGA keys, type, level, ownership, coordinates, and coordinate validation flags.
- `dim_population.csv` — 37 rows of NBS 2023 projected state population.
- `fact_state_health.csv` — 37 state rows with year-separated 2026 approved health budgets, H1 2026 actual health spending, 2025 prior-year budget/spending columns, Q3 2026 and Q3 2025 insurance enrolment, and exact PDF source pages.
- `fact_facility_snapshot.csv` — 19,618 facility flag rows for fast aggregation.

`scripts/validate_data.py` runs 16 automated reconciliation and integrity checks (37-state joins, unique state-scoped LGA IDs, zero duplicate facility IDs, Nigeria coordinate bounds, NBS 221,250,127 total, BudgIT ₦3.07tn and ₦621.34bn totals, JAR 24,098,965 total, blank-not-zero checks for Rivers, Osun, and FCT, and year/page provenance) and writes `data/validation_summary.json` and `data/validation_report.md`.

## Key findings

- **Primary facility pressure:** Across 19,618 located facilities, Nigeria averages 8.87 facilities per 100,000 people (11,278 people per facility). Urban states show the heaviest pressure on listed primary facilities: Lagos has 62,040 people per listed primary facility (221 primary facilities for 13.71M projected residents), followed by Rivers (24,811), Abia (21,484), FCT (19,697), and Anambra (18,535). Nasarawa (5,617), Taraba (6,078), and Adamawa (6,458) have the highest listed primary density per capita.
- **Insurance coverage gap:** By Q3 2026, 24,098,965 people were enrolled in approved health insurance schemes — 10.89% of the 2023 projected population, leaving 197.15 million uninsured. Delta (54.67%), Ekiti (31.81%), FCT (30.30%), and Lagos (24.79%) lead, while Bauchi (4.03%), Akwa Ibom (4.15%), Zamfara (4.57%), Benue (4.79%), and Borno (5.12%) remain at the bottom.
- **Budget vs actual mid-year spending:** Across 34 reporting states, approved 2026 health budgets averaged ₦14,906 per person (led by Abia at ₦36,012 and Ogun at ₦32,712), but actual H1 2026 spending averaged ₦3,017 per person (20.24% of annual budgets). Lagos (₦8,717/person) and Bayelsa (₦7,621/person) led mid-year spending, while Akwa Ibom (₦77/person) and Cross River (₦323/person) spent the least.
- **Facility registry metadata gaps:** 19,282 of 19,618 located facilities (98.29%) have `Unknown` ownership in WHO RDHUB (only 159 Public, 124 NGO/CBO, 38 Private, and 15 Faith-based; only 42 explicitly tagged Public Primary), 100% lack operating status, 137 lack facility type, and 1,114 unlocated facilities are omitted from the public GeoJSON API. Because public ownership is mostly unlabelled, the ranking uses all listed primary facilities and shows tagged Public Primary counts separately.

## Limits

- **Facility presence is not quality or readiness.** A coordinate point does not show whether a clinic is open, staffed, supplied, or functional.
- **Ownership is mostly unlabelled.** Public primary facility ratios cannot be calculated reliably from WHO RDHUB because 98.29% of ownership values are `Unknown`. I do not assume unknown facilities are public.
- **Population denominator lag:** Per-person budget, spending, facility, and insurance figures use NBS 2023 state projections because no newer official NBS state-level projection datasheet has been published.
- **No LGA population or synthetic boundaries:** NBS Demographic Bulletin 2023 publishes state-level totals only. The Access Map uses point clustering and LGA count tables without fabricated LGA per-capita ratios or synthetic boundary polygons.

## Web app

The web app has five pages: National Overview, State Profile, Access Map, Facility Search and Notes & Sources. The Access Map draws the 37 real state polygons and 19,618 facility points over keyless OpenStreetMap tiles. You can colour states by access, insurance, budget or spending, tap a state for its figures, and filter facility points. The National Overview has a clickable state ranking and a budget-versus-insurance scatter plot. All charts link to the state profile.

## Repository layout

- `data/` — Validated star-schema CSVs, `validation_summary.json`, and `validation_report.md`.
- `raw/manifest.csv` — Source URLs, download dates, file names, access statuses, and SHA-256 hashes.
- `scripts/` — `build_data.py`, `validate_data.py`, and `build_web_data.py`.
- `powerbi/` — `page_plan.md`, `measures.dax`, `caregap_theme.json`, and `POWERBI_GUIDE.md`.
- `web/` — React, TypeScript, Vite, Tailwind CSS, and Leaflet web app.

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
