import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet.markercluster";
import type { FeatureCollection, Geometry } from "geojson";
import type { FacilityTuple, LgaRecord, StateMetricKey, StateRecord } from "../types";
import { fmtDec, fmtInt, fmtNairaPerPerson, fmtPct } from "../utils/format";

interface Props {
  states: StateRecord[];
  lgas: LgaRecord[];
  facilities: FacilityTuple[];
  initialStateCode?: string;
  onChangeState?: (stateCode: string) => void;
  onOpenState?: (stateCode: string) => void;
}

interface NigeriaProps {
  shapeName: string;
  shapeISO: string;
}

type NigeriaGeo = FeatureCollection<Geometry, NigeriaProps>;

const OWNERSHIP_OPTIONS = ["All", "Public", "Private", "Faith-based", "NGO / CBO", "Unknown"];
const LEVEL_OPTIONS = ["All", "Primary", "Secondary", "Tertiary", "Missing"];
const COORD_OPTIONS = ["All", "valid", "missing", "invalid"];

const RAMPS = {
  teal: ["#CCFBF1", "#99F6E4", "#5EEAD4", "#2DD4BF", "#14B8A6", "#0F766E", "#115E59"],
  amber: ["#FEF3C7", "#FDE68A", "#FCD34D", "#FBBF24", "#F59E0B", "#D97706", "#B45309"],
};

interface MetricDef {
  key: StateMetricKey;
  label: string;
  shortLabel: string;
  format: (v: number | null | undefined) => string;
  ramp: keyof typeof RAMPS;
  hint: string;
}

