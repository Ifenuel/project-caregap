export type TabId = "overview" | "state" | "map" | "search" | "diseases" | "notes";
export type ThemeMode = "light" | "dark";

export interface ManifestEntry {
  source_name: string;
  file_name: string;
  source_url: string;
  download_date: string;
  sha256: string;
  status: string;
  notes: string;
}

export interface ValidationCheck {
  name: string;
  passed: boolean;
  details: string;
}

export interface SummaryData {
  generated_at: string;
  headlines: {
    who_total_facilities: number;
    who_located_facilities: number;
    who_unlocated_facilities: number;
    who_located_pct: number;
    population_2023: number;
    facilities_per_100k_located: number;
    people_per_located_facility: number;
    primary_facilities: number;
    public_primary_tagged: number;
    unknown_ownership_count: number;
    unknown_ownership_pct: number;
    missing_operating_status_count: number;
    missing_type_count: number;
    lgas_count: number;
    insurance_enrolled_q3_2026: number;
    insurance_enrolled_q3_2025: number;
    insurance_coverage_pct_q3_2026: number;
    uninsured_q3_2026_vs_2023_pop: number;
    approved_budget_2026_total_naira: number;
    approved_budget_2026_states_reporting: number;
    approved_budget_2026_per_person_reporting: number;
    spending_h1_2026_total_naira: number;
    spending_h1_2026_states_reporting: number;
    spending_h1_2026_per_person_reporting: number;
    h1_2026_execution_pct_34_states: number;
    nhfs_2025_essential_drugs_national_pct: number;
  };
  validation: {
    all_passed: boolean;
    checks_passed: number;
    checks_total: number;
    checks: ValidationCheck[];
  };
  manifest: ManifestEntry[];
}

export interface StateRecord {
  state_code: string;
  state: string;
  zone: string;
  population_2023: number;
  facilities_total: number;
  facilities_primary: number;
  facilities_secondary: number;
  facilities_tertiary: number;
  facilities_missing_level: number;
  ownership_public: number;
  ownership_public_primary: number;
  ownership_private: number;
  ownership_faith_based: number;
  ownership_ngo: number;
  ownership_unknown: number;
  valid_coordinates: number;
  valid_coordinate_pct: number | null;
  missing_type: number;
  missing_operating_status: number;
  facilities_per_100k: number | null;
  people_per_facility: number | null;
  primary_per_100k: number | null;
  people_per_primary: number | null;
  public_primary_per_100k: number | null;
  approved_budget_2026_naira: number | null;
  budget_2026_per_person_naira: number | null;
  budget_2026_year: string | null;
  budget_2026_source: string | null;
  budget_2026_source_page: string | null;
  spending_h1_2026_naira: number | null;
  spending_h1_2026_per_person_naira: number | null;
  spending_h1_2026_year: string | null;
  spending_h1_2026_source_page: string | null;
  h1_2026_execution_pct: number | null;
  health_fiscal_priority_h1_2026_pct: number | null;
  approved_budget_2025_naira: number | null;
  spending_h1_2025_naira: number | null;
  insurance_enrolled_q3_2026: number | null;
  insurance_coverage_pct_q3_2026: number | null;
  uninsured_people_q3_2026_vs_2023_pop: number | null;
  insurance_2026_year: string | null;
  insurance_2026_source_page: string | null;
  insurance_enrolled_q3_2025: number | null;
  nhfs_2025_essential_drugs_pct: number | null;
  nhfs_2025_basic_equipment_pct: number | null;
  nhfs_2025_anc_services_pct: number | null;
  readiness_2025_year: string | null;
  readiness_2025_source: string | null;
  // Disease & immunization
  vacc_fully_basic_2025_pct: number | null;
  vacc_bcg_2025_pct: number | null;
  vacc_dpt3_2025_pct: number | null;
  vacc_measles_2025_pct: number | null;
  vacc_zero_dose_2025_pct: number | null;
  vacc_fully_basic_2024_pct: number | null;
  vacc_zero_dose_2024_pct: number | null;
  malaria_hh_with_itn_2025_pct: number | null;
  malaria_u5_slept_itn_2025_pct: number | null;
  malaria_u5_fever_treatment_sought_2024_pct: number | null;
  malaria_u5_fever_took_act_2024_pct: number | null;
  malaria_iptp_3plus_2024_pct: number | null;
  malaria_prevalence_microscopy_2025_pct: number | null;
  malaria_prevalence_rdt_2025_pct: number | null;
  cholera_suspected_cases_2025_w09: number | null;
  cholera_deaths_2025_w09: number | null;
  cholera_cfr_2025_w09_pct: number | null;
  cholera_outbreak_status_2025_w09: string | null;
  // Workforce & NHFS readiness
  doctors_in_post_2026: number | null;
  nurses_in_post_2026: number | null;
  midwives_in_post_2026: number | null;
  pharmacists_in_post_2026: number | null;
  lab_scientists_in_post_2026: number | null;
  chws_in_post_2026: number | null;
  doctors_per_10k_pop_2026: number | null;
  nurses_midwives_per_10k_pop_2026: number | null;
  workforce_2026_reporting_status: string | null;
  workforce_2026_source_page: string | null;
  nhfs_2025_essential_drugs_primary_pct: number | null;
  nhfs_2025_essential_drugs_secondary_pct: number | null;
  nhfs_2025_oxytocin_total_pct: number | null;
  nhfs_2025_sba_including_chew_primary_pct: number | null;
  nhfs_2025_sba_including_chew_secondary_pct: number | null;
  nhfs_2025_sba_including_chew_total_pct: number | null;
  // Out-of-pocket spending
  oop_outpatient_per_capita_2025_26_naira: number | null;
  oop_inpatient_per_capita_2025_26_naira: number | null;
  oop_total_per_capita_2025_26_naira: number | null;
  oop_female_total_per_capita_2025_26_naira: number | null;
  oop_male_total_per_capita_2025_26_naira: number | null;
}

