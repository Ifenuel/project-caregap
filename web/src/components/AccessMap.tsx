import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet.markercluster";
import type { FacilityTuple, LgaRecord, StateRecord } from "../types";
import { fmtInt } from "../utils/format";

interface Props {
  states: StateRecord[];
  lgas: LgaRecord[];
  facilities: FacilityTuple[];
  initialStateCode?: string;
}

const OWNERSHIP_OPTIONS = ["All", "Public", "Private", "Faith-based", "NGO / CBO", "Unknown"];
const LEVEL_OPTIONS = ["All", "Primary", "Secondary", "Tertiary", "Missing"];
const COORD_OPTIONS = ["All", "valid", "missing", "invalid"];

export function AccessMap({ states, lgas, facilities, initialStateCode = "ALL" }: Props) {
  const [stateFilter, setStateFilter] = useState<string>(initialStateCode || "ALL");
  const [lgaFilter, setLgaFilter] = useState<string>("ALL");
  const [ownershipFilter, setOwnershipFilter] = useState<string>("All");
  const [levelFilter, setLevelFilter] = useState<string>("All");
  const [coordFilter, setCoordFilter] = useState<string>("All");
  const [lgaSearch, setLgaSearch] = useState<string>("");

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);

  useEffect(() => {
    if (initialStateCode && initialStateCode !== stateFilter) {
      setStateFilter(initialStateCode);
      setLgaFilter("ALL");
    }
  }, [initialStateCode]);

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

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [9.082, 8.6753],
      zoom: 6,
      minZoom: 5,
      maxZoom: 18,
      preferCanvas: true,
    });

    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; CARTO',
      subdomains: "abcd",
      maxZoom: 19,
    }).addTo(map);

    const cluster = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 52,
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
    };
  }, []);

  // Update clustered markers whenever filteredFacilities changes
  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!map || !cluster) return;

    cluster.clearLayers();

    const markers: L.CircleMarker[] = [];
    const bounds: [number, number][] = [];

    for (let i = 0; i < filteredFacilities.length; i++) {
      const f = filteredFacilities[i];
      const lat = f[8];
      const lon = f[9];
      if (lat === null || lon === null) continue;

      bounds.push([lat, lon]);
      const color =
        f[6] === "Tertiary" ? "#111827" : f[6] === "Secondary" ? "#B45309" : "#0F766E";

      const m = L.circleMarker([lat, lon], {
        radius: 5,
        fillColor: color,
        color: "#FFFFFF",
        weight: 1,
        fillOpacity: 0.9,
      });

      const safeName = f[1].replace(/</g, "&lt;").replace(/>/g, "&gt;");
      m.bindPopup(
        `<div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.45;color:#000;min-width:190px">
          <div style="font-weight:600;margin-bottom:4px">${safeName}</div>
          <div><strong>State / LGA:</strong> ${f[3]} — ${f[4]}</div>
          <div><strong>Level:</strong> ${f[6] ?? "Missing"}</div>
          <div><strong>Type:</strong> ${f[5] ?? "Missing"}</div>
          <div><strong>Ownership:</strong> ${f[7]}</div>
          <div style="color:#57534E;margin-top:3px">${lat.toFixed(4)}, ${lon.toFixed(4)}</div>
        </div>`
      );
      markers.push(m);
    }

    cluster.addLayers(markers);

    if (bounds.length > 0 && (stateFilter !== "ALL" || lgaFilter !== "ALL")) {
      map.fitBounds(bounds as L.LatLngBoundsExpression, { padding: [24, 24], maxZoom: 12 });
    } else if (stateFilter === "ALL" && lgaFilter === "ALL") {
      map.setView([9.082, 8.6753], 6);
    }
  }, [filteredFacilities, stateFilter, lgaFilter]);

  function zoomToLga(l: LgaRecord) {
    setStateFilter(l.state_code);
    setLgaFilter(l.lga);
    if (mapRef.current && l.lat !== null && l.lon !== null) {
      mapRef.current.setView([l.lat, l.lon], 11);
      mapContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <section className="bg-white border border-stone-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-xl font-serif-editorial font-bold text-black">Health Facility Access Map</h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Showing <span className="font-semibold text-black tabular-nums">{fmtInt(filteredFacilities.length)}</span>{" "}
              matching located facilities (WHO Africa RDHUB, Dec 2026). Open CartoDB Positron / OpenStreetMap tiles.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setStateFilter("ALL");
              setLgaFilter("ALL");
              setOwnershipFilter("All");
              setLevelFilter("All");
              setCoordFilter("All");
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-md border border-stone-300 text-xs font-medium text-black hover:bg-stone-50 self-start sm:self-auto"
          >
            Reset map filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="map-state" className="block text-xs font-medium text-stone-700 mb-1">
              State
            </label>
            <select
              id="map-state"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setLgaFilter("ALL");
              }}
              className="min-h-[44px] w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#0F766E] focus:outline-none"
            >
              <option value="ALL">All 37 states &amp; FCT</option>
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
              Facility Level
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
              Coordinate Status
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

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#0F766E] inline-block" /> Primary
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#B45309] inline-block" /> Secondary
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#111827] inline-block" /> Tertiary
          </span>
          <span className="text-stone-500">
            Point map only — no synthetic LGA boundary polygons are drawn.
          </span>
        </div>

        {/* Map container */}
        <div
          ref={mapContainerRef}
          className="mt-3 h-[420px] sm:h-[520px] w-full rounded-md border border-stone-200 z-0"
          aria-label="Interactive map of health facilities in Nigeria"
        />

        {filteredFacilities.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">
            No facilities match your selected map filters. Try resetting the filters above.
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
              Click any LGA to zoom the map. NBS Demographic Bulletin 2023 publishes state-level projections only, not
              LGA-level population, so LGA per-capita ratios are intentionally omitted rather than estimated.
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
