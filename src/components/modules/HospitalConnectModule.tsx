import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Clock,
  Cross,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  X,
} from 'lucide-react';
import type { HospitalFacility } from '../../types/nursemate';
import { ModuleChrome } from '../ModuleChrome';

// ============================================================================
// GEOAPIFY & PHOTON API CONFIGURATION (BROWSER FETCH ONLY, NO CUSTOM HEADERS)
// ============================================================================
// Put your Geoapify API key here (or override via VITE_GEOAPIFY_KEY).
const GEOAPIFY_KEY =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GEOAPIFY_KEY ||
  '0608126b717044db86c3cbf77f51d7f9'; // <-- API key config at top of file

const GEOAPIFY_PLACES_URL = 'https://api.geoapify.com/v2/places';
const GEOAPIFY_AUTOCOMPLETE_URL = 'https://api.geoapify.com/v1/geocode/autocomplete';
const GEOAPIFY_CATEGORIES =
  'healthcare.hospital,healthcare.clinic_or_praxis,healthcare.pharmacy,healthcare.dentist';
const GEOAPIFY_RADII_METERS = [8000, 20000, 50000] as const;

const PHOTON_API_URL = 'https://photon.komoot.io/api/';
const PHOTON_TAGS = [
  { query: 'hospital', tag: 'amenity:hospital', category: 'hospital' as const },
  { query: 'clinic', tag: 'amenity:clinic', category: 'clinic' as const },
  { query: 'pharmacy', tag: 'amenity:pharmacy', category: 'pharmacy' as const },
] as const;

// Free OpenStreetMap tiles (no API key needed). Dark theme uses CSS filter on Leaflet's tilePane.
const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_TILE_ATTRIBUTION = '&copy; OpenStreetMap contributors';

const DEFAULT_BENGALURU = {
  lat: 12.9716,
  lon: 77.5946,
  label: 'Bengaluru',
};

const REQUEST_TIMEOUT_MS = 14000;

// ============================================================================
// TYPES & HELPERS
// ============================================================================

type FacilityCategory = 'hospital' | 'clinic' | 'pharmacy';
type FacilityFilter = 'all' | FacilityCategory;
type OpenStatus = '24x7' | 'open' | 'closed' | 'unknown';

interface CareFacility {
  id: string;
  name: string;
  category: FacilityCategory;
  lat: number;
  lon: number;
  address: string;
  phone: string;
  openingHours: string;
  openStatus: OpenStatus;
  distanceKm: number;
}

interface GeoapifyFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    place_id?: string;
    name?: string;
    address_line1?: string;
    address_line2?: string;
    formatted?: string;
    lat?: number;
    lon?: number;
    categories?: string[];
    category?: string;
    result_type?: string;
    distance?: number;
    opening_hours?: string;
    contact?: {
      phone?: string;
      website?: string;
    };
    datasource?: {
      raw?: {
        phone?: string;
        ['contact:phone']?: string;
        opening_hours?: string;
        operator?: string;
      };
    };
  };
}

interface GeoapifyResponse {
  features?: GeoapifyFeature[];
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    city?: string;
    state?: string;
    country?: string;
    postcode?: string;
    phone?: string;
    opening_hours?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function parseOpenStatus(rawHours: string): OpenStatus {
  const clean = rawHours.trim();
  if (!clean) return 'unknown';
  if (/24\/7|24\s*hours|always\s*open/i.test(clean)) return '24x7';

  const match = clean.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!match) return 'unknown';

  const startMin = Number(match[1]) * 60 + Number(match[2]);
  const endMin = Number(match[3]) * 60 + Number(match[4]);
  const now = new Date();
  const currentMin = now.getHours() * 60 + now.getMinutes();

  if (endMin < startMin) {
    return currentMin >= startMin || currentMin <= endMin ? 'open' : 'closed';
  }
  return currentMin >= startMin && currentMin <= endMin ? 'open' : 'closed';
}

function mapGeoapifyCategory(categories: string[] = [], name = ''): FacilityCategory {
  const joined = categories.join(',').toLowerCase();
  if (joined.includes('pharmacy')) return 'pharmacy';
  if (joined.includes('clinic') || joined.includes('dentist')) return 'clinic';
  if (joined.includes('hospital')) return 'hospital';
  if (/\bpharmacy|chemist|medicals\b/i.test(name)) return 'pharmacy';
  if (/\bclinic|dental|polyclinic\b/i.test(name)) return 'clinic';
  return 'hospital';
}

function categoryLabel(cat: FacilityCategory): string {
  switch (cat) {
    case 'hospital':
      return 'Hospital';
    case 'clinic':
      return 'Clinic';
    case 'pharmacy':
      return 'Pharmacy';
  }
}

function categoryTextClass(cat: FacilityCategory): string {
  switch (cat) {
    case 'hospital':
      return 'text-[#F87171]';
    case 'clinic':
      return 'text-[#5EEAD4]';
    case 'pharmacy':
      return 'text-[#B8F23A]';
  }
}

function isGeoapifyMedicalPlace(feature: GeoapifyFeature): boolean {
  const p = feature.properties;
  if (!p) return false;
  const cat = (p.category || '').toLowerCase();
  const cats = (p.categories || []).join(',').toLowerCase();
  const title = (p.name || p.address_line1 || '').toLowerCase();
  return (
    cat.includes('healthcare') ||
    cats.includes('healthcare') ||
    /\b(hospital|clinic|medical|pharmacy|health centre|health center)\b/i.test(title)
  );
}

/**
 * Plain browser fetch() with no custom headers.
 * Checks response.ok, reads text safely, and runs JSON.parse inside try/catch.
 */