export type StateMetricGroup = "insurance" | "facilities" | "budget" | "population" | "diseases";

export interface DiseaseDrugRow {
  state_code: string;
  state: string;
  hiv_plhiv_2025: number | null;
  hiv_new_infections_2025: number | null;
  hiv_2025_source: string | null;
  measles_suspected_2026_oct: number | null;
  measles_confirmed_2026_oct: number | null;
  measles_2026_source: string | null;
  lassa_confirmed_2026_w50: number | null;
  lassa_deaths_2026_w50: number | null;
  lassa_2026_source: string | null;
  lassa_affected_2026: string | null;
  stunting_2025_pct: number | null;
  wasting_2025_pct: number | null;
  overweight_2025_pct: number | null;
  nutrition_2025_source: string | null;
  under5_mortality_2024_per_1000: number | null;
  neonatal_mortality_2024_per_1000: number | null;
  mortality_2024_source: string | null;
  nhfs_2025_mgso4_total_pct: number | null;
  nhfs_2025_bag_mask_total_pct: number | null;
  nhfs_2025_delivery_equipment_total_pct: number | null;
  nhfs_2025_llin_total_pct: number | null;
  nhfs_2025_drugs_source: string | null;
}

export interface LgaRecord {
  lga_id: string;
  lga: string;
  state_code: string;
  state: string;
  total: number;
  primary: number;
  secondary: number;
  tertiary: number;
  public_tagged: number;
  public_primary_tagged: number;
  private_tagged: number;
  fbo_tagged: number;
  ngo_tagged: number;
  unknown_ownership: number;
  missing_type: number;
}

export interface FacilityRow {
  facility_id: string;
  facility_name: string;
  state_code: string;
  state: string;
  lga: string;
  facility_type: string | null;
  facility_level: string | null;
  ownership_group: string;
  latitude: number | null;
  longitude: number | null;
  coordinate_flag: string;
}
