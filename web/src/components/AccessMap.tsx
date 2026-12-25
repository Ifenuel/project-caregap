import { escapeHtml } from "../utils/sanitize";
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import type { LgaRecord, StateRecord, ThemeMode } from "../types";
import {
  fmtDec,
  fmtInt,
  fmtNairaCompact,
  fmtNairaPerPerson,
  fmtPct,
  fmtPopCompact,
} from "../utils/format";

interface Props {
  states: StateRecord[];
  lgas: LgaRecord[];
  theme: ThemeMode;
  initialStateCode?: string;
  onOpenStateProfile: (stateCode: string) => void;
}

type MetricKey =
  | "insurance_coverage_pct_q3_2026"
  | "insurance_enrolled_q3_2026"
  | "facilities_per_100k"
  | "population_2023"
  | "approved_budget_2026_naira"
  | "budget_2026_per_person_naira"
  | "spending_h1_2026_per_person_naira"
  | "nhfs_2025_essential_drugs_pct"
  | "facilities_total"
  | "vacc_fully_basic_2025_pct";

interface MetricDef {
  key: MetricKey;
  label: string;
  year: string;
  format: (v: number | null) => string;
}

const METRICS: MetricDef[] = [
  { key: "insurance_coverage_pct_q3_2026", label: "Insurance Coverage %", year: "Q3 2026", format: fmtPct },
  { key: "insurance_enrolled_q3_2026", label: "Insurance Enrolment", year: "Q3 2026", format: fmtInt },
  { key: "facilities_total", label: "Facility Count", year: "2026", format: fmtInt },
  { key: "facilities_per_100k", label: "Facilities / 100k", year: "2026", format: (v) => fmtDec(v, 2) },
  { key: "population_2023", label: "Population", year: "2023 Proj.", format: fmtPopCompact },
  { key: "approved_budget_2026_naira", label: "Approved Budget", year: "2026", format: fmtNairaCompact },
  { key: "budget_2026_per_person_naira", label: "Budget / Person", year: "2026", format: fmtNairaPerPerson },
  { key: "spending_h1_2026_per_person_naira", label: "H1 Spending / Person", year: "H1 2026", format: fmtNairaPerPerson },
  { key: "nhfs_2025_essential_drugs_pct", label: "Essential Drugs %", year: "NHFS 2025", format: fmtPct },
  { key: "vacc_fully_basic_2025_pct", label: "Fully Vaccinated (8 basic) %", year: "2025–26 Mini DHS", format: fmtPct },
];

const LIGHT_RAMP = ["#E6F4F1", "#B2DFDB", "#4DB6AC", "#007D79", "#004144"];
const DARK_RAMP = ["#173333", "#004D4D", "#007D79", "#08BDBA", "#3DDBD9"];

function getChoroplethColor(
  value: number | null,
  min: number,
  max: number,
  isDark: boolean
): string {
  if (value === null || Number.isNaN(value)) {
    return isDark ? "#393939" : "#E0E0E0";
  }
  const ramp = isDark ? DARK_RAMP : LIGHT_RAMP;
  if (max <= min) return ramp[2];
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const idx = Math.min(ramp.length - 1, Math.floor(ratio * ramp.length));
  return ramp[idx];
}

