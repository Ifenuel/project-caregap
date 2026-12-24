export type TabId = "overview" | "state" | "map" | "search" | "notes";

export type StateMetricKey =
  | "facilities_per_100k"
  | "people_per_primary"
  | "insurance_coverage_pct_q3_2026"
  | "budget_2026_per_person_naira"
  | "spending_h1_2026_per_person_naira"
  | "primary_per_100k";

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
    approved_budget_2026_per_person_34_states: number;
    spending_h1_2026_total_naira: number;
    spending_h1_2026_states_reporting: number;
    spending_h1_2026_per_person_34_states: number;
    h1_2026_execution_pct_34_states: number;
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
  lat: number | null;
  lon: number | null;
}

export type FacilityTuple = [
  string, // 0: id
  string, // 1: name
  string, // 2: state_code
  string, // 3: state
  string, // 4: lga
  string | null, // 5: type
  string | null, // 6: level
  string, // 7: ownership_group
  number | null, // 8: lat
  number | null, // 9: lon
  string, // 10: coord_flag
];

export interface FacilitiesBundle {
  columns: string[];
  rows: FacilityTuple[];
}
