import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, MapPin, Navigation, Phone, Search } from 'lucide-react';
import type { HospitalFacility } from '../../types/nursemate';
import { ModuleChrome } from '../ModuleChrome';

type FacilityFilter = 'all' | 'hospital' | 'emergency' | 'clinic' | 'pharmacy';

function makeMarkerIcon(category: HospitalFacility['category'], selected: boolean) {
  const fill =
    category === 'emergency'
      ? '#EF4444'
      : category === 'hospital'
        ? '#B8F135'
        : category === 'pharmacy'
          ? '#9CB3A6'
          : '#F6F3EC';
  const stroke = selected ? '#FFFFFF' : '#111413';
  const size = selected ? 28 : 20;

  return L.divIcon({
    className: 'nm-map-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${fill};border:3px solid ${stroke};box-shadow:0 4px 14px rgba(0,0,0,0.45);"></div>`,
  });
}

function safeExternalUrl(raw: string): string | null {
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

export function HospitalConnectModule() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [center, setCenter] = useState<{ lat: number; lon: number; label: string }>({
    lat: 12.9716,
    lon: 77.5946,
    label: 'Bengaluru Central',
  });
  const [searchText, setSearchText] = useState('');
  const [nameFilter, setNameFilter] = useState('');
  const [filter, setFilter] = useState<FacilityFilter>('all');
  const [facilities, setFacilities] = useState<HospitalFacility[]>([]);
  const [selected, setSelected] = useState<HospitalFacility | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  const fetchFacilities = useCallback(
    async (lat: number, lon: number, activeFilter: FacilityFilter, q: string) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          lat: String(lat),
          lon: String(lon),
          radius: '7000',
          filter: activeFilter,
          q,
        });
        const res = await fetch(`/api/hospitals/search?${params.toString()}`);
        const data = (await res.json()) as { facilities?: HospitalFacility[]; error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load nearby facilities.');
        }
        const list = data.facilities ?? [];
        setFacilities(list);
        setSelected((prev) => (prev && list.find((f) => f.id === prev.id)) || list[0] || null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to search OpenStreetMap right now.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Initialize Leaflet Map once
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lon],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load facilities whenever center or filter changes
  useEffect(() => {
    void fetchFacilities(center.lat, center.lon, filter, nameFilter);
    if (mapRef.current) {
      mapRef.current.setView([center.lat, center.lon], 13, { animate: true });
    }
  }, [center.lat, center.lon, filter, nameFilter, fetchFacilities]);

  // Sync Leaflet markers with facility results & selection
  useEffect(() => {
    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();

    // User / search origin pin
    L.circleMarker([center.lat, center.lon], {
      radius: 7,
      color: '#111413',
      fillColor: '#3B82F6',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(`Search origin: ${center.label}`)
      .addTo(layer);

    facilities.forEach((f) => {
      const isSelected = selected?.id === f.id;
      const marker = L.marker([f.lat, f.lon], {
        icon: makeMarkerIcon(f.category, isSelected),
      });
      marker.on('click', () => {
        setSelected(f);
        map.panTo([f.lat, f.lon], { animate: true });
      });
      marker.bindTooltip(f.name, { direction: 'top', offset: [0, -10] });
      marker.addTo(layer);
    });
  }, [center, facilities, selected]);

  const handleGeocodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) {
      setNameFilter('');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await fetch(`/api/hospitals/geocode?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          location?: { lat: number; lon: number; label: string };
        };
        if (data.location) {
          setNameFilter('');
          setCenter({
            lat: data.location.lat,
            lon: data.location.lon,
            label: data.location.label.split(',')[0] || q,
          });
          return;
        }
      }
      // Fallback: filter current area by facility name
      setNameFilter(q);
    } catch {
      setNameFilter(q);
    } finally {
      setLoading(false);
    }
  };

  const requestMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setNameFilter('');
        setCenter({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: 'Your current location',
        });
      },
      () => {
        setLocating(false);
        setError('Location permission denied or unavailable. Search by city or area above.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="min-h-screen bg-[#111413] text-[#F6F3EC]">
      <ModuleChrome
        title="Hospital Connect"
        subtitle="Live OpenStreetMap & Overpass API facility discovery"
        theme="dark"
      />

      <div className="mx-auto max-w-[1440px] px-6 py-6 md:px-12">
        {/* Search & Filter Toolbar */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-4 lg:flex-row lg:items-center">
          <form onSubmit={handleGeocodeSearch} className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CB3A6]" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search city, neighborhood, or hospital name..."
                aria-label="Search city or hospital"
                className="w-full rounded-xl border border-[#F6F3EC]/15 bg-[#111413] py-2.5 pl-9 pr-3 text-sm text-[#F6F3EC] placeholder:text-[#F6F3EC]/40 focus:border-[#B8F135] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#B8F135] px-4 py-2.5 text-xs font-semibold text-[#111413] hover:bg-[#c8f952] cursor-pointer whitespace-nowrap shrink-0"
            >
              Search Area
            </button>
            <button
              type="button"
              onClick={requestMyLocation}
              disabled={locating}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F6F3EC]/20 px-4 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:border-[#B8F135] hover:text-[#B8F135] cursor-pointer whitespace-nowrap shrink-0"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {locating ? 'Locating...' : 'Use My Location'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#111413] p-1">
            {(
              [
                ['all', 'All'],
                ['hospital', 'Hospitals'],
                ['emergency', 'Emergency'],
                ['clinic', 'Clinics'],
                ['pharmacy', 'Pharmacies'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  filter === key
                    ? 'bg-[#B8F135] text-[#111413]'
                    : 'text-[#F6F3EC]/70 hover:text-[#F6F3EC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div role="alert" className="mt-4 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]">
            {error}
          </div>
        ) : null}

        {/* Map + Facility Directory Grid */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Interactive Leaflet Map */}
          <div className="relative overflow-hidden rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] lg:col-span-7">
            <div
              ref={mapContainerRef}
              className="h-[380px] w-full sm:h-[480px] lg:h-[600px]"
              aria-label="Interactive OpenStreetMap hospital locator"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F6F3EC]/10 bg-[#16231E] px-4 py-2.5 text-xs text-[#9CB3A6]">
              <span>
                Origin: <strong className="text-[#F6F3EC]">{center.label}</strong>
              </span>
              <span className="font-mono-data tabular-nums">
                {loading ? 'Querying OpenStreetMap...' : `${facilities.length} facilities within 7 km`}
              </span>
            </div>
          </div>

          {/* Results + Selected Facility Details */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            {selected ? (
              <div className="rounded-2xl border border-[#B8F135]/40 bg-[#16231E] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[#B8F135]">
                      {selected.emergency ? '24/7 Emergency Capable' : selected.category} ·{' '}
                      <span className="font-mono-data tabular-nums">{selected.distanceKm} km</span>
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-[#F6F3EC]">
                      {selected.name}
                    </h2>
                  </div>
                </div>

                <p className="mt-2 flex items-start gap-2 text-xs text-[#F6F3EC]/75">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9CB3A6]" />
                  <span>{selected.address}</span>
                </p>
                <p className="mt-1 text-xs text-[#9CB3A6]">Hours: {selected.openingHours}</p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <a
                    href={`https://www.openstreetmap.org/directions?to=${selected.lat}%2C${selected.lon}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8F135] px-4 py-2 text-xs font-semibold text-[#111413] hover:bg-[#c8f952]"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Directions
                  </a>

                  {selected.phone ? (
                    <a
                      href={`tel:${selected.phone.replace(/[^+\d]/g, '')}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F6F3EC]/25 px-4 py-2 text-xs font-semibold text-[#F6F3EC] hover:border-[#B8F135]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {selected.phone}
                    </a>
                  ) : null}

                  {selected.website && safeExternalUrl(selected.website) ? (
                    <a
                      href={safeExternalUrl(selected.website)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F6F3EC]/20 px-4 py-2 text-xs font-medium text-[#9CB3A6] hover:text-[#F6F3EC]"
                    >
                      Website
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex-1 overflow-y-auto rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-4 max-h-[380px] lg:max-h-[400px]">
              <h3 className="text-xs font-semibold text-[#9CB3A6]">Nearby Directory</h3>

              {loading && facilities.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#9CB3A6]">
                  Loading real-time care centers...
                </p>
              ) : facilities.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#9CB3A6]">
                  No matching facilities found in this radius. Try clearing filters or searching another city.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-[#F6F3EC]/10">
                  {facilities.map((facility) => {
                    const active = selected?.id === facility.id;
                    return (
                      <button
                        key={facility.id}
                        type="button"
                        onClick={() => {
                          setSelected(facility);
                          mapRef.current?.panTo([facility.lat, facility.lon], { animate: true });
                        }}
                        className={`flex w-full items-start justify-between gap-3 py-3 text-left transition-colors cursor-pointer ${
                          active ? 'text-[#B8F135]' : 'text-[#F6F3EC] hover:text-[#B8F135]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-sm">{facility.name}</p>
                          <p className="mt-0.5 truncate text-xs text-[#9CB3A6]">
                            {facility.category} · {facility.address}
                          </p>
                        </div>
                        <span className="font-mono-data text-xs text-[#9CB3A6] tabular-nums shrink-0">
                          {facility.distanceKm} km
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