export function AccessMap({
  states,
  lgas,
  theme,
  initialStateCode,
  onOpenStateProfile,
}: Props) {
  const [metric, setMetric] = useState<MetricKey>("insurance_coverage_pct_q3_2026");
  const [selectedCode, setSelectedCode] = useState<string>(
    initialStateCode && initialStateCode !== "ALL" ? initialStateCode : "NG-LA"
  );
  const [geojson, setGeojson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);

  const isDark = theme === "dark";
  const stateByCode = useMemo(() => new Map(states.map((s) => [s.state_code, s])), [states]);
  const activeMetric = useMemo(
    () => METRICS.find((m) => m.key === metric) ?? METRICS[0],
    [metric]
  );

  const { minVal, maxVal } = useMemo(() => {
    const vals = states
      .map((s) => s[metric])
      .filter((v): v is number => v !== null && Number.isFinite(v));
    if (!vals.length) return { minVal: 0, maxVal: 1 };
    return { minVal: Math.min(...vals), maxVal: Math.max(...vals) };
  }, [states, metric]);

  const selectedState = stateByCode.get(selectedCode) ?? states[0];
  const stateLgas = useMemo(() => {
    if (!selectedState) return [];
    return lgas
      .filter((l) => l.state_code === selectedState.state_code)
      .sort((a, b) => b.total - a.total);
  }, [lgas, selectedState]);

  // Fetch official Nigeria 37-state ADM1 GeoJSON
  useEffect(() => {
    let cancelled = false;
    fetch("/data/nigeria_states.geojson")
      .then((res) => {
        if (!res.ok) throw new Error("Unable to load Nigeria state boundaries.");
        return res.json();
      })
      .then((data: GeoJSON.FeatureCollection) => {
        if (!cancelled) {
          setGeojson(data);
          setMapError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMapError("Could not load the Nigeria state boundary map. Please refresh.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [9.082, 8.6753],
      zoom: 6,
      minZoom: 5,
      maxZoom: 10,
      scrollWheelZoom: false,
      zoomControl: true,
      attributionControl: true,
    });
    map.attributionControl.setPrefix("Boundaries: geoBoundaries / GRID3 (CC BY 4.0)");
    mapRef.current = map;
    const onResize = () => {
      map.invalidateSize();
      if (geoLayerRef.current) {
        map.fitBounds(geoLayerRef.current.getBounds(), { padding: [12, 12] });
      }
    };
    window.addEventListener("resize", onResize);
    (map as unknown as { _cgResize?: () => void })._cgResize = onResize;
    return () => {
      const handler = (map as unknown as { _cgResize?: () => void })._cgResize;
      if (handler) window.removeEventListener("resize", handler);
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
    };
  }, []);

  // Render clickable 37-state choropleth layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geojson) return;

    if (geoLayerRef.current) {
      map.removeLayer(geoLayerRef.current);
    }

    const layer = L.geoJSON(geojson, {
      style: (feature) => {
        const code = String(feature?.properties?.state_code ?? "");
        const st = stateByCode.get(code);
        const val = st ? st[metric] : null;
        const isSelected = code === selectedCode;
        return {
          fillColor: getChoroplethColor(val, minVal, maxVal, isDark),
          fillOpacity: 0.88,
          color: isSelected
            ? isDark
              ? "#FFFFFF"
              : "#000000"
            : isDark
            ? "#262626"
            : "#FFFFFF",
          weight: isSelected ? 2.5 : 1,
        };
      },
      onEachFeature: (feature, featureLayer) => {
        const code = String(feature?.properties?.state_code ?? "");
        const st = stateByCode.get(code);
        if (!st) return;

        const tooltipHtml = `
          <div style="min-width:190px;line-height:1.4">
            <div style="font-weight:700;font-size:13px">${escapeHtml(st.state)} <span style="font-weight:400;opacity:.75;font-size:11px">(${escapeHtml(st.zone)})</span></div>
            <div style="margin-top:4px;font-family:'IBM Plex Mono',monospace;font-size:11px">
              <div>Enrolment (Q3 2026): <strong>${escapeHtml(fmtInt(st.insurance_enrolled_q3_2026))}</strong> (${escapeHtml(fmtPct(st.insurance_coverage_pct_q3_2026))})</div>
              <div>Facilities (2026): <strong>${escapeHtml(fmtInt(st.facilities_total))}</strong> (${escapeHtml(fmtDec(st.facilities_per_100k))}/100k)</div>
              <div>Population (2023): <strong>${escapeHtml(fmtPopCompact(st.population_2023))}</strong></div>
              <div>2026 Health Budget: <strong>${escapeHtml(fmtNairaCompact(st.approved_budget_2026_naira))}</strong></div>
            </div>
          </div>
        `;

        featureLayer.bindTooltip(tooltipHtml, {
          sticky: true,
          className: "cg-map-tooltip",
          direction: "auto",
        });

        featureLayer.on("click", () => {
          setSelectedCode(code);
        });

        featureLayer.on("mouseover", () => {
          (featureLayer as L.Path).setStyle({
            weight: 2.2,
            color: isDark ? "#FFFFFF" : "#000000",
          });
        });

        featureLayer.on("mouseout", () => {
          const isSelected = code === selectedCode;
          (featureLayer as L.Path).setStyle({
            weight: isSelected ? 2.5 : 1,
            color: isSelected
              ? isDark
                ? "#FFFFFF"
                : "#000000"
              : isDark
              ? "#262626"
              : "#FFFFFF",
          });
        });
      },
    });

    layer.addTo(map);
    geoLayerRef.current = layer;

    // Always frame the whole of Nigeria (all 36 states + FCT); never zoom to one state.
    map.fitBounds(layer.getBounds(), { padding: [12, 12] });
  }, [geojson, stateByCode, metric, minVal, maxVal, selectedCode, isDark]);

  const ramp = isDark ? DARK_RAMP : LIGHT_RAMP;

  return (
    <div className="space-y-4">
      {/* Metric Layer + State dropdowns */}
      <section className="bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--cg-text)]">
              Nigeria 37-State Health Access Map
            </h2>
            <p className="text-xs text-[var(--cg-text-muted)]">
              All 36 states + FCT on one clean choropleth, with no facility pins. Choose one metric layer to colour the map, and pick a state from the list or by clicking it on the map.
            </p>
          </div>
          <span className="font-mono-data text-[11px] px-2 py-1 border border-[var(--cg-border)] text-[var(--cg-text-muted)] self-start whitespace-nowrap">
            {activeMetric.label} ({activeMetric.year})
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="min-w-0">
            <label
              htmlFor="map-metric-layer"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)] mb-1"
            >
              Metric Layer
            </label>
            <select
              id="map-metric-layer"
              value={metric}
              onChange={(e) => setMetric(e.target.value as MetricKey)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)] focus:outline-none focus:border-[var(--cg-accent)]"
            >
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label} ({m.year})
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label
              htmlFor="map-state-select"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-text-muted)] mb-1"
            >
              State
            </label>
            <select
              id="map-state-select"
              value={selectedState ? selectedState.state_code : ""}
              onChange={(e) => setSelectedCode(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-[2px] border border-[var(--cg-border-strong)] bg-[var(--cg-surface)] text-[var(--cg-text)] focus:outline-none focus:border-[var(--cg-accent)]"
            >
              {[...states]
                .sort((a, b) => a.state.localeCompare(b.state))
                .map((st) => (
                  <option key={st.state_code} value={st.state_code}>
                    {st.state}
                  </option>
                ))}
            </select>
          </div>
        </div>
      </section>

      {/* Map + Clickable State Inspection Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Leaflet Choropleth Map */}
        <div className="lg:col-span-7 bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] overflow-hidden flex flex-col">
          {mapError ? (
            <div className="p-10 text-center text-sm text-[var(--cg-text)]">{mapError}</div>
          ) : (
            <div ref={mapContainerRef} className="w-full h-[380px] sm:h-[520px] z-0 !bg-[var(--cg-surface-alt)]" />
          )}

          {/* Legend */}
          <div className="p-3 border-t border-[var(--cg-border)] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--cg-text-muted)]">
            <div className="flex items-center gap-2">
              <span className="font-mono-data">{activeMetric.format(minVal)}</span>
              <div className="flex h-3 w-32 border border-[var(--cg-border-strong)]">
                {ramp.map((c) => (
                  <span key={c} className="flex-1 h-full" style={{ backgroundColor: c }} />
                ))}
              </div>
              <span className="font-mono-data">{activeMetric.format(maxVal)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-3 border border-[var(--cg-border-strong)]"
                style={{ backgroundColor: isDark ? "#393939" : "#E0E0E0" }}
              />
              <span>Unreported / Blank (—)</span>
            </div>
          </div>
        </div>

        {/* Right: Selected State Inspection Panel */}
        {selectedState && (
          <aside className="lg:col-span-5 bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-[2px] p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--cg-border)]">
                <div>
                  <span className="font-mono-data text-[11px] uppercase tracking-wider text-[var(--cg-accent)]">
                    {selectedState.state_code} · {selectedState.zone}
                  </span>
                  <h3 className="text-xl font-bold text-[var(--cg-text)] mt-0.5">
                    {selectedState.state}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenStateProfile(selectedState.state_code)}
                  className="min-h-[44px] px-3 py-1.5 rounded-[2px] bg-[var(--cg-accent)] text-white dark:text-[#161616] text-xs font-semibold hover:opacity-90 shrink-0"
                >
                  Open State Detail →
                </button>
              </div>

              {/* Compact state summary (one table, no scattered cards) */}
              <div className="border border-[var(--cg-border)] rounded-[2px] overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <caption className="sr-only">Summary indicators for {selectedState.state}</caption>
                  <tbody className="divide-y divide-[var(--cg-border)]">
                    {[
                      {
                        label: "Insurance coverage",
                        period: "Q3 2026",
                        value: fmtPct(selectedState.insurance_coverage_pct_q3_2026),
                        note: `${fmtInt(selectedState.insurance_enrolled_q3_2026)} enrolled · ${fmtPopCompact(selectedState.uninsured_people_q3_2026_vs_2023_pop)} not enrolled`,
                      },
                      {
                        label: "Located facilities",
                        period: "Dec 2026",
                        value: fmtInt(selectedState.facilities_total),
                        note: `${fmtDec(selectedState.facilities_per_100k)} / 100k · ${fmtInt(selectedState.facilities_primary)} primary`,
                      },
                      {
                        label: "Approved health budget",
                        period: "2026",
                        value: fmtNairaCompact(selectedState.approved_budget_2026_naira),
                        note: `${fmtNairaPerPerson(selectedState.budget_2026_per_person_naira)} / person`,
                      },
                      {
                        label: "H1 actual spending",
                        period: "H1 2026",
                        value: fmtNairaCompact(selectedState.spending_h1_2026_naira),
                        note: `Execution ${fmtPct(selectedState.h1_2026_execution_pct)}`,
                      },
                      {
                        label: "Population",
                        period: "2023 NBS",
                        value: fmtInt(selectedState.population_2023),
                        note: `${stateLgas.length} LGAs`,
                      },
                      {
                        label: "Essential drugs available",
                        period: "NHFS 2025",
                        value: fmtPct(selectedState.nhfs_2025_essential_drugs_pct),
                        note: `Basic equipment ${fmtPct(selectedState.nhfs_2025_basic_equipment_pct)}`,
                      },
                    ].map((row) => (
                      <tr key={row.label} className="align-top">
                        <td className="py-2 px-3">
                          <div className="font-medium text-[var(--cg-text)]">{row.label}</div>
                          <div className="text-[11px] text-[var(--cg-text-muted)]">{row.note}</div>
                        </td>
                        <td className="py-2 px-2 text-[11px] font-mono-data text-[var(--cg-text-muted)] whitespace-nowrap">
                          {row.period}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-data font-semibold text-[var(--cg-text)] whitespace-nowrap">
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-[var(--cg-text-muted)]">
                Open State Detail for insurance, facilities, budget, population, and disease panels.
              </p>

              {/* Inline LGA Facility Table for Selected State */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-text-muted)]">
                    LGAs in {selectedState.state} ({stateLgas.length})
                  </h4>
                  <span className="text-[11px] text-[var(--cg-text-muted)]">
                    FMOH NHFR base + WHO RDHUB, 2026
                  </span>
                </div>
                <div className="max-h-[210px] overflow-y-auto border border-[var(--cg-border)] rounded-[2px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[var(--cg-surface-alt)] border-b border-[var(--cg-border)] text-[11px] text-[var(--cg-text-muted)]">
                      <tr>
                        <th className="py-1.5 px-2.5">LGA</th>
                        <th className="py-1.5 px-2 text-right">Total</th>
                        <th className="py-1.5 px-2 text-right">Primary</th>
                        <th className="py-1.5 px-2 text-right">Sec/Tert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cg-border)]">
                      {stateLgas.map((l) => (
                        <tr key={l.lga_id}>
                          <td className="py-1.5 px-2.5 font-medium text-[var(--cg-text)]">
                            {l.lga}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {fmtInt(l.total)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {fmtInt(l.primary)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-data">
                            {fmtInt(l.secondary + l.tertiary)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