async function safePlainFetchJson<T>(url: string, outerSignal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const onOuterAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort();
    else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }

  try {
    const response = await fetch(url, { signal: controller.signal });
    const rawText = await response.text();
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    try {
      return JSON.parse(rawText) as T;
    } catch {
      throw new Error('Malformed JSON payload');
    }
  } catch (err) {
    if (timedOut) {
      throw new Error('Request timed out');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

function makeMarkerIcon(category: FacilityCategory, highlighted: boolean): L.DivIcon {
  // Hospital = Red, Clinic = Teal, Pharmacy = Lime
  const palette =
    category === 'hospital'
      ? { fill: '#EF4444', ring: '#FFFFFF', symbol: 'H', text: '#FFFFFF' }
      : category === 'clinic'
        ? { fill: '#14B8A6', ring: '#FFFFFF', symbol: '+', text: '#FFFFFF' }
        : { fill: '#B8F23A', ring: '#111413', symbol: 'Rx', text: '#111413' };

  const size = highlighted ? 32 : 24;
  const borderColor = highlighted ? '#B8F23A' : palette.ring;
  const shadow = highlighted
    ? '0 0 0 4px rgba(184,242,58,0.35), 0 8px 18px rgba(0,0,0,0.65)'
    : '0 4px 12px rgba(0,0,0,0.5)';

  return L.divIcon({
    className: 'nm-map-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${palette.fill};border:2.5px solid ${borderColor};color:${palette.text};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${highlighted ? 12 : 10}px;font-family:var(--font-mono);box-shadow:${shadow};">${palette.symbol}</div>`,
  });
}

function makeClusterIcon(count: number): L.DivIcon {
  const size = count >= 25 ? 42 : count >= 10 ? 36 : 32;
  return L.divIcon({
    className: 'nm-map-cluster',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#16231E;border:2.5px solid #B8F23A;color:#F6F3EC;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;font-family:var(--font-mono);font-variant-numeric:tabular-nums;box-shadow:0 6px 18px rgba(0,0,0,0.6);">${count}</div>`,
  });
}

// Unused HospitalFacility type reference preserved cleanly for module contract compatibility
export type _NurseMateHospitalContract = HospitalFacility;

// ============================================================================
// MAIN HOSPITAL CONNECT PAGE
// ============================================================================

export function HospitalConnectModule() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerInstancesRef = useRef<Map<string, L.Marker>>(new Map());
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const activeFetchControllerRef = useRef<AbortController | null>(null);
  const autocompleteControllerRef = useRef<AbortController | null>(null);
  const suppressAutoSearchUntilRef = useRef<number>(Date.now() + 1500);
  const lastQueriedCenterRef = useRef<{ lat: number; lon: number }>({
    lat: DEFAULT_BENGALURU.lat,
    lon: DEFAULT_BENGALURU.lon,
  });
  const panDebounceRef = useRef<number | null>(null);
  const pinnedFacilityRef = useRef<CareFacility | null>(null);

  const [center, setCenter] = useState<{ lat: number; lon: number; label: string }>(
    DEFAULT_BENGALURU,
  );
  const [mapTheme, setMapTheme] = useState<'dark' | 'light'>('dark');
  const [mapZoom, setMapZoom] = useState<number>(13);
  const [mapMovedPending, setMapMovedPending] = useState<boolean>(false);

  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<GeoapifyFeature[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [searchingPlace, setSearchingPlace] = useState(false);

  const [nameFilter, setNameFilter] = useState('');
  const [filter, setFilter] = useState<FacilityFilter>('all');

  const [facilities, setFacilities] = useState<CareFacility[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pendingPopupId, setPendingPopupId] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [locating, setLocating] = useState<boolean>(false);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('Loading nearby facilities...');
  const [locationNotice, setLocationNotice] = useState<string>('');

  // --------------------------------------------------------------------------
  // FETCH FACILITIES: PRIMARY GEOAPIFY PLACES (8km -> 20km -> 50km) -> PHOTON
  // --------------------------------------------------------------------------
  const fetchFacilitiesForPoint = useCallback(
    async (
      targetLat: number,
      targetLon: number,
      options?: {
        fitMapToResults?: boolean;
        pinnedFacility?: CareFacility | null;
      },
    ) => {
      activeFetchControllerRef.current?.abort();
      const controller = new AbortController();
      activeFetchControllerRef.current = controller;
      const { signal } = controller;

      setLoading(true);
      setLoadFailed(false);
      setMapMovedPending(false);
      lastQueriedCenterRef.current = { lat: targetLat, lon: targetLon };

      if (options?.pinnedFacility !== undefined) {
        pinnedFacilityRef.current = options.pinnedFacility;
      }

      let resolved: CareFacility[] = [];
      let sourceName = '';
      let geoapifyErrored = false;
      let photonErrored = false;

      const dedupeAndSort = (items: CareFacility[]): CareFacility[] => {
        const seen = new Map<string, CareFacility>();
        if (pinnedFacilityRef.current) {
          seen.set(pinnedFacilityRef.current.id, {
            ...pinnedFacilityRef.current,
            distanceKm: haversineKm(
              targetLat,
              targetLon,
              pinnedFacilityRef.current.lat,
              pinnedFacilityRef.current.lon,
            ),
          });
        }
        for (const item of items) {
          const coordKey = `${item.lat.toFixed(4)},${item.lon.toFixed(4)}:${item.name.toLowerCase().slice(0, 18)}`;
          if (!seen.has(item.id) && !seen.has(coordKey)) {
            seen.set(coordKey, item);
          }
        }
        const pinned = pinnedFacilityRef.current;
        return Array.from(seen.values()).sort((a, b) => {
          if (pinned && a.id === pinned.id) return -1;
          if (pinned && b.id === pinned.id) return 1;
          return a.distanceKm - b.distanceKm;
        });
      };

      try {
        // 1. PRIMARY: Geoapify Places API (8000m -> 20000m -> 50000m if < 5 results)
        for (const radiusMeters of GEOAPIFY_RADII_METERS) {
          if (signal.aborted) return;
          setStatusMessage(
            `Fetching healthcare places (${Math.round(radiusMeters / 1000)} km)...`,
          );

          const url =
            `${GEOAPIFY_PLACES_URL}?categories=${GEOAPIFY_CATEGORIES}` +
            `&filter=circle:${targetLon},${targetLat},${radiusMeters}` +
            `&bias=proximity:${targetLon},${targetLat}` +
            `&limit=100&apiKey=${encodeURIComponent(GEOAPIFY_KEY)}`;

          try {
            const data = await safePlainFetchJson<GeoapifyResponse>(url, signal);
            console.log(
              `[HospitalConnect] Geoapify Places (${radiusMeters}m) response:`,
              data,
            );

            const features = Array.isArray(data.features) ? data.features : [];
            const mapped: CareFacility[] = [];

            for (let idx = 0; idx < features.length; idx++) {
              const p = features[idx].properties;
              const coords = features[idx].geometry?.coordinates;
              const lat = typeof p?.lat === 'number' ? p.lat : coords?.[1];
              const lon = typeof p?.lon === 'number' ? p.lon : coords?.[0];
              if (typeof lat !== 'number' || typeof lon !== 'number') continue;

              const name =
                p?.name?.trim() ||
                p?.address_line1?.trim() ||
                p?.datasource?.raw?.operator?.trim() ||
                'Medical Facility';

              const category = mapGeoapifyCategory(p?.categories, name);
              const address =
                p?.address_line2?.trim() ||
                p?.formatted?.trim() ||
                'Address via OpenStreetMap';
              const phone =
                p?.contact?.phone?.trim() ||
                p?.datasource?.raw?.phone?.trim() ||
                p?.datasource?.raw?.['contact:phone']?.trim() ||
                '';
              const openingHours =
                p?.opening_hours?.trim() || p?.datasource?.raw?.opening_hours?.trim() || '';
              const distanceKm =
                typeof p?.distance === 'number'
                  ? Math.round((p.distance / 1000) * 10) / 10
                  : haversineKm(targetLat, targetLon, lat, lon);

              mapped.push({
                id: p?.place_id || `geo-${lat.toFixed(5)}-${lon.toFixed(5)}-${idx}`,
                name,
                category,
                lat,
                lon,
                address,
                phone,
                openingHours,
                openStatus: parseOpenStatus(openingHours),
                distanceKm,
              });
            }

            resolved = mapped;
            sourceName = 'Geoapify';
            geoapifyErrored = false;

            if (mapped.length >= 5) {
              break;
            }
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError' && signal.aborted) {
              return;
            }
            geoapifyErrored = true;
            console.log('[HospitalConnect] Geoapify Places failed:', err);
            break; // Fall straight through to Photon fallback
          }
        }

        // 2. FALLBACK: Photon (komoot) if Geoapify failed or returned 0 results
        if (!signal.aborted && resolved.length === 0) {
          setStatusMessage('Fetching fallback facilities from Photon...');
          const photonMerged: CareFacility[] = [];
          const seenCoords = new Set<string>();
          let succeededTagCalls = 0;

          const photonResults = await Promise.allSettled(
            PHOTON_TAGS.map(async (entry) => {
              const url =
                `${PHOTON_API_URL}?q=${encodeURIComponent(entry.query)}` +
                `&lat=${targetLat}&lon=${targetLon}` +
                `&osm_tag=${encodeURIComponent(entry.tag)}&limit=50`;
              const data = await safePlainFetchJson<PhotonResponse>(url, signal);
              console.log(`[HospitalConnect] Photon (${entry.tag}) response:`, data);
              return { entry, data };
            }),
          );

          if (signal.aborted) return;

          for (const res of photonResults) {
            if (res.status !== 'fulfilled') continue;
            succeededTagCalls += 1;
            const { entry, data } = res.value;
            const features = Array.isArray(data.features) ? data.features : [];

            for (const f of features) {
              const coords = f.geometry?.coordinates;
              if (!coords || coords.length < 2) continue;
              const lon = coords[0];
              const lat = coords[1];
              if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

              const coordKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
              if (seenCoords.has(coordKey)) continue;
              seenCoords.add(coordKey);

              const p = f.properties || {};
              const name = p.name?.trim() || `${categoryLabel(entry.category)} Facility`;
              const addrParts = [
                [p.housenumber, p.street].filter(Boolean).join(' ').trim(),
                p.district,
                p.city,
                p.state,
                p.country,
              ]
                .map((s) => (s || '').trim())
                .filter(Boolean);

              const distKm = haversineKm(targetLat, targetLon, lat, lon);
              // Keep regional radius reasonable (up to ~60 km around searched coordinate)
              if (distKm > 60) continue;

              const hours = p.opening_hours?.trim() || '';
              photonMerged.push({
                id: `photon-${p.osm_type || 'x'}-${p.osm_id || coordKey}`,
                name,
                category: entry.category,
                lat,
                lon,
                address: addrParts.join(', ') || 'Address via OpenStreetMap',
                phone: p.phone?.trim() || '',
                openingHours: hours,
                openStatus: parseOpenStatus(hours),
                distanceKm: distKm,
              });
            }
          }

          if (succeededTagCalls === 0) {
            photonErrored = true;
          } else {
            resolved = photonMerged;
            sourceName = 'Photon';
          }
        }

        if (signal.aborted) return;

        const finalList = dedupeAndSort(resolved);

        if (finalList.length === 0 && (geoapifyErrored || photonErrored)) {
          setFacilities([]);
          setSelectedId(null);
          setLoadFailed(true);
          setStatusMessage("Couldn't load live data");
          return;
        }

        setFacilities(finalList);
        setSelectedId((prev) => {
          if (pinnedFacilityRef.current) return pinnedFacilityRef.current.id;
          if (prev && finalList.some((f) => f.id === prev)) return prev;
          return finalList[0]?.id ?? null;
        });
        setStatusMessage(
          `${finalList.length} ${finalList.length === 1 ? 'facility' : 'facilities'} from ${sourceName || 'Geoapify'}`,
        );

        // Auto-fit bounds cleanly without re-triggering viewport drag search
        const map = mapRef.current;
        if (map && options?.fitMapToResults !== false && finalList.length > 0) {
          const boundsPoints = finalList
            .slice(0, 30)
            .map((f) => [f.lat, f.lon] as [number, number]);
          boundsPoints.push([targetLat, targetLon]);
          suppressAutoSearchUntilRef.current = Date.now() + 1400;
          map.fitBounds(L.latLngBounds(boundsPoints), {
            padding: [42, 42],
            maxZoom: pinnedFacilityRef.current ? 15 : 14,
            animate: true,
          });
          setMapMovedPending(false);
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [],
  );

  const fetchRef = useRef(fetchFacilitiesForPoint);
  fetchRef.current = fetchFacilitiesForPoint;

  // --------------------------------------------------------------------------
  // INITIALIZE LEAFLET MAP ONCE + OSM TILES + DARK/LIGHT TILEPANE FILTER
  // --------------------------------------------------------------------------
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    suppressAutoSearchUntilRef.current = Date.now() + 1500;
    const map = L.map(el, {
      center: [DEFAULT_BENGALURU.lat, DEFAULT_BENGALURU.lon],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.style.filter =
        'invert(100%) hue-rotate(180deg) brightness(92%) contrast(90%) saturate(85%)';
    }

    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layer;

    const handleUserViewportChange = () => {
      const c = map.getCenter();
      const movedKm = haversineKm(
        lastQueriedCenterRef.current.lat,
        lastQueriedCenterRef.current.lon,
        c.lat,
        c.lng,
      );
      if (movedKm < 0.25) return;

      setMapMovedPending(true);
      if (panDebounceRef.current !== null) {
        window.clearTimeout(panDebounceRef.current);
      }
      panDebounceRef.current = window.setTimeout(() => {
        pinnedFacilityRef.current = null;
        setCenter({ lat: c.lat, lon: c.lng, label: 'Map viewport area' });
        void fetchRef.current(c.lat, c.lng, { fitMapToResults: false });
      }, 600);
    };

    map.on('dragend', () => {
      handleUserViewportChange();
    });

    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
      if (Date.now() > suppressAutoSearchUntilRef.current) {
        handleUserViewportChange();
      }
    });

    // Ensure map renders tiles cleanly after mount & layout changes
    window.setTimeout(() => map.invalidateSize(), 60);
    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    resizeObs?.observe(el);

    return () => {
      if (panDebounceRef.current !== null) {
        window.clearTimeout(panDebounceRef.current);
      }
      resizeObs?.disconnect();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.style.filter =
        mapTheme === 'dark'
          ? 'invert(100%) hue-rotate(180deg) brightness(92%) contrast(90%) saturate(85%)'
          : '';
    }
  }, [mapTheme]);

  // --------------------------------------------------------------------------
  // STARTUP: CENTER ON BENGALURU, FETCH IMMEDIATELY, THEN ASK GEOLOCATION
  // --------------------------------------------------------------------------
  useEffect(() => {
    void fetchRef.current(DEFAULT_BENGALURU.lat, DEFAULT_BENGALURU.lon, {
      fitMapToResults: true,
    });

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false);
          setLocationNotice('');
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          setCenter({ lat, lon, label: 'Your current location' });
          suppressAutoSearchUntilRef.current = Date.now() + 1400;
          mapRef.current?.setView([lat, lon], 13, { animate: true });
          void fetchRef.current(lat, lon, { fitMapToResults: true });
        },
        () => {
          setLocating(false);
        },
        { enableHighAccuracy: false, timeout: 7000 },
      );
    }

    return () => {
      activeFetchControllerRef.current?.abort();
    };
  }, []);

  // --------------------------------------------------------------------------
  // LIVE SEARCH AUTOCOMPLETE VIA GEOAPIFY GEOCODING (WORLDWIDE)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const q = searchText.trim();
    autocompleteControllerRef.current?.abort();

    if (q.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const controller = new AbortController();
    autocompleteControllerRef.current = controller;

    const timer = window.setTimeout(async () => {
      try {
        const url =
          `${GEOAPIFY_AUTOCOMPLETE_URL}?text=${encodeURIComponent(q)}` +
          `&limit=6&apiKey=${encodeURIComponent(GEOAPIFY_KEY)}`;
        const data = await safePlainFetchJson<GeoapifyResponse>(url, controller.signal);
        console.log('[HospitalConnect] Geoapify Autocomplete response:', data);
        if (!controller.signal.aborted) {
          const items = Array.isArray(data.features) ? data.features.slice(0, 6) : [];
          setSuggestions(items);
          setActiveSuggestionIdx(-1);
          setShowSuggestions(items.length > 0);
        }
      } catch {
        // Silent typeahead failure; manual submit handles direct search
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchText]);

  // --------------------------------------------------------------------------
  // FILTER COUNTS & CLIENT-SIDE FILTERED LIST
  // --------------------------------------------------------------------------
  const categoryCounts = useMemo(() => {
    const counts: Record<FacilityFilter, number> = {
      all: facilities.length,
      hospital: 0,
      clinic: 0,
      pharmacy: 0,
    };
    for (const f of facilities) {
      counts[f.category] += 1;
    }
    return counts;
  }, [facilities]);

  const visibleFacilities = useMemo(() => {
    const needle = nameFilter.trim().toLowerCase();
    return facilities
      .filter((f) => {
        if (filter !== 'all' && f.category !== filter) return false;
        if (needle) {
          const hay = `${f.name} ${f.address} ${categoryLabel(f.category)}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (pinnedFacilityRef.current?.id === a.id) return -1;
        if (pinnedFacilityRef.current?.id === b.id) return 1;
        return a.distanceKm - b.distanceKm;
      });
  }, [facilities, filter, nameFilter]);

  const scrollCardIntoView = useCallback((id: string) => {
    const card = cardRefs.current.get(id);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, []);

  // --------------------------------------------------------------------------
  // LEAFLET MARKERS + CLUSTERING + POPUPS
  // --------------------------------------------------------------------------
  useEffect(() => {
    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    markerInstancesRef.current.clear();

    // Blue origin pin
    L.circleMarker([center.lat, center.lon], {
      radius: 7,
      color: '#FFFFFF',
      fillColor: '#5B9BFF',
      fillOpacity: 1,
      weight: 2.5,
    })
      .bindPopup(
        `<div style="font-size:12px;"><strong>Search origin</strong><br/>${escapeHtml(center.label)}</div>`,
      )
      .addTo(layer);

    const shouldCluster = mapZoom <= 13 && visibleFacilities.length > 12;
    const cellSizeDeg = mapZoom <= 10 ? 0.09 : mapZoom <= 11 ? 0.045 : mapZoom <= 12 ? 0.022 : 0.011;

    const buckets = new Map<string, CareFacility[]>();
    if (shouldCluster) {
      for (const f of visibleFacilities) {
        if (f.id === selectedId || f.id === hoveredId) {
          buckets.set(`solo-${f.id}`, [f]);
          continue;
        }
        const key = `${Math.floor(f.lat / cellSizeDeg)}:${Math.floor(f.lon / cellSizeDeg)}`;
        const arr = buckets.get(key) || [];
        arr.push(f);
        buckets.set(key, arr);
      }
    } else {
      for (const f of visibleFacilities) {
        buckets.set(`solo-${f.id}`, [f]);
      }
    }

    buckets.forEach((group) => {
      if (group.length > 1) {
        const avgLat = group.reduce((s, item) => s + item.lat, 0) / group.length;
        const avgLon = group.reduce((s, item) => s + item.lon, 0) / group.length;
        const cluster = L.marker([avgLat, avgLon], {
          icon: makeClusterIcon(group.length),
        });
        cluster.on('click', () => {
          suppressAutoSearchUntilRef.current = Date.now() + 1200;
          map.setView([avgLat, avgLon], Math.min(16, mapZoom + 2), { animate: true });
        });
        cluster.bindTooltip(`${group.length} facilities — click to zoom`, {
          direction: 'top',
          offset: [0, -10],
        });
        cluster.addTo(layer);
        return;
      }

      const f = group[0];
      const highlighted = f.id === selectedId || f.id === hoveredId;
      const marker = L.marker([f.lat, f.lon], {
        icon: makeMarkerIcon(f.category, highlighted),
        zIndexOffset: highlighted ? 600 : 0,
      });

      const dirsUrl = `https://www.google.com/maps/dir/?api=1&destination=${f.lat},${f.lon}`;
      const phoneClean = f.phone ? f.phone.replace(/[^+\d]/g, '') : '';
      const popupHtml = `
        <div style="min-width:210px;max-width:260px;font-family:var(--font-sans);">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#B8F23A;">
            ${escapeHtml(categoryLabel(f.category))} · ${f.distanceKm} km
          </div>
          <div style="margin-top:3px;font-size:14px;font-weight:700;color:#F6F3EC;line-height:1.25;">
            ${escapeHtml(f.name)}
          </div>
          <div style="margin-top:5px;font-size:11px;color:#C6D4CB;line-height:1.35;">
            ${escapeHtml(f.address)}
          </div>
          ${
            f.phone
              ? `<div style="margin-top:5px;font-size:11px;color:#F6F3EC;">Phone: <a href="tel:${escapeHtml(phoneClean)}" style="color:#B8F23A;text-decoration:underline;">${escapeHtml(f.phone)}</a></div>`
              : ''
          }
          <div style="margin-top:8px;">
            <a href="${dirsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#B8F23A;color:#111413;padding:5px 10px;border-radius:8px;font-size:11px;font-weight:700;text-decoration:none;">
              Directions →
            </a>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        setSelectedId(f.id);
        scrollCardIntoView(f.id);
      });
      marker.bindTooltip(`${f.name} (${f.distanceKm} km)`, {
        direction: 'top',
        offset: [0, -12],
      });
      marker.addTo(layer);
      markerInstancesRef.current.set(f.id, marker);
    });

    if (pendingPopupId) {
      const target = markerInstancesRef.current.get(pendingPopupId);
      if (target) {
        target.openPopup();
        setPendingPopupId(null);
      }
    }
  }, [
    center,
    visibleFacilities,
    selectedId,
    hoveredId,
    mapZoom,
    scrollCardIntoView,
    pendingPopupId,
  ]);

  // --------------------------------------------------------------------------
  // APPLY SELECTED GEOAPIFY PLACE OR HOSPITAL ("manipal hospital", CITIES, ETC.)
  // --------------------------------------------------------------------------
  const applyGeoapifySelection = useCallback((feature: GeoapifyFeature) => {
    const p = feature.properties;
    const coords = feature.geometry?.coordinates;
    const lat = typeof p?.lat === 'number' ? p.lat : coords?.[1];
    const lon = typeof p?.lon === 'number' ? p.lon : coords?.[0];
    if (typeof lat !== 'number' || typeof lon !== 'number') return;

    const label = p?.name?.trim() || p?.address_line1?.trim() || p?.formatted?.split(',')[0] || 'Selected location';
    const isMedical = isGeoapifyMedicalPlace(feature);

    let pinned: CareFacility | null = null;
    if (isMedical) {
      const cat = mapGeoapifyCategory(p?.categories || (p?.category ? [p.category] : []), label);
      const phone =
        p?.contact?.phone?.trim() ||
        p?.datasource?.raw?.phone?.trim() ||
        p?.datasource?.raw?.['contact:phone']?.trim() ||
        '';
      const hours = p?.opening_hours?.trim() || p?.datasource?.raw?.opening_hours?.trim() || '';
      pinned = {
        id: p?.place_id || `search-pin-${lat.toFixed(5)}-${lon.toFixed(5)}`,
        name: label,
        category: cat,
        lat,
        lon,
        address: p?.address_line2?.trim() || p?.formatted?.trim() || label,
        phone,
        openingHours: hours,
        openStatus: parseOpenStatus(hours),
        distanceKm: 0,
      };
      setSelectedId(pinned.id);
      setPendingPopupId(pinned.id);
    } else {
      setPendingPopupId(null);
    }

    setShowSuggestions(false);
    setCenter({ lat, lon, label });
    suppressAutoSearchUntilRef.current = Date.now() + 1400;
    mapRef.current?.flyTo([lat, lon], isMedical ? 15 : 13, { animate: true });

    void fetchRef.current(lat, lon, {
      fitMapToResults: true,
      pinnedFacility: pinned,
    });
  }, []);

  const handlePlaceSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) {
      setNameFilter('');
      return;
    }

    setShowSuggestions(false);
    setSearchingPlace(true);
    try {
      const url =
        `${GEOAPIFY_AUTOCOMPLETE_URL}?text=${encodeURIComponent(q)}` +
        `&limit=5&apiKey=${encodeURIComponent(GEOAPIFY_KEY)}`;
      const data = await safePlainFetchJson<GeoapifyResponse>(url);
      console.log('[HospitalConnect] Geoapify Search submit response:', data);
      if (Array.isArray(data.features) && data.features.length > 0) {
        applyGeoapifySelection(data.features[0]);
        return;
      }
      setNameFilter(q);
    } catch {
      setNameFilter(q);
    } finally {
      setSearchingPlace(false);
    }
  };

  const requestMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is unavailable in this browser. Search any city above.');
      return;
    }
    setLocating(true);
    setLocationNotice('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        pinnedFacilityRef.current = null;
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCenter({ lat, lon, label: 'Your current location' });
        suppressAutoSearchUntilRef.current = Date.now() + 1400;
        mapRef.current?.flyTo([lat, lon], 13, { animate: true });
        void fetchRef.current(lat, lon, { fitMapToResults: true, pinnedFacility: null });
      },
      () => {
        setLocating(false);
        setLocationNotice('Location access denied. Search any city or hospital name above.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleSearchCurrentViewport = () => {
    const map = mapRef.current;
    if (!map) return;
    if (panDebounceRef.current !== null) {
      window.clearTimeout(panDebounceRef.current);
    }
    const c = map.getCenter();
    pinnedFacilityRef.current = null;
    setCenter({ lat: c.lat, lon: c.lng, label: 'Map viewport area' });
    void fetchRef.current(c.lat, c.lng, { fitMapToResults: false, pinnedFacility: null });
  };

  const handleFocusFacilityOnMap = (f: CareFacility) => {
    setSelectedId(f.id);
    const map = mapRef.current;
    if (!map) return;
    suppressAutoSearchUntilRef.current = Date.now() + 1000;
    map.setView([f.lat, f.lon], Math.max(map.getZoom(), 15), { animate: true });
    window.setTimeout(() => {
      markerInstancesRef.current.get(f.id)?.openPopup();
    }, 320);
  };

  return (
    <div className="min-h-screen bg-[#111413] text-[#F6F3EC]">
      <ModuleChrome
        title="Hospital Connect"
        subtitle="Global healthcare locator powered by Geoapify & OpenStreetMap"
        theme="dark"
      />

      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-12">
        {/* TOP SEARCH, GEOLOCATION & CATEGORY FILTER TOOLBAR */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <form
              onSubmit={handlePlaceSearchSubmit}
              className="relative flex flex-1 flex-wrap items-center gap-2"
            >
              <div className="relative flex-1 min-w-[240px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CB3A6]" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onFocus={() => {
                    if (suggestions.length > 0) setShowSuggestions(true);
                  }}
                  onKeyDown={(e) => {
                    if (!showSuggestions || suggestions.length === 0) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setActiveSuggestionIdx((idx) => (idx + 1) % suggestions.length);
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setActiveSuggestionIdx((idx) =>
                        idx <= 0 ? suggestions.length - 1 : idx - 1,
                      );
                    } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                      e.preventDefault();
                      applyGeoapifySelection(suggestions[activeSuggestionIdx]);
                    } else if (e.key === 'Escape') {
                      setShowSuggestions(false);
                    }
                  }}
                  placeholder="Search hospital (e.g. Manipal Hospital), clinic, or city..."
                  aria-label="Search hospital or city"
                  aria-expanded={showSuggestions}
                  aria-autocomplete="list"
                  className="w-full rounded-xl border border-[#F6F3EC]/15 bg-[#111413] py-2.5 pl-9 pr-9 text-sm text-[#F6F3EC] placeholder:text-[#9CB3A6]/65 focus:border-[#B8F23A] focus:outline-none"
                />

                {searchText ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchText('');
                      setSuggestions([]);
                      setShowSuggestions(false);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#9CB3A6] hover:text-[#F6F3EC] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}

                {/* GEOAPIFY LIVE AUTOCOMPLETE DROPDOWN */}
                {showSuggestions && suggestions.length > 0 ? (
                  <div
                    role="listbox"
                    className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-[#F6F3EC]/20 bg-[#111413] shadow-2xl"
                  >
                    {suggestions.map((item, idx) => {
                      const p = item.properties;
                      const isPoi = isGeoapifyMedicalPlace(item);
                      const primary =
                        p?.name?.trim() ||
                        p?.address_line1?.trim() ||
                        p?.formatted?.split(',')[0] ||
                        'Place';
                      const secondary =
                        p?.address_line2?.trim() || p?.formatted?.trim() || '';
                      const active = idx === activeSuggestionIdx;

                      return (
                        <button
                          key={p?.place_id || `${idx}-${primary}`}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseDown={(ev) => {
                            ev.preventDefault();
                            applyGeoapifySelection(item);
                          }}
                          className={`flex w-full items-start gap-2.5 border-b border-[#F6F3EC]/8 px-3.5 py-2.5 text-left text-xs transition-colors last:border-b-0 cursor-pointer ${
                            active ? 'bg-[#16231E] text-[#B8F23A]' : 'hover:bg-[#16231E]/75'
                          }`}
                        >
                          {isPoi ? (
                            <Cross className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F87171]" />
                          ) : (
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B8F23A]" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-[#F6F3EC]">
                              {primary}
                            </span>
                            {secondary ? (
                              <span className="block truncate text-[11px] text-[#9CB3A6]">
                                {secondary}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={searchingPlace}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8F23A] px-4 py-2.5 text-xs font-semibold text-[#111413] hover:bg-[#c8f952] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
              >
                {searchingPlace ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Search Area
              </button>

              <button
                type="button"
                onClick={requestMyLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F6F3EC]/20 px-4 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:border-[#B8F23A] hover:text-[#B8F23A] cursor-pointer whitespace-nowrap shrink-0"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {locating ? 'Locating...' : 'Use My Location'}
              </button>

              <button
                type="button"
                onClick={() => setMapTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                aria-label="Toggle dark or light map tiles"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F6F3EC]/20 px-3.5 py-2.5 text-xs font-medium text-[#C6D4CB] hover:border-[#B8F23A] hover:text-[#F6F3EC] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Layers className="h-3.5 w-3.5" />
                {mapTheme === 'dark' ? 'Light Map' : 'Dark Map'}
              </button>
            </form>

            {/* FILTER CHIPS: All, Hospitals, Clinics, Pharmacies WITH LIVE COUNTS */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#111413] p-1">
              {(
                [
                  ['all', 'All'],
                  ['hospital', 'Hospitals'],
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
                      ? 'bg-[#B8F23A] text-[#111413] font-semibold'
                      : 'text-[#C6D4CB] hover:text-[#F6F3EC]'
                  }`}
                >
                  {label}{' '}
                  <span className="font-mono-data tabular-nums opacity-80">
                    ({categoryCounts[key]})
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* STATUS LINE */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F6F3EC]/10 pt-2.5 text-xs text-[#C6D4CB]">
            <div className="flex items-center gap-2" aria-live="polite">
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8F23A]" />
              ) : (
                <Stethoscope className="h-3.5 w-3.5 text-[#B8F23A]" />
              )}
              <span>{statusMessage}</span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#9CB3A6]">
              <span>
                Origin: <strong className="text-[#F6F3EC]">{center.label}</strong>
              </span>
              <span className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" /> Hospital
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#14B8A6]" /> Clinic
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#B8F23A]" /> Pharmacy
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* FAILURE BANNER IF BOTH GEOAPIFY AND PHOTON FAIL */}
        {loadFailed ? (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#FCA5A5]"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#F87171]" />
              <span>Couldn&apos;t load live data</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchRef.current(center.lat, center.lon, { fitMapToResults: false })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCA5A5] px-3 py-1 font-semibold text-[#111413] hover:bg-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        ) : null}

        {locationNotice ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#F6F3EC]/15 bg-[#16231E] px-4 py-2 text-xs text-[#C6D4CB]">
            <span>{locationNotice}</span>
            <button
              type="button"
              onClick={() => setLocationNotice('')}
              className="text-[#9CB3A6] hover:text-[#F6F3EC] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* LEAFLET MAP + MATCHING FIXED-HEIGHT NEARBY DIRECTORY */}
        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT: INTERACTIVE LEAFLET MAP */}
          <div className="relative overflow-hidden rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] lg:col-span-7">
            <div
              ref={mapContainerRef}
              className="h-[300px] w-full sm:h-[380px] lg:h-[520px]"
              aria-label="Interactive OpenStreetMap medical center locator"
            />

            {mapMovedPending ? (
              <div className="pointer-events-none absolute inset-x-0 top-3 z-[400] flex justify-center">
                <button
                  type="button"
                  onClick={handleSearchCurrentViewport}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[#111413]/20 bg-[#B8F23A] px-4 py-2 text-xs font-semibold text-[#111413] shadow-xl hover:bg-[#c8f952] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Search this area
                </button>
              </div>
            ) : null}
          </div>

          {/* RIGHT: FIXED-HEIGHT SCROLLABLE "NEARBY DIRECTORY" MATCHING MAP */}
          <div className="flex h-[460px] flex-col overflow-hidden rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] lg:col-span-5 lg:h-[520px]">
            <div className="border-b border-[#F6F3EC]/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[#F6F3EC]">
                  Nearby Directory
                </h2>
                <span className="font-mono-data text-xs text-[#9CB3A6] tabular-nums">
                  {visibleFacilities.length} shown
                </span>
              </div>

              <div className="relative mt-2.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CB3A6]" />
                <input
                  type="text"
                  value={nameFilter}
                  onChange={(e) => setNameFilter(e.target.value)}
                  placeholder="Filter list by name or address..."
                  aria-label="Filter nearby directory by text"
                  className="w-full rounded-xl border border-[#F6F3EC]/12 bg-[#111413] py-2 pl-8 pr-8 text-xs text-[#F6F3EC] placeholder:text-[#9CB3A6]/60 focus:border-[#B8F23A] focus:outline-none"
                />
                {nameFilter ? (
                  <button
                    type="button"
                    onClick={() => setNameFilter('')}
                    aria-label="Clear text filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CB3A6] hover:text-[#F6F3EC] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {loading && facilities.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="animate-pulse rounded-xl border border-[#F6F3EC]/10 bg-[#111413]/75 p-3.5"
                  >
                    <div className="h-3 w-24 rounded bg-[#F6F3EC]/15" />
                    <div className="mt-2.5 h-4 w-3/4 rounded bg-[#F6F3EC]/20" />
                    <div className="mt-2 h-3 w-full rounded bg-[#F6F3EC]/10" />
                    <div className="mt-3 flex gap-2">
                      <div className="h-7 w-20 rounded-lg bg-[#F6F3EC]/12" />
                      <div className="h-7 w-24 rounded-lg bg-[#F6F3EC]/12" />
                    </div>
                  </div>
                ))
              ) : loadFailed && visibleFacilities.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-4 py-10 text-center">
                  <AlertTriangle className="h-8 w-8 text-[#F87171]" />
                  <p className="mt-3 text-sm font-semibold text-[#F6F3EC]">
                    Couldn&apos;t load live data
                  </p>
                  <p className="mt-1 text-xs text-[#9CB3A6]">
                    Both Geoapify and Photon failed to respond right now.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void fetchRef.current(center.lat, center.lon, { fitMapToResults: false })
                    }
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#B8F23A] px-4 py-2 text-xs font-semibold text-[#111413] hover:bg-[#c8f952] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              ) : visibleFacilities.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-4 py-10 text-center">
                  <ShieldAlert className="h-8 w-8 text-[#9CB3A6]" />
                  <p className="mt-3 text-sm font-medium text-[#F6F3EC]">
                    No facilities match the active filter
                  </p>
                  <p className="mt-1 text-xs text-[#9CB3A6]">
                    Clear the category or text filter, or search another area.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFilter('all');
                      setNameFilter('');
                    }}
                    className="mt-4 rounded-lg bg-[#B8F23A] px-3.5 py-2 text-xs font-semibold text-[#111413] hover:bg-[#c8f952] cursor-pointer"
                  >
                    Show All ({facilities.length})
                  </button>
                </div>
              ) : (
                visibleFacilities.map((facility) => {
                  const isSelected = selectedId === facility.id;
                  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${facility.lat},${facility.lon}`;
                  const phoneHref = facility.phone
                    ? `tel:${facility.phone.replace(/[^+\d]/g, '')}`
                    : '';

                  return (
                    <div
                      key={facility.id}
                      ref={(el) => {
                        if (el) cardRefs.current.set(facility.id, el);
                        else cardRefs.current.delete(facility.id);
                      }}
                      onMouseEnter={() => setHoveredId(facility.id)}
                      onMouseLeave={() =>
                        setHoveredId((prev) => (prev === facility.id ? null : prev))
                      }
                      onClick={() => handleFocusFacilityOnMap(facility)}
                      className={`rounded-xl border p-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#B8F23A] bg-[#111413]'
                          : 'border-[#F6F3EC]/10 bg-[#111413]/75 hover:border-[#F6F3EC]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border border-current/25 px-1.5 py-0.5 font-semibold ${categoryTextClass(
                              facility.category,
                            )}`}
                          >
                            {categoryLabel(facility.category)}
                          </span>

                          {facility.openStatus === '24x7' ? (
                            <span className="rounded border border-[#B8F23A]/35 bg-[#B8F23A]/10 px-1.5 py-0.5 font-semibold text-[#B8F23A]">
                              24/7
                            </span>
                          ) : facility.openStatus === 'open' ? (
                            <span className="inline-flex items-center gap-1 text-[#86EFAC]">
                              <Clock className="h-3 w-3" />
                              Open now
                            </span>
                          ) : facility.openStatus === 'closed' ? (
                            <span className="text-[#9CB3A6]">Closed</span>
                          ) : null}
                        </div>

                        <span className="font-mono-data font-semibold text-[#C6D4CB] tabular-nums shrink-0">
                          {facility.distanceKm} km
                        </span>
                      </div>

                      <h3 className="mt-1.5 font-display text-sm font-semibold text-[#F6F3EC]">
                        {facility.name}
                      </h3>

                      <p className="mt-1 flex items-start gap-1.5 text-xs text-[#9CB3A6]">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7A9486]" />
                        <span className="line-clamp-2">{facility.address}</span>
                      </p>

                      {facility.phone ? (
                        <p className="mt-1 text-xs text-[#C6D4CB] font-mono-data">
                          {facility.phone}
                        </p>
                      ) : null}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <a
                          href={directionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#B8F23A] px-3 py-1.5 text-xs font-semibold text-[#111413] hover:bg-[#c8f952] whitespace-nowrap shrink-0"
                        >
                          <Navigation className="h-3 w-3" />
                          Directions
                        </a>

                        {phoneHref ? (
                          <a
                            href={phoneHref}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F6F3EC]/20 px-3 py-1.5 text-xs font-medium text-[#F6F3EC] hover:border-[#B8F23A] hover:text-[#B8F23A] whitespace-nowrap shrink-0"
                          >
                            <Phone className="h-3 w-3" />
                            Call
                          </a>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
