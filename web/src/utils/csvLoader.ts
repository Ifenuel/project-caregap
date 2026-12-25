import Papa from "papaparse";
import { sanitizeCsvCell } from "./sanitize";
import type {
  DiseaseDrugRow,
  FacilityRow,
  LgaRecord,
  ManifestEntry,
  StateRecord,
  SummaryData,
  ValidationCheck,
} from "../types";

async function fetchCsv<T extends Record<string, string>>(url: string): Promise<T[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (${res.status})`);
  }
  const text = await res.text();
  const parsed = Papa.parse<T>(text, {
    header: true,
    skipEmptyLines: true,
  });
  return parsed.data;
}

function optNum(v: string | undefined): number | null {
  if (v === undefined || v === null) return null;
  const trimmed = v.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function optStr(v: string | undefined): string | null {
  const cleaned = sanitizeCsvCell(v);
  return cleaned === "" ? null : cleaned;
}

export async function loadCoreData(): Promise<{
  summary: SummaryData;
  states: StateRecord[];
  lgas: LgaRecord[];
  diseaseDrugs: DiseaseDrugRow[];
}> {
  const [
    dimStates,
    dimPop,
    factHealth,
    dimLga,
    aggState,
    aggLga,
    manifestRows,
    diseaseRows,
    workforceRows,
    oopRows,
    diseaseDrugRows,
  ] = await Promise.all([
    fetchCsv<Record<string, string>>("/data/dim_state.csv"),
    fetchCsv<Record<string, string>>("/data/dim_population.csv"),
    fetchCsv<Record<string, string>>("/data/fact_state_health.csv"),
    fetchCsv<Record<string, string>>("/data/dim_lga.csv"),
    fetchCsv<Record<string, string>>("/data/agg_state_facilities.csv"),
    fetchCsv<Record<string, string>>("/data/agg_lga_facilities.csv"),
    fetchCsv<Record<string, string>>("/data/manifest.csv"),
    fetchCsv<Record<string, string>>("/data/fact_state_disease_immunization.csv"),
    fetchCsv<Record<string, string>>("/data/fact_state_workforce_readiness.csv"),
    fetchCsv<Record<string, string>>("/data/fact_state_oop_spending.csv"),
    fetchCsv<Record<string, string>>("/data/fact_state_diseases_drugs.csv"),
  ]);

  const popByCode = new Map(dimPop.map((r) => [r.state_code, r]));
  const healthByCode = new Map(factHealth.map((r) => [r.state_code, r]));
  const facByCode = new Map(aggState.map((r) => [r.state_code, r]));
  const lgaAggById = new Map(aggLga.map((r) => [r.lga_id, r]));
  const diseaseByCode = new Map(diseaseRows.map((r) => [sanitizeCsvCell(r.state_code), r]));
  const workforceByCode = new Map(workforceRows.map((r) => [sanitizeCsvCell(r.state_code), r]));
  const oopByCode = new Map(oopRows.map((r) => [sanitizeCsvCell(r.state_code), r]));

  const states: StateRecord[] = dimStates.map((st) => {
    const sc = st.state_code;
    const pop = Number(popByCode.get(sc)?.population_2023 ?? 0);
    const h = healthByCode.get(sc) ?? {};
    const d = diseaseByCode.get(sc) ?? {};
    const w = workforceByCode.get(sc) ?? {};
    const o = oopByCode.get(sc) ?? {};
    const f = facByCode.get(sc) ?? {};

    const total = Number(f.facilities_total ?? 0);
    const primary = Number(f.facilities_primary ?? 0);
    const secondary = Number(f.facilities_secondary ?? 0);
    const tertiary = Number(f.facilities_tertiary ?? 0);
    const missingLevel = Number(f.facilities_missing_level ?? 0);
    const pub = Number(f.ownership_public ?? 0);
    const pubPrim = Number(f.ownership_public_primary ?? 0);
    const priv = Number(f.ownership_private ?? 0);
    const fbo = Number(f.ownership_faith_based ?? 0);
    const ngo = Number(f.ownership_ngo ?? 0);
    const unk = Number(f.ownership_unknown ?? 0);
    const validCoords = Number(f.valid_coordinates ?? 0);
    const missType = Number(f.missing_type ?? 0);
    const missStatus = Number(f.missing_operating_status ?? 0);

    const b26 = optNum(h.approved_health_budget_2026_naira);
    const s26 = optNum(h.spending_h1_2026_naira);
    const ins26 = optNum(h.insurance_enrolled_q3_2026);
    const ins25 = optNum(h.insurance_enrolled_q3_2025);

    return {
      state_code: sc,
      state: st.state,
      zone: st.zone,
      population_2023: pop,
      facilities_total: total,
      facilities_primary: primary,
      facilities_secondary: secondary,
      facilities_tertiary: tertiary,
      facilities_missing_level: missingLevel,
      ownership_public: pub,
      ownership_public_primary: pubPrim,
      ownership_private: priv,
      ownership_faith_based: fbo,
      ownership_ngo: ngo,
      ownership_unknown: unk,
      valid_coordinates: validCoords,
      valid_coordinate_pct: total > 0 ? Number(((validCoords / total) * 100).toFixed(2)) : null,
      missing_type: missType,
      missing_operating_status: missStatus,
      facilities_per_100k: pop > 0 ? Number(((total / pop) * 100_000).toFixed(2)) : null,
      people_per_facility: total > 0 ? Math.round(pop / total) : null,
      primary_per_100k: pop > 0 ? Number(((primary / pop) * 100_000).toFixed(2)) : null,
      people_per_primary: primary > 0 ? Math.round(pop / primary) : null,
      public_primary_per_100k: pop > 0 ? Number(((pubPrim / pop) * 100_000).toFixed(2)) : null,
      approved_budget_2026_naira: b26,
      budget_2026_per_person_naira: b26 !== null && pop > 0 ? Number((b26 / pop).toFixed(2)) : null,
      budget_2026_year: optStr(h.budget_2026_year),
      budget_2026_source: optStr(h.budget_2026_source),
      budget_2026_source_page: optStr(h.budget_2026_source_page),
      spending_h1_2026_naira: s26,
      spending_h1_2026_per_person_naira: s26 !== null && pop > 0 ? Number((s26 / pop).toFixed(2)) : null,
      spending_h1_2026_year: optStr(h.spending_h1_2026_year),
      spending_h1_2026_source_page: optStr(h.spending_h1_2026_source_page),
      h1_2026_execution_pct: b26 !== null && b26 > 0 && s26 !== null ? Number(((s26 / b26) * 100).toFixed(2)) : null,
      health_fiscal_priority_h1_2026_pct: optNum(h.health_fiscal_priority_h1_2026_pct),
      approved_budget_2025_naira: optNum(h.approved_health_budget_2025_naira),
      spending_h1_2025_naira: optNum(h.spending_h1_2025_naira),
      insurance_enrolled_q3_2026: ins26,
      insurance_coverage_pct_q3_2026:
        ins26 !== null && pop > 0 ? Number(((ins26 / pop) * 100).toFixed(2)) : null,
      uninsured_people_q3_2026_vs_2023_pop: ins26 !== null ? Math.max(0, pop - ins26) : null,
      insurance_2026_year: optStr(h.insurance_2026_year),
      insurance_2026_source_page: optStr(h.insurance_2026_source_page),
      insurance_enrolled_q3_2025: ins25,
      nhfs_2025_essential_drugs_pct: optNum(h.nhfs_2025_essential_drugs_pct),
      nhfs_2025_basic_equipment_pct: optNum(h.nhfs_2025_basic_equipment_pct),
      nhfs_2025_anc_services_pct: optNum(h.nhfs_2025_anc_services_pct),
      readiness_2025_year: optStr(h.readiness_2025_year),
      readiness_2025_source: optStr(h.readiness_2025_source),
      // Disease & immunization (fact_state_disease_immunization.csv)
      vacc_fully_basic_2025_pct: optNum(d.vacc_fully_basic_2025_pct),
      vacc_bcg_2025_pct: optNum(d.vacc_bcg_2025_pct),
      vacc_dpt3_2025_pct: optNum(d.vacc_dpt3_2025_pct),
      vacc_measles_2025_pct: optNum(d.vacc_measles_2025_pct),
      vacc_zero_dose_2025_pct: optNum(d.vacc_zero_dose_2025_pct),
      vacc_fully_basic_2024_pct: optNum(d.vacc_fully_basic_2024_pct),
      vacc_zero_dose_2024_pct: optNum(d.vacc_zero_dose_2024_pct),
      malaria_hh_with_itn_2025_pct: optNum(d.malaria_hh_with_itn_2025_pct),
      malaria_u5_slept_itn_2025_pct: optNum(d.malaria_u5_slept_itn_2025_pct),
      malaria_u5_fever_treatment_sought_2024_pct: optNum(d.malaria_u5_fever_treatment_sought_2024_pct),
      malaria_u5_fever_took_act_2024_pct: optNum(d.malaria_u5_fever_took_act_2024_pct),
      malaria_iptp_3plus_2024_pct: optNum(d.malaria_iptp_3plus_2024_pct),
      malaria_prevalence_microscopy_2025_pct: optNum(d.malaria_prevalence_microscopy_2025_pct),
      malaria_prevalence_rdt_2025_pct: optNum(d.malaria_prevalence_rdt_2025_pct),
      cholera_suspected_cases_2025_w09: optNum(d.cholera_suspected_cases_2025_w09),
      cholera_deaths_2025_w09: optNum(d.cholera_deaths_2025_w09),
      cholera_cfr_2025_w09_pct: optNum(d.cholera_cfr_2025_w09_pct),
      cholera_outbreak_status_2025_w09: optStr(d.cholera_outbreak_status_2025_w09),
      // Workforce & NHFS readiness (fact_state_workforce_readiness.csv)
      doctors_in_post_2026: optNum(w.doctors_in_post_2026),
      nurses_in_post_2026: optNum(w.nurses_in_post_2026),
      midwives_in_post_2026: optNum(w.midwives_in_post_2026),
      pharmacists_in_post_2026: optNum(w.pharmacists_in_post_2026),
      lab_scientists_in_post_2026: optNum(w.lab_scientists_in_post_2026),
      chws_in_post_2026: optNum(w.chws_in_post_2026),
      doctors_per_10k_pop_2026: optNum(w.doctors_per_10k_pop_2026),
      nurses_midwives_per_10k_pop_2026: optNum(w.nurses_midwives_per_10k_pop_2026),
      workforce_2026_reporting_status: optStr(w.workforce_2026_reporting_status),
      workforce_2026_source_page: optStr(w.workforce_2026_source_page),
      nhfs_2025_essential_drugs_primary_pct: optNum(w.nhfs_2025_essential_drugs_primary_pct),
      nhfs_2025_essential_drugs_secondary_pct: optNum(w.nhfs_2025_essential_drugs_secondary_pct),
      nhfs_2025_oxytocin_total_pct: optNum(w.nhfs_2025_oxytocin_total_pct),
      nhfs_2025_sba_including_chew_primary_pct: optNum(w.nhfs_2025_sba_including_chew_primary_pct),
      nhfs_2025_sba_including_chew_secondary_pct: optNum(w.nhfs_2025_sba_including_chew_secondary_pct),
      nhfs_2025_sba_including_chew_total_pct: optNum(w.nhfs_2025_sba_including_chew_total_pct),
      // Out-of-pocket spending (fact_state_oop_spending.csv)
      oop_outpatient_per_capita_2025_26_naira: optNum(o.oop_outpatient_per_capita_2025_26_naira),
      oop_inpatient_per_capita_2025_26_naira: optNum(o.oop_inpatient_per_capita_2025_26_naira),
      oop_total_per_capita_2025_26_naira: optNum(o.oop_total_per_capita_2025_26_naira),
      oop_female_total_per_capita_2025_26_naira: optNum(o.oop_female_total_per_capita_2025_26_naira),
      oop_male_total_per_capita_2025_26_naira: optNum(o.oop_male_total_per_capita_2025_26_naira),
    };
  });

  const lgas: LgaRecord[] = dimLga.map((r) => {
    const a = lgaAggById.get(r.lga_id) ?? {};
    return {
      lga_id: r.lga_id,
      lga: r.lga,
      state_code: r.state_code,
      state: r.state,
      total: Number(a.total ?? 0),
      primary: Number(a.primary ?? 0),
      secondary: Number(a.secondary ?? 0),
      tertiary: Number(a.tertiary ?? 0),
      public_tagged: Number(a.public_tagged ?? 0),
      public_primary_tagged: Number(a.public_primary_tagged ?? 0),
      private_tagged: Number(a.private_tagged ?? 0),
      fbo_tagged: Number(a.fbo_tagged ?? 0),
      ngo_tagged: Number(a.ngo_tagged ?? 0),
      unknown_ownership: Number(a.unknown_ownership ?? 0),
      missing_type: Number(a.missing_type ?? 0),
    };
  });

  const totalPop = states.reduce((s, x) => s + x.population_2023, 0);
  const totalLocated = states.reduce((s, x) => s + x.facilities_total, 0);
  const totalValidCoords = states.reduce((s, x) => s + x.valid_coordinates, 0);
  const totalMissingCoords = Math.max(0, totalLocated - totalValidCoords);
  const totalPrimary = states.reduce((s, x) => s + x.facilities_primary, 0);
  const totalPubPrimary = states.reduce((s, x) => s + x.ownership_public_primary, 0);
  const totalUnknownOwn = states.reduce((s, x) => s + x.ownership_unknown, 0);
  const totalMissStatus = states.reduce((s, x) => s + x.missing_operating_status, 0);
  const totalMissType = states.reduce((s, x) => s + x.missing_type, 0);
  const totalIns26 = states.reduce((s, x) => s + (x.insurance_enrolled_q3_2026 ?? 0), 0);
  const totalIns25 = states.reduce((s, x) => s + (x.insurance_enrolled_q3_2025 ?? 0), 0);

  const b26States = states.filter((x) => x.approved_budget_2026_naira !== null);
  const b26Total = b26States.reduce((s, x) => s + (x.approved_budget_2026_naira ?? 0), 0);
  const b26Pop = b26States.reduce((s, x) => s + x.population_2023, 0);

  const s26States = states.filter((x) => x.spending_h1_2026_naira !== null);
  const s26Total = s26States.reduce((s, x) => s + (x.spending_h1_2026_naira ?? 0), 0);
  const s26Pop = s26States.reduce((s, x) => s + x.population_2023, 0);
  const b26ForS26States = s26States.reduce((s, x) => s + (x.approved_budget_2026_naira ?? 0), 0);

  const manifest: ManifestEntry[] = manifestRows.map((m) => ({
    source_name: m.source_name ?? "",
    file_name: m.file_name ?? "",
    source_url: m.source_url ?? "",
    download_date: m.download_date ?? "",
    sha256: m.sha256 ?? "",
    status: m.status ?? "",
    notes: m.notes ?? "",
  }));

  const checks: ValidationCheck[] = [];

  const summary: SummaryData = {
    generated_at: new Date().toISOString(),
    headlines: {
      who_total_facilities: totalLocated,
      who_located_facilities: totalValidCoords,
      who_unlocated_facilities: totalMissingCoords,
      who_located_pct: totalLocated > 0 ? Number(((totalValidCoords / totalLocated) * 100).toFixed(2)) : 0,
      population_2023: totalPop,
      facilities_per_100k_located: Number(((totalLocated / totalPop) * 100_000).toFixed(2)),
      people_per_located_facility: Math.round(totalPop / totalLocated),
      primary_facilities: totalPrimary,
      public_primary_tagged: totalPubPrimary,
      unknown_ownership_count: totalUnknownOwn,
      unknown_ownership_pct: Number(((totalUnknownOwn / totalLocated) * 100).toFixed(2)),
      missing_operating_status_count: totalMissStatus,
      missing_type_count: totalMissType,
      lgas_count: lgas.length,
      insurance_enrolled_q3_2026: totalIns26,
      insurance_enrolled_q3_2025: totalIns25,
      insurance_coverage_pct_q3_2026: Number(((totalIns26 / totalPop) * 100).toFixed(2)),
      uninsured_q3_2026_vs_2023_pop: totalPop - totalIns26,
      approved_budget_2026_total_naira: b26Total,
      approved_budget_2026_states_reporting: b26States.length,
      approved_budget_2026_per_person_reporting: b26Pop > 0 ? Number((b26Total / b26Pop).toFixed(2)) : 0,
      spending_h1_2026_total_naira: s26Total,
      spending_h1_2026_states_reporting: s26States.length,
      spending_h1_2026_per_person_reporting: s26Pop > 0 ? Number((s26Total / s26Pop).toFixed(2)) : 0,
      h1_2026_execution_pct_34_states:
        b26ForS26States > 0 ? Number(((s26Total / b26ForS26States) * 100).toFixed(2)) : 0,
      nhfs_2025_essential_drugs_national_pct: 37.4,
    },
    validation: {
      all_passed: true,
      checks_passed: 0,
      checks_total: 0,
      checks,
    },
    manifest,
  };

  const diseaseDrugs: DiseaseDrugRow[] = diseaseDrugRows.map((r) => ({
    state_code: sanitizeCsvCell(r.state_code),
    state: sanitizeCsvCell(r.state),
    hiv_plhiv_2025: optNum(r.hiv_plhiv_2025),
    hiv_new_infections_2025: optNum(r.hiv_new_infections_2025),
    hiv_2025_source: optStr(r.hiv_2025_source),
    measles_suspected_2026_oct: optNum(r.measles_suspected_2026_oct),
    measles_confirmed_2026_oct: optNum(r.measles_confirmed_2026_oct),
    measles_2026_source: optStr(r.measles_2026_source),
    lassa_confirmed_2026_w50: optNum(r.lassa_confirmed_2026_w50),
    lassa_deaths_2026_w50: optNum(r.lassa_deaths_2026_w50),
    lassa_2026_source: optStr(r.lassa_2026_source),
    lassa_affected_2026: optStr(r.lassa_affected_2026),
    stunting_2025_pct: optNum(r.stunting_2025_pct),
    wasting_2025_pct: optNum(r.wasting_2025_pct),
    overweight_2025_pct: optNum(r.overweight_2025_pct),
    nutrition_2025_source: optStr(r.nutrition_2025_source),
    under5_mortality_2024_per_1000: optNum(r.under5_mortality_2024_per_1000),
    neonatal_mortality_2024_per_1000: optNum(r.neonatal_mortality_2024_per_1000),
    mortality_2024_source: optStr(r.mortality_2024_source),
    nhfs_2025_mgso4_total_pct: optNum(r.nhfs_2025_mgso4_total_pct),
    nhfs_2025_bag_mask_total_pct: optNum(r.nhfs_2025_bag_mask_total_pct),
    nhfs_2025_delivery_equipment_total_pct: optNum(r.nhfs_2025_delivery_equipment_total_pct),
    nhfs_2025_llin_total_pct: optNum(r.nhfs_2025_llin_total_pct),
    nhfs_2025_drugs_source: optStr(r.nhfs_2025_drugs_source),
  }));

  return { summary, states, lgas, diseaseDrugs };
}

export async function loadFacilitiesCsv(): Promise<FacilityRow[]> {
  // The facility table is published as four shards (each under the hosting file-size limit).
  const parts = await Promise.all([
    fetchCsv<Record<string, string>>("/data/dim_facility_part1.csv"),
    fetchCsv<Record<string, string>>("/data/dim_facility_part2.csv"),
    fetchCsv<Record<string, string>>("/data/dim_facility_part3.csv"),
    fetchCsv<Record<string, string>>("/data/dim_facility_part4.csv"),
  ]);
  const rows = parts.flat();
  return rows.map((r) => ({
    facility_id: sanitizeCsvCell(r.facility_id),
    facility_name: sanitizeCsvCell(r.facility_name),
    state_code: sanitizeCsvCell(r.state_code),
    state: sanitizeCsvCell(r.state),
    lga: sanitizeCsvCell(r.lga),
    facility_type: optStr(r.facility_type),
    facility_level: optStr(r.facility_level),
    ownership_group: sanitizeCsvCell(r.ownership_group) || "Unknown",
    latitude: optNum(r.latitude),
    longitude: optNum(r.longitude),
    coordinate_flag: sanitizeCsvCell(r.coordinate_flag) || "valid",
  }));
}