const METRICS: MetricDef[] = [
  {
    key: "facilities_per_100k",
    label: "Facilities per 100,000 people",
    shortLabel: "Facilities / 100k",
    format: (v) => fmtDec(v, 2),
    ramp: "teal",
    hint: "Higher means more listed facilities per resident.",
  },
  {
    key: "people_per_primary",
    label: "People per listed primary facility",
    shortLabel: "People / primary",
    format: (v) => fmtInt(v),
    ramp: "amber",
    hint: "Higher means more people per listed primary facility.",
  },
  {
    key: "insurance_coverage_pct_q3_2026",
    label: "Health insurance coverage, Q3 2026",
    shortLabel: "Insurance % Q3 2026",
    format: (v) => fmtPct(v, 2),
    ramp: "teal",
    hint: "Share of the 2023 projected population enrolled in approved health insurance.",
  },
  {
    key: "budget_2026_per_person_naira",
    label: "Approved 2026 health budget per person",
    shortLabel: "Budget / person 2026",
    format: (v) => fmtNairaPerPerson(v),
    ramp: "teal",
    hint: "Approved 2026 state health budget divided by the 2023 projected population.",
  },
  {
    key: "spending_h1_2026_per_person_naira",
    label: "Actual H1 2026 health spending per person",
    shortLabel: "H1 spend / person 2026",
    format: (v) => fmtNairaPerPerson(v),
    ramp: "teal",
    hint: "Actual January to June 2026 state health spending divided by the 2023 projected population.",
  },
  {
    key: "primary_per_100k",
    label: "Listed primary facilities per 100,000 people",
    shortLabel: "Primary / 100k",
    format: (v) => fmtDec(v, 2),
    ramp: "teal",
    hint: "All listed primary facilities, including ownership tagged Unknown.",
  },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function AccessMap({ states, lgas, facilities, initialStateCode = "ALL", onChangeState, onOpenState }: Props) {
  const [stateFilter, setStateFilter] = useState<string>(initialStateCode || "ALL");
  const [lgaFilter, setLgaFilter] = useState<string>("ALL");
  const [ownershipFilter, setOwnershipFilter] = useState<string>("All");
  const [levelFilter, setLevelFilter] = useState<string>("All");
  const [coordFilter, setCoordFilter] = useState<string>("All");
  const [lgaSearch, setLgaSearch] = useState<string>("");
  const [metricKey, setMetricKey] = useState<StateMetricKey>("facilities_per_100k");
  const [showFacilities, setShowFacilities] = useState<boolean>(true);
  const [geo, setGeo] = useState<NigeriaGeo | null>(null);
  const [geoError, setGeoError] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const stateLayerRef = useRef<L.GeoJSON | null>(null);

  const stateByCode = useMemo(() => {
    const map = new Map<string, StateRecord>();
    states.forEach((s) => map.set(s.state_code, s));
    return map;
  }, [states]);

  const metric = METRICS.find((m) => m.key === metricKey) ?? METRICS[0];
  const selectedState = stateFilter !== "ALL" ? stateByCode.get(stateFilter) : undefined;

  useEffect(() => {
    if (initialStateCode && initialStateCode !== stateFilter) {
      setStateFilter(initialStateCode);
      setLgaFilter("ALL");
    }
    // Only react to prop changes from navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStateCode]);

  useEffect(() => {
    let cancelled = false;
    fetch("/data/nga_states.geojson")
      .then((res) => {
        if (!res.ok) throw new Error("boundary load failed");
        return res.json() as Promise<NigeriaGeo>;
      })
      .then((data) => {
        if (!cancelled) setGeo(data);
      })
      .catch(() => {
        if (!cancelled) setGeoError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rankedStates = useMemo(() => {
    return states
      .filter((s) => s[metric.key] !== null && s[metric.key] !== undefined)
      .sort((a, b) => (b[metric.key] as number) - (a[metric.key] as number));
  }, [states, metric.key]);

  const colorFor = useMemo(() => {
    const values = rankedStates.map((s) => s[metric.key] as number).sort((a, b) => a - b);
    const ramp = RAMPS[metric.ramp];
    return (state: StateRecord): string => {
      const value = state[metric.key];
      if (value === null || value === undefined) return "#E7E5E4";
      if (values.length === 0) return ramp[2];
      let below = 0;
      for (const v of values) {
        if (v <= value) below += 1;
      }
      const rank = below / values.length;
      const idx = Math.min(ramp.length - 1, Math.floor(rank * ramp.length * 0.999));
      return ramp[idx];
    };
  }, [rankedStates, metric]);

  const lgaOptions = useMemo(() => {
    const list = stateFilter === "ALL" ? lgas : lgas.filter((l) => l.state_code === stateFilter);
    return list;
  }, [lgas, stateFilter]);

  const filteredFacilities = useMemo(() => {
    return facilities.filter((f) => {
      if (stateFilter !== "ALL" && f[2] !== stateFilter) return false;
      if (lgaFilter !== "ALL" && f[4] !== lgaFilter) return false;
      if (ownershipFilter !== "All" && f[7] !== ownershipFilter) return false;
      if (levelFilter !== "All") {
        const lvl = f[6] ?? "Missing";
        if (lvl !== levelFilter) return false;
      }
      if (coordFilter !== "All") {
        if (coordFilter === "invalid") {
          if (!f[10].startsWith("invalid")) return false;
        } else if (f[10] !== coordFilter) {
          return false;
        }
      }
      return true;
    });
  }, [facilities, stateFilter, lgaFilter, ownershipFilter, levelFilter, coordFilter]);

  const filteredLgas = useMemo(() => {
    const q = lgaSearch.trim().toLowerCase();
    return lgaOptions
      .filter((l) => !q || l.lga.toLowerCase().includes(q) || l.state.toLowerCase().includes(q))
      .sort((a, b) => b.total - a.total);
  }, [lgaOptions, lgaSearch]);

  function selectState(code: string) {
    const next = code === "ALL" ? "ALL" : code;
    setStateFilter(next);
    setLgaFilter("ALL");
    onChangeState?.(next);
  }

  // Initialize the Leaflet map once.
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [9.082, 8.6753],
      zoom: 6,
      minZoom: 5,
      maxZoom: 18,
      preferCanvas: true,
    });

    // OpenStreetMap Germany tiles do not require an API key.
    L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Boundaries: GRID3 / geoBoundaries (CC BY 4.0)',
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(map);

    const cluster = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 46,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
    });
    map.addLayer(cluster);

    mapRef.current = map;
    clusterRef.current = cluster;

    return () => {
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      stateLayerRef.current = null;
    };
  }, []);

  // Draw the Nigeria state choropleth.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;

    if (stateLayerRef.current) {
      map.removeLayer(stateLayerRef.current);
      stateLayerRef.current = null;
    }

    const layer = L.geoJSON(geo as GeoJSON.GeoJsonObject, {
      style: (feature) => {
        const code = String((feature?.properties as NigeriaProps | undefined)?.shapeISO ?? "");
        const st = stateByCode.get(code);
        const isSelected = code === stateFilter;
        return {
          fillColor: st ? colorFor(st) : "#E7E5E4",
          fillOpacity: st ? 0.86 : 0.55,
          color: isSelected ? "#111827" : "#FFFFFF",
          weight: isSelected ? 3 : 1,
          opacity: 1,
        };
      },
      onEachFeature: (feature, stateLayer) => {
        const props = feature.properties as NigeriaProps;
        const code = props.shapeISO;
        const st = stateByCode.get(code);
        const value = st ? st[metric.key] : null;
        const valueText = value === null || value === undefined ? "No published value" : metric.format(value);
        stateLayer.bindTooltip(
          `<div style="font-family:Inter,system-ui,sans-serif;font-size:12px;line-height:1.4">
            <div style="font-weight:700;margin-bottom:2px">${escapeHtml(st?.state ?? props.shapeName)}</div>
            <div>${escapeHtml(metric.shortLabel)}: <strong>${escapeHtml(valueText)}</strong></div>
            <div style="color:#57534E;margin-top:2px">Tap for details</div>
          </div>`,
          { sticky: true, direction: "auto", opacity: 0.96 }
        );
        const shape = stateLayer as L.Path;
        shape.on({
          click: () => selectState(code),
          mouseover: () => {
            shape.setStyle({ weight: 2.5, color: "#0F766E" });
          },
          mouseout: () => {
            shape.setStyle({
              weight: code === stateFilter ? 3 : 1,
              color: code === stateFilter ? "#111827" : "#FFFFFF",
            });
          },
        });
      },
    });

    layer.addTo(map);
    stateLayerRef.current = layer;
    // selectState reads current props; rebuild when style inputs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, stateByCode, metric, colorFor, stateFilter]);

  // Fit the map to Nigeria or the selected state.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;
    const features =
      stateFilter === "ALL" ? geo.features : geo.features.filter((f) => f.properties?.shapeISO === stateFilter);
    if (features.length === 0) return;
    const bounds = L.geoJSON({ type: "FeatureCollection", features } as GeoJSON.GeoJsonObject).getBounds();
    map.fitBounds(bounds, { padding: [18, 18], maxZoom: stateFilter === "ALL" ? 6 : 8 });
  }, [geo, stateFilter]);

  // Facility point clusters.
  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!map || !cluster) return;

    cluster.clearLayers();
    if (!showFacilities) return;

    const markers: L.CircleMarker[] = [];
    for (let i = 0; i < filteredFacilities.length; i++) {
      const f = filteredFacilities[i];
      const lat = f[8];
      const lon = f[9];
      if (lat === null || lon === null) continue;

      const color = f[6] === "Tertiary" ? "#111827" : f[6] === "Secondary" ? "#B45309" : "#0F766E";
      const m = L.circleMarker([lat, lon], {
        radius: 4,
        fillColor: color,
        color: "#FFFFFF",
        weight: 1,
        fillOpacity: 0.9,
      });

      m.bindPopup(
        `<div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.45;color:#000;min-width:190px">
          <div style="font-weight:600;margin-bottom:4px">${escapeHtml(f[1])}</div>
          <div><strong>State / LGA:</strong> ${escapeHtml(f[3])} / ${escapeHtml(f[4])}</div>
          <div><strong>Level:</strong> ${escapeHtml(f[6] ?? "Missing")}</div>
          <div><strong>Type:</strong> ${escapeHtml(f[5] ?? "Missing")}</div>
          <div><strong>Ownership:</strong> ${escapeHtml(f[7])}</div>
          <div style="color:#57534E;margin-top:3px">${lat.toFixed(4)}, ${lon.toFixed(4)}</div>
        </div>`
      );
      markers.push(m);
    }
    cluster.addLayers(markers);
  }, [filteredFacilities, showFacilities]);

  function zoomToLga(l: LgaRecord) {
    setStateFilter(l.state_code);
    setLgaFilter(l.lga);
    onChangeState?.(l.state_code);
    if (mapRef.current && l.lat !== null && l.lon !== null) {
      mapRef.current.setView([l.lat, l.lon], 11);
      mapContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function resetAll() {
    setStateFilter("ALL");
    setLgaFilter("ALL");
    setOwnershipFilter("All");
    setLevelFilter("All");
    setCoordFilter("All");
    setLgaSearch("");
    setMetricKey("facilities_per_100k");
    setShowFacilities(true);
    onChangeState?.("ALL");
  }

  const hasFacilityFilter =
    stateFilter !== "ALL" ||
    lgaFilter !== "ALL" ||
    ownershipFilter !== "All" ||
    levelFilter !== "All" ||
    coordFilter !== "All";

  const ramp = RAMPS[metric.ramp];
  const metricValues = rankedStates.map((s) => s[metric.key] as number);
  const minValue = metricValues.length ? Math.min(...metricValues) : null;
  const maxValue = metricValues.length ? Math.max(...metricValues) : null;
  const missingCount = states.length - metricValues.length;
  const topStates = rankedStates.slice(0, 3);
  const bottomStates = rankedStates.slice(-3).reverse();

  return (
    <div className="space-y-5">
      <section className="bg-white border border-stone-200 rounded-lg p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif-editorial font-bold text-black">Nigeria Health Access Map</h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Real state boundaries and {fmtInt(filteredFacilities.length)} located facility points (WHO Africa RDHUB,
              Dec 2026). Tap a state to see its figures.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="min-h-[44px] px-3.5 py-2 rounded-md border border-stone-300 text-xs font-medium text-black hover:bg-stone-50 self-start sm:self-auto"
          >
            Reset map
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
          <div>
            <label htmlFor="map-metric" className="block text-xs font-medium text-stone-700 mb-1">
              Colour states by
            </label>
            <select
              id="map-metric"
              value={metricKey}
              onChange={(e) => setMetricKey(e.target.value as StateMetricKey)}
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            >
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            aria-pressed={showFacilities}
            onClick={() => setShowFacilities((v) => !v)}
            className={`min-h-[44px] px-4 py-2 rounded-md border text-sm font-medium transition-colors ${
              showFacilities
                ? "bg-[#0F766E] text-white border-[#0F766E]"
                : "bg-white text-black border-stone-300 hover:border-stone-500"
            }`}
          >
            Facility points: {showFacilities ? "On" : "Off"}
          </button>
        </div>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-600">
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-black">{metric.shortLabel}</span>
            <span>{minValue !== null ? metric.format(minValue) : "—"}</span>
            <span className="flex overflow-hidden rounded-sm border border-stone-300">
              {ramp.map((c) => (
                <span key={c} style={{ backgroundColor: c }} className="inline-block h-3 w-5" />
              ))}
            </span>
            <span>{maxValue !== null ? metric.format(maxValue) : "—"}</span>
          </div>
          {missingCount > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 rounded-sm border border-stone-300 bg-[#E7E5E4]" />
              No data ({missingCount})
            </span>
          ) : null}
          <span className="text-stone-500">{metric.hint}</span>
        </div>

        {geoError ? (
          <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            The state boundary file could not load. Facility points are still on the map. Refresh the page to try again.
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4">
          <div>
            <div
              ref={mapContainerRef}
              className="h-[420px] sm:h-[520px] w-full rounded-md border border-stone-200 z-0"
              aria-label="Interactive map of Nigeria states and health facilities"
            />
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#0F766E] inline-block" /> Primary
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#B45309] inline-block" /> Secondary
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#111827] inline-block" /> Tertiary
              </span>
            </div>
          </div>

          {/* Side panel */}
          <aside className="rounded-md border border-stone-200 bg-stone-50 p-4 h-fit">
            {selectedState ? (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-stone-500">Selected state</p>
                    <h3 className="mt-0.5 text-2xl font-serif-editorial font-bold text-black">{selectedState.state}</h3>
                    <p className="text-xs text-stone-600">{selectedState.zone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectState("ALL")}
                    className="min-h-[44px] px-2 text-xs font-medium text-[#0F766E] hover:underline"
                  >
                    Clear
                  </button>
                </div>

                <dl className="mt-3 divide-y divide-stone-200 text-sm">
                  <div className="py-2.5">
                    <dt className="text-xs text-stone-600">{metric.label}</dt>
                    <dd className="mt-0.5 text-xl font-semibold tabular-nums text-black">
                      {metric.format(selectedState[metric.key])}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-stone-600">Facilities / 100k</dt>
                    <dd className="font-medium tabular-nums">{fmtDec(selectedState.facilities_per_100k, 2)}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-stone-600">Listed facilities</dt>
                    <dd className="font-medium tabular-nums">{fmtInt(selectedState.facilities_total)}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-stone-600">People / primary</dt>
                    <dd className="font-medium tabular-nums">{fmtInt(selectedState.people_per_primary)}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-stone-600">Insurance Q3 2026</dt>
                    <dd className="font-medium tabular-nums">
                      {fmtPct(selectedState.insurance_coverage_pct_q3_2026, 2)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-stone-600">Budget / person 2026</dt>
                    <dd className="font-medium tabular-nums">
                      {fmtNairaPerPerson(selectedState.budget_2026_per_person_naira)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-stone-600">H1 spend / person 2026</dt>
                    <dd className="font-medium tabular-nums">
                      {fmtNairaPerPerson(selectedState.spending_h1_2026_per_person_naira)}
                    </dd>
                  </div>
                </dl>

                <p className="mt-2 text-xs text-stone-500">
                  Population denominator: NBS 2023 projection. Budget and spending are blank where BudgIT did not
                  publish a figure.
                </p>

                {onOpenState ? (
                  <button
                    type="button"
                    onClick={() => onOpenState(selectedState.state_code)}
                    className="mt-4 min-h-[44px] w-full rounded-md bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
                  >
                    Open full state profile
                  </button>
                ) : null}
              </div>
            ) : (
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-stone-500">How to use the map</p>
                <p className="mt-1 text-sm leading-relaxed text-stone-700">
                  Tap any state to see its health access, insurance and budget figures. Use the colour menu to change
                  the measure.
                </p>
                <div className="mt-4">
                  <p className="text-xs font-semibold text-black">Highest: {metric.shortLabel}</p>
                  <ul className="mt-1.5 space-y-1">
                    {topStates.map((s) => (
                      <li key={s.state_code}>
                        <button
                          type="button"
                          onClick={() => selectState(s.state_code)}
                          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-sm hover:bg-white"
                        >
                          <span className="text-[#0F766E]">{s.state}</span>
                          <span className="font-medium tabular-nums">{metric.format(s[metric.key])}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-3">
                  <p className="text-xs font-semibold text-black">Lowest: {metric.shortLabel}</p>
                  <ul className="mt-1.5 space-y-1">
                    {bottomStates.map((s) => (
                      <li key={s.state_code}>
                        <button
                          type="button"
                          onClick={() => selectState(s.state_code)}
                          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-sm hover:bg-white"
                        >
                          <span className="text-[#0F766E]">{s.state}</span>
                          <span className="font-medium tabular-nums">{metric.format(s[metric.key])}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </aside>
        </div>

        {/* Facility filters, collapsed by default so the map stays near the top */}
        <details className="mt-4 rounded-md border border-stone-200 bg-stone-50">
          <summary className="flex min-h-[44px] cursor-pointer items-center justify-between px-4 py-2 text-sm font-medium text-black">
            <span>
              Filter facility points
              {hasFacilityFilter ? " (filters active)" : " (state, LGA, ownership, level)"}
            </span>
          </summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 border-t border-stone-200 p-4">
            <div>
              <label htmlFor="map-state" className="block text-xs font-medium text-stone-700 mb-1">
                State
              </label>
              <select
                id="map-state"
                value={stateFilter}
                onChange={(e) => selectState(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
              >
                <option value="ALL">All 36 states &amp; FCT</option>
                {states.map((s) => (
                  <option key={s.state_code} value={s.state_code}>
                    {s.state}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="map-lga" className="block text-xs font-medium text-stone-700 mb-1">
                LGA ({lgaOptions.length})
              </label>
              <select
                id="map-lga"
                value={lgaFilter}
                onChange={(e) => setLgaFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
              >
                <option value="ALL">All LGAs</option>
                {lgaOptions.map((l) => (
                  <option key={l.lga_id} value={l.lga}>
                    {l.lga} ({l.total})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="map-ownership" className="block text-xs font-medium text-stone-700 mb-1">
                Ownership
              </label>
              <select
                id="map-ownership"
                value={ownershipFilter}
                onChange={(e) => setOwnershipFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
              >
                {OWNERSHIP_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="map-level" className="block text-xs font-medium text-stone-700 mb-1">
                Facility level
              </label>
              <select
                id="map-level"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
              >
                {LEVEL_OPTIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="map-coord" className="block text-xs font-medium text-stone-700 mb-1">
                Coordinate status
              </label>
              <select
                id="map-coord"
                value={coordFilter}
                onChange={(e) => setCoordFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
              >
                {COORD_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c === "All" ? "All statuses" : c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </details>

        {filteredFacilities.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">
            No facilities match the selected filters. Clear or reset the filters to see facility points.
          </p>
        ) : null}
      </section>

      {/* LGA Facility Table */}
      <section className="bg-white border border-stone-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-stone-200 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-serif-editorial font-bold text-black">
              LGA Facility Counts ({fmtInt(filteredLgas.length)} LGAs)
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              Click an LGA to zoom the map. NBS Demographic Bulletin 2023 has state-level projections only, so LGA
              per-person ratios are omitted.
            </p>
          </div>
          <input
            type="search"
            value={lgaSearch}
            onChange={(e) => setLgaSearch(e.target.value)}
            placeholder="Filter LGAs..."
            aria-label="Filter LGAs"
            className="min-h-[44px] w-full sm:w-64 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
              <tr>
                <th className="py-3 pl-5 pr-3 whitespace-nowrap">LGA</th>
                <th className="py-3 px-3 whitespace-nowrap">State</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Total (2026)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Primary</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Secondary</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Tertiary</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Tagged Public Primary</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Unknown Ownership</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredLgas.slice(0, 150).map((l) => (
                <tr key={l.lga_id} className="hover:bg-stone-50">
                  <td className="py-2 pl-5 pr-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => zoomToLga(l)}
                      className="min-h-[44px] text-left font-medium text-[#0F766E] hover:underline"
                    >
                      {l.lga}
                    </button>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap text-stone-600">{l.state}</td>
                  <td className="py-2 px-3 text-right tabular-nums font-medium">{fmtInt(l.total)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{fmtInt(l.primary)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{fmtInt(l.secondary)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{fmtInt(l.tertiary)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{fmtInt(l.public_primary_tagged)}</td>
                  <td className="py-2 pl-3 pr-5 text-right tabular-nums text-stone-600">
                    {fmtInt(l.unknown_ownership)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredLgas.length > 150 ? (
            <p className="p-3 text-xs text-stone-500 border-t border-stone-100">
              Showing top 150 of {fmtInt(filteredLgas.length)} LGAs by facility count. Filter by State or LGA name to
              narrow results.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
